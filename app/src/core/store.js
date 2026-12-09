// The phone's copy of the phrasebook, and the queue of changes waiting to reach the server.
//
// - Server rows are kept exactly as the server has them (encrypted), so the cache on the phone
//   is as unreadable as the database without the PIN.
// - Your changes show up instantly: the screens see server rows with your queued changes applied.
// - The queue (outbox) is replayed in order whenever there's a connection. Each change is re-applied
//   on top of the latest saved phrase; if the other phone saved in between, we fetch and re-apply.
// - Voice notes are encrypted and kept on the phone first, then uploaded before the change that uses them.

import { sealJSON, openJSON, encryptBytes, decryptBytes } from './crypto.js';
import { applyOps } from './ops.js';
import { whatsNew, isShared, isChallenge, SHARED_ID, EMPTY_SHARED } from './model.js';

const ROWS = 'rows.v1';
const OUTBOX = 'outbox.v1';
const MAX_RETRIES = 6;

export function createStore({ backend, kv, blobs, key, me, onChange = () => {}, log = () => {} }) {
  let rows = new Map();       // id -> { id, enc, version, deleted, updated_at }
  let outbox = [];            // [{ seq, op } | { seq, blob: path }]
  let seq = 0;
  const decoded = new Map();  // id -> { version, phrase }
  let view = [];
  let shared = { ...EMPTY_SHARED, challenges: [] };
  let flushing = null;
  let status = { pending: 0, online: true, syncedAt: null, error: null };
  let unsubscribe = null;

  // ---------- reading ----------

  function decodeRow(row) {
    if (!row || row.deleted) return null;
    const hit = decoded.get(row.id);
    if (hit && hit.version === row.version && hit.enc === row.enc) return hit.phrase;
    let phrase = null;
    try {
      phrase = openJSON(key, row.enc);
    } catch (e) {
      log('could not decrypt phrase', row.id, e);
    }
    decoded.set(row.id, { version: row.version, enc: row.enc, phrase });
    return phrase;
  }

  // Changes still waiting for this phrase. A queued "create" is dropped once the server has the row,
  // so a phrase the partner deleted can't come back from a replay.
  const pendingFor = (id) => outbox.filter((x) => x.op && x.op.id === id && !(x.op.type === 'create' && rows.has(id))).map((x) => x.op);

  function computeView() {
    const ids = new Set([...rows.keys(), ...outbox.filter((x) => x.op).map((x) => x.op.id)]);
    const out = [];
    let us = EMPTY_SHARED;
    const challenges = [];
    for (const id of ids) {
      const p = applyOps(decodeRow(rows.get(id)), pendingFor(id));
      if (!p) continue;
      if (id === SHARED_ID) us = { ...EMPTY_SHARED, ...p };
      else if (isChallenge(id)) challenges.push(p);
      else if (!isShared(id)) out.push(p);
    }
    challenges.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
    shared = { ...us, challenges };
    out.sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || '') || a.id.localeCompare(b.id));
    return out;
  }

  function emit(news = '') {
    const before = view;
    view = computeView();
    status = { ...status, pending: outbox.length };
    onChange({ phrases: view, shared, status, news: news === true ? whatsNew(before, view, me) : news });
  }

  // ---------- persistence ----------

  async function saveRows() {
    await kv.set(ROWS, JSON.stringify([...rows.values()]));
  }

  async function saveOutbox() {
    await kv.set(OUTBOX, outbox.length ? sealJSON(key, { seq, outbox }) : '');
  }

  async function load() {
    try {
      const r = await kv.get(ROWS);
      if (r) rows = new Map(JSON.parse(r).map((row) => [row.id, row]));
    } catch (e) {
      log('cache unreadable, starting fresh', e);
    }
    try {
      const o = await kv.get(OUTBOX);
      if (o) ({ seq, outbox } = openJSON(key, o));
    } catch (e) {
      log('outbox unreadable', e);
    }
    emit();
  }

  // Keeps whichever copy is newer. Returns true if anything changed.
  function merge(incoming) {
    let changed = false;
    for (const row of incoming) {
      const have = rows.get(row.id);
      if (!have || row.version > have.version || (row.version === have.version && row.enc !== have.enc && row.updated_at > have.updated_at)) {
        rows.set(row.id, row);
        changed = true;
      }
    }
    return changed;
  }

  const latestStamp = () => [...rows.values()].reduce((m, r) => (r.updated_at > m ? r.updated_at : m), '');

  // ---------- syncing ----------

  async function refresh({ full = false } = {}) {
    try {
      const fresh = await backend.listPhrases(full ? null : latestStamp() || null);
      status = { ...status, online: true, error: null, syncedAt: new Date().toISOString() };
      if (merge(fresh)) {
        await saveRows();
        emit(true);
      } else emit();
    } catch (e) {
      status = { ...status, online: false, error: e.message };
      emit();
      throw e;
    }
    flush();
  }

  // Realtime pushes from the server land here.
  async function receive(row) {
    if (merge([row])) {
      await saveRows();
      emit(true);
    }
  }

  function live() {
    if (unsubscribe || !backend.subscribe) return;
    unsubscribe = backend.subscribe((row) => receive(row).catch((e) => log('realtime merge failed', e)), (state) => {
      // After a reconnect, catch up on anything we missed while the socket was down.
      if (state === 'SUBSCRIBED') refresh().catch(() => {});
    });
  }

  function stop() {
    unsubscribe?.();
    unsubscribe = null;
  }

  async function writePhrase(id, ops) {
    for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
      let base = rows.get(id);
      if (!base) {
        const isCreate = ops[0].type === 'create';
        if (isCreate) {
          const phrase = applyOps(null, ops);
          const row = await backend.insertPhrase({ id, enc: sealJSON(key, phrase) });
          if (row) { merge([row]); return; }
        }
        base = await backend.getPhrase(id);
        if (!base) return; // never existed on the server, nothing to change
        merge([base]);
        continue;
      }
      const effective = ops.filter((o) => o.type !== 'create');
      const current = decodeRow(base);
      if (!current || !effective.length) return; // already deleted, or only a create that's already done
      const next = applyOps(current, effective);
      const row = await backend.updatePhrase(id, next ? { enc: sealJSON(key, next), deleted: false } : { enc: base.enc, deleted: true }, base.version);
      if (row) { merge([row]); return; }
      // The other phone saved first. Get its version and re-apply on top.
      const latest = await backend.getPhrase(id);
      if (latest) merge([latest]);
    }
    throw new Error('Kept clashing with the other phone. Will try again shortly.');
  }

  async function flushOnce() {
    while (outbox.length) {
      const head = outbox[0];
      if (head.blob) {
        const enc = await blobs.get(head.blob);
        if (enc) await backend.uploadBlob(head.blob, enc);
        outbox = outbox.slice(1);
      } else {
        // All changes to this phrase up to the next file upload go together.
        const id = head.op.id;
        let n = 0;
        while (n < outbox.length && outbox[n].op && outbox[n].op.id === id) n++;
        const batch = outbox.slice(0, n);
        await writePhrase(id, batch.map((x) => x.op));
        outbox = outbox.filter((x) => !batch.includes(x));
      }
      await Promise.all([saveOutbox(), saveRows()]);
      emit();
    }
  }

  // Safe to call any time; concurrent calls share one run.
  function flush() {
    if (flushing) return flushing;
    if (!outbox.length) return Promise.resolve(true);
    flushing = flushOnce()
      .then(() => {
        status = { ...status, online: true, error: null, syncedAt: new Date().toISOString() };
        emit();
        return true;
      })
      .catch((e) => {
        log('sync paused', e);
        status = { ...status, online: false, error: e.message };
        emit();
        return false;
      })
      .finally(() => { flushing = null; });
    return flushing;
  }

  // ---------- writing ----------

  async function enqueue(items) {
    outbox = [...outbox, ...items.map((x) => ({ seq: ++seq, ...x }))];
    await saveOutbox();
    emit();
    flush();
  }

  const change = (...ops) => enqueue(ops.map((op) => ({ op })));

  // Encrypts and keeps the file on the phone right away, so it plays even before it's uploaded.
  async function addFile(path, bytes, ...ops) {
    await blobs.put(path, encryptBytes(key, bytes));
    await enqueue([{ blob: path }, ...ops.map((op) => ({ op }))]);
  }

  // Plain bytes of a voice note or photo, from the phone if we have it, otherwise downloaded once.
  async function readFile(path) {
    let enc = await blobs.get(path);
    if (!enc) {
      enc = await backend.downloadBlob(path);
      await blobs.put(path, enc);
    }
    return decryptBytes(key, enc);
  }

  // Downloads files we don't have yet, so things play offline later. Best effort.
  async function prefetch(paths) {
    for (const path of paths) {
      try {
        if (!(await blobs.get(path))) await blobs.put(path, await backend.downloadBlob(path));
      } catch (e) {
        log('prefetch failed', path, e);
      }
    }
  }

  return {
    load,
    refresh,
    live,
    stop,
    flush,
    change,
    addFile,
    readFile,
    prefetch,
    get phrases() { return view; },
    get shared() { return shared; },
    get status() { return status; },
    byId: (id) => view.find((p) => p.id === id) || null,
  };
}
