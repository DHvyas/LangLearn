// An in-memory stand-in for the Supabase server, with the same rules as schema.sql:
// two seats claimed with the PIN proof, versioned rows, no hard deletes, members-only access.
// Used by the Node tests and the web preview. Several clients can share one server.

import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToB64 } from '../core/crypto.js';

const hash = (s) => bytesToB64(sha256(new TextEncoder().encode(s)));

export function createMemoryServer() {
  const server = {
    vault: null,
    members: {},          // person -> userId
    phrases: new Map(),   // id -> row
    files: new Map(),     // path -> Uint8Array
    devices: new Map(),   // token -> person
    listeners: new Set(),
    clock: 0,
    offline: false,
  };
  // Strictly increasing timestamps, like the database's now() in practice.
  server.stamp = () => new Date(Date.UTC(2026, 0, 1) + ++server.clock * 1000).toISOString();
  return server;
}

export function memoryBackend(server, userId) {
  const person = () => Object.keys(server.members).find((p) => server.members[p] === userId) || null;
  const guard = () => {
    if (server.offline) throw new Error('Network request failed');
    if (!person()) throw new Error('permission denied');
  };
  const net = () => { if (server.offline) throw new Error('Network request failed'); };
  const copy = (r) => (r ? { ...r } : null);
  const broadcast = (row) => { for (const l of server.listeners) l(copy(row)); };

  return {
    userId,
    async status() {
      net();
      const me = person();
      return {
        vault: server.vault ? { salt: server.vault.salt, iterations: server.vault.iterations, check: server.vault.check } : null,
        taken: Object.keys(server.members),
        me,
      };
    },
    async createVault({ salt, iterations, check, proof, person: p }) {
      net();
      if (server.vault) throw new Error('vault already exists');
      server.vault = { salt, iterations, check, proofHash: hash(proof) };
      server.members[p] = userId;
      return p;
    },
    async claimPerson(p, proof) {
      net();
      if (!server.vault || server.vault.proofHash !== hash(proof)) throw new Error('wrong PIN');
      if (server.members[p] || person()) throw new Error('seat already taken');
      server.members[p] = userId;
      return p;
    },
    async listPhrases(since) {
      guard();
      return [...server.phrases.values()].filter((r) => !since || r.updated_at >= since).map(copy);
    },
    async getPhrase(id) {
      guard();
      return copy(server.phrases.get(id));
    },
    async insertPhrase({ id, enc }) {
      guard();
      if (server.phrases.has(id)) return null;
      const row = { id, enc, version: 1, deleted: false, updated_by: person(), updated_at: server.stamp() };
      server.phrases.set(id, row);
      broadcast(row);
      return copy(row);
    },
    async updatePhrase(id, { enc, deleted }, expectedVersion) {
      guard();
      const row = server.phrases.get(id);
      if (!row || row.version !== expectedVersion) return null;
      const next = { ...row, enc, deleted: !!deleted, version: row.version + 1, updated_by: person(), updated_at: server.stamp() };
      server.phrases.set(id, next);
      broadcast(next);
      return copy(next);
    },
    async uploadBlob(path, bytes) {
      guard();
      server.files.set(path, new Uint8Array(bytes));
    },
    async downloadBlob(path) {
      guard();
      const f = server.files.get(path);
      if (!f) throw new Error(`Object not found: ${path}`);
      return new Uint8Array(f);
    },
    async listBlobs(folder) {
      guard();
      return [...server.files.keys()].filter((k) => k.startsWith(folder + '/')).map((k) => k.slice(folder.length + 1));
    },
    async registerDevice(token) { // the server files it under whoever is signed in
      guard();
      server.devices.set(token, person());
    },
    async devicesFor(p) {
      guard();
      return [...server.devices].filter(([, who]) => who === p).map(([t]) => t);
    },
    subscribe(onRow, onState) {
      server.listeners.add(onRow);
      onState?.('SUBSCRIBED');
      return () => server.listeners.delete(onRow);
    },
  };
}
