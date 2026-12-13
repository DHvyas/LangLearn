// Run: npm test   (add KC_PIN=... to also check the real encrypted files from the gh-pages branch)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { webcrypto } from 'node:crypto';

import * as C from '../src/core/crypto.js';
import * as M from '../src/core/model.js';
import * as P from '../src/core/practice.js';
import { applyOp, applyOps, createOp, editOp, setAudioOp, addAttemptOp, reactOp, deleteOp, swapFileOp } from '../src/core/ops.js';
import { createStore } from '../src/core/store.js';
import { migrateFromSite, PHOTOS } from '../src/core/migrate.js';
import { createMemoryServer, memoryBackend } from '../src/backend/memory.js';

const subtle = webcrypto.subtle;
const SALT = C.bytesToB64(new Uint8Array(16).fill(7));
const FAST = 1000; // iterations for tests; the real vault uses 600k

// ---------- crypto ----------

test('base64 matches Node for every length', () => {
  for (let n = 0; n < 70; n++) {
    const b = webcrypto.getRandomValues(new Uint8Array(n));
    const s = C.bytesToB64(b);
    assert.equal(s, Buffer.from(b).toString('base64'));
    assert.deepEqual(C.b64ToBytes(s), b);
  }
});

test('key derivation matches WebCrypto (what the old site used)', async () => {
  const mine = await C.deriveKey('123456', SALT, FAST);
  const base = await subtle.importKey('raw', new TextEncoder().encode('123456'), 'PBKDF2', false, ['deriveBits']);
  const theirs = new Uint8Array(await subtle.deriveBits({ name: 'PBKDF2', salt: C.b64ToBytes(SALT), iterations: FAST, hash: 'SHA-256' }, base, 256));
  assert.deepEqual(mine, theirs);
});

test('files encrypted by the site open in the app, and the other way round', async () => {
  const raw = await C.deriveKey('123456', SALT, FAST);
  const k = await subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
  const iv = webcrypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv }, k, new TextEncoder().encode('ami tomake bhalobashi')));
  const site = new Uint8Array([...iv, ...ct]);
  assert.equal(new TextDecoder().decode(C.decryptBytes(raw, site)), 'ami tomake bhalobashi');

  const app = C.encryptBytes(raw, new TextEncoder().encode('hu tane prem karu chu'));
  const back = await subtle.decrypt({ name: 'AES-GCM', iv: app.subarray(0, 12) }, k, app.subarray(12));
  assert.equal(new TextDecoder().decode(back), 'hu tane prem karu chu');
});

test('PIN check and member proof', async () => {
  const k = await C.deriveKey('123456', SALT, FAST);
  const wrong = await C.deriveKey('654321', SALT, FAST);
  const check = C.makeCheck(k);
  assert.ok(C.verifyCheck(k, check));
  assert.ok(!C.verifyCheck(wrong, check));
  assert.equal(C.memberProof(k), C.memberProof(k));
  assert.notEqual(C.memberProof(k), C.memberProof(wrong));
  assert.throws(() => C.openJSON(wrong, C.sealJSON(k, { a: 1 })));
});

test('real data from the old site decrypts (needs KC_PIN)', { skip: !process.env.KC_PIN && 'set KC_PIN to run' }, async () => {
  const git = (path, enc) => execFileSync('git', ['show', `origin/gh-pages:${path}`], { maxBuffer: 1 << 26, encoding: enc });
  const meta = JSON.parse(git('data/meta.json', 'utf8'));
  const key = await C.deriveKey(process.env.KC_PIN, meta.salt, meta.iterations);
  assert.ok(C.verifyCheck(key, meta.check), 'PIN check');
  const { phrases } = C.decryptJSON(key, new Uint8Array(git('data/phrases.enc')));
  assert.ok(phrases.length > 10);
  const paths = phrases.flatMap(M.blobPaths);
  assert.ok(paths.length > 0);
  for (const path of [...paths, ...PHOTOS]) assert.ok(C.decryptBytes(key, new Uint8Array(git(path))).length > 100, path);
  console.log(`   ${phrases.length} phrases, ${paths.length} voice files, ${PHOTOS.length} photos all decrypt`);
});

// ---------- ops ----------

const phrase = (over = {}) => ({ id: 'p1', english: 'Good night', emoji: '🌙', note: '', gu: { roman: 'Shubh ratri' }, bn: null, date: '2026-12-01', addedBy: 'dhruv', createdAt: '2026-12-01T10:00:00Z', starter: false, audio: {}, attempts: [], ...over });

test('ops apply cleanly and replaying them changes nothing', () => {
  const ops = [
    createOp(phrase()),
    editOp('p1', { bn: { roman: 'Shubho ratri', script: '' } }),
    setAudioOp('p1', 'bn', { path: 'data/audio/x.enc', mime: 'audio/mp4', by: 'sohini', at: 't' }),
    addAttemptOp('p1', { id: 't1', by: 'dhruv', lang: 'bn', path: 'data/audio/y.enc', mime: 'audio/mp4', at: 't' }),
    reactOp('p1', 't1', 'shabash'),
  ];
  const once = applyOps(null, ops);
  assert.deepEqual(once.bn, { roman: 'Shubho ratri' });
  assert.equal(once.attempts.length, 1);
  assert.equal(once.attempts[0].reaction, 'shabash');
  const twice = applyOps(once, ops.filter((o) => o.type !== 'edit' && o.type !== 'react'));
  assert.equal(twice.attempts.length, 1, 'same try added twice is ignored');
  assert.equal(applyOp(once, deleteOp('p1')), null);
  assert.equal(applyOp(null, editOp('p1', { english: 'x' })), null, 'editing a deleted phrase keeps it deleted');
});

// ---------- model ----------

test('streaks, turns and today', () => {
  const now = new Date('2026-12-08T09:00:00');
  const ps = [
    phrase({ id: 'a', date: '2026-12-06', addedBy: 'dhruv' }),
    phrase({ id: 'b', date: '2026-12-07', addedBy: 'sohini' }),
    phrase({ id: 's', date: null, starter: true, addedBy: null }),
  ];
  let t = M.todayInfo(ps, 'dhruv', now);
  assert.equal(t.phrase, null);
  assert.equal(t.turn, 'dhruv');
  assert.equal(t.streak, 2, 'streak holds until tonight');
  ps.push(phrase({ id: 'c', date: '2026-12-08', addedBy: 'dhruv' }));
  t = M.todayInfo(ps, 'sohini', now);
  assert.equal(t.phrase.id, 'c');
  assert.equal(t.turn, 'sohini');
  assert.equal(t.streak, 3);
  assert.equal(M.runStreak(['2026-12-05'], now), 0);
  assert.equal(M.greeting('dhruv', now).text, 'Shubho sokal');
  assert.equal(M.greeting('sohini', new Date('2026-12-08T22:00')).text, 'Shubh ratri');
  const w = M.widgetFeed(ps, 'sohini', now);
  assert.equal(w.hasToday, true);
  assert.equal(w.langName, 'Gujarati');
  assert.equal(w.roman, 'Shubh ratri');
});

test('inbox and partner news', () => {
  const before = [phrase()];
  const after = [
    phrase({ bn: { roman: 'Shubho ratri' }, audio: { bn: { path: 'x', by: 'sohini', at: '1' } }, attempts: [{ id: 't1', by: 'sohini', lang: 'gu', path: 'y' }] }),
    phrase({ id: 'p2', english: 'I miss you', addedBy: 'sohini', gu: null, bn: { roman: 'Tomake miss korchi' } }),
  ];
  const news = M.whatsNew(before, after, 'dhruv');
  assert.match(news, /^Sohini added the Bengali for "Good night"/);
  assert.match(news, /\+3 more/);
  const items = M.inboxItems(after, 'dhruv');
  assert.deepEqual(items.map((i) => i.type), ['attempt', 'fill', 'voice']);
  assert.equal(M.whatsNew(after, after, 'dhruv'), '');
});

test('phrasebook search and sections', () => {
  const ps = [
    phrase({ id: 'a', date: '2026-11-30', english: 'Tea?' }),
    phrase({ id: 'b', date: '2026-12-02', english: 'Good night' }),
    phrase({ id: 's', date: null, starter: true, english: 'Thank you', bn: { roman: 'Dhonnobad' } }),
  ];
  const all = M.phrasebook(ps);
  assert.deepEqual(all.map((s) => s.title), ['December 2026', 'November 2026', 'Starter pack']);
  assert.deepEqual(M.phrasebook(ps, { q: 'dhonno' }).flatMap((s) => s.data.map((p) => p.id)), ['s']);
  assert.deepEqual(M.phrasebook(ps, { filter: 'daily' }).length, 2);
});

// ---------- practice ----------

test('spaced repetition moves cards through the boxes', () => {
  const now = new Date('2026-12-08T09:00');
  let srs = {};
  srs = P.grade(srs, 'a', 1, now);
  assert.deepEqual(srs.a, { box: 1, due: '2026-12-09' });
  srs = P.grade(srs, 'a', 2, now);
  assert.deepEqual(srs.a, { box: 3, due: '2026-12-12' });
  srs = P.grade(srs, 'a', -1, now);
  assert.deepEqual(srs.a, { box: 0, due: '2026-12-08' });
  for (let i = 0; i < 20; i++) srs = P.grade(srs, 'a', 2, now);
  assert.equal(srs.a.box, P.INTERVALS.length - 1);
});

test('game rounds never use a phrase twice and always include the answer', () => {
  const ps = Array.from({ length: 12 }, (_, i) => phrase({ id: 'p' + i, english: 'E' + i, bn: { roman: `w${i} x${i}` } }));
  const { queue } = P.flashQueue(ps, 'bn', {});
  assert.equal(queue.length, 10);
  for (const r of P.quizRounds(ps, 'bn')) {
    assert.equal(r.options.length, 4);
    assert.ok(r.options.includes(r.p));
    assert.equal(new Set(r.options.map((o) => o.id)).size, 4);
  }
  const tiles = P.scrambleWords('ami tomake bhalobashi');
  assert.notDeepEqual(tiles.map((t) => t.k), [0, 1, 2]);
  assert.ok(P.builtRight([...tiles].sort((a, b) => a.k - b.k), 'Ami tomake bhalobashi!'));
  // Listen only uses real recordings.
  assert.equal(P.listenRounds(ps, 'bn').length, 0);
  ps.slice(0, 5).forEach((p) => { p.audio = { bn: { path: 'a/' + p.id } }; });
  const ls = P.listenRounds(ps, 'bn');
  assert.equal(ls.length, 5);
  assert.ok(ls.every((r) => r.p.audio.bn && r.options.includes(r.p)));
});

test('build it: punctuation stripped, decoys added, decoys never needed', () => {
  assert.deepEqual(P.wordsOf('Eta koto?'), ['Eta', 'koto']);
  for (let n = 0; n < 30; n++) {
    const tiles = P.scrambleWords('Tumi ki khabe?', Math.random, ['Ami bhalo achi', 'Eta koto?', 'tumi ki']);
    const real = tiles.filter((t) => t.k >= 0), decoys = tiles.filter((t) => t.k < 0);
    assert.equal(real.length, 3);
    assert.equal(decoys.length, 2);
    assert.ok(tiles.every((t) => !/[?!.,]/.test(t.w)));
    assert.ok(decoys.every((d) => !['tumi', 'ki', 'khabe'].includes(d.w.toLowerCase())));
    assert.ok(P.builtRight([...real].sort((a, b) => a.k - b.k), 'Tumi ki khabe?'));
  }
  assert.equal(P.answerLength('Tumi ki khabe?'), 3);
  const ps = [phrase({ id: 'a', english: 'A', bn: { roman: 'Eta koto?' } }), phrase({ id: 'b', english: 'B', bn: { roman: 'Tumi ki khabe?' } })];
  assert.equal(P.buildRounds(ps, 'bn')[0].id, 'b', 'longer phrases come first');
});

test('every game nudges spaced repetition gently', () => {
  const now = new Date('2026-12-08T09:00');
  let srs = P.nudge({}, 'a', true, now);
  assert.deepEqual(srs.a, { box: 1, due: '2026-12-09' });
  assert.deepEqual(P.nudge(srs, 'a', true, now), srs, 'not due yet: no change');
  srs = P.nudge(srs, 'a', false, now);
  assert.deepEqual(srs.a, { box: 1, due: '2026-12-08' }, 'a miss brings it back today, keeps the box');
  srs = P.nudge(srs, 'a', true, now);
  assert.equal(srs.a.box, 2);
  assert.deepEqual(P.nudge({}, 'b', false, now), {});
});

test('a challenge replays the same phrases in the other language', () => {
  const ps = Array.from({ length: 10 }, (_, i) => phrase({ id: 'p' + i, english: 'E' + i, gu: { roman: 'g' + i }, bn: { roman: 'b' + i } }));
  ps.push(phrase({ id: 'only-bn', english: 'X', gu: null, bn: { roman: 'x' } }));
  const spec = P.challengeRounds(ps);
  assert.equal(spec.length, 8);
  assert.ok(spec.every((r) => r.id !== 'only-bn' && r.options.includes(r.id) && r.options.length === 4));
  assert.deepEqual(JSON.parse(JSON.stringify(spec)), spec, 'plain data, safe to store');
  const bn = P.roundsFromSpec(ps, spec, 'bn'), gu = P.roundsFromSpec(ps, spec, 'gu');
  assert.deepEqual(bn.map((r) => r.p.id), gu.map((r) => r.p.id));
  // A phrase deleted after the challenge was sent is skipped, not a crash.
  const fewer = ps.filter((p) => p.id !== spec[0].id);
  assert.equal(P.roundsFromSpec(fewer, spec, 'gu').length, 7);
});

// ---------- sync ----------

function memKV() {
  const m = new Map();
  return { m, get: async (k) => m.get(k) ?? null, set: async (k, v) => { m.set(k, v); }, del: async (k) => { m.delete(k); } };
}
function memBlobs() {
  const m = new Map();
  return { m, get: async (k) => m.get(k) ?? null, put: async (k, v) => { m.set(k, v); } };
}

async function setup() {
  const server = createMemoryServer();
  const key = await C.deriveKey('123456', SALT, FAST);
  const bd = memoryBackend(server, 'user-d');
  const bs = memoryBackend(server, 'user-s');
  await bd.createVault({ salt: SALT, iterations: FAST, check: C.makeCheck(key), proof: C.memberProof(key), person: 'dhruv' });
  await bs.claimPerson('sohini', C.memberProof(key));
  const mk = (backend, me) => {
    const events = [];
    const kv = memKV(), blobs = memBlobs();
    const store = createStore({ backend, kv, blobs, key, me, onChange: (e) => events.push(e) });
    return { store, events, kv, blobs };
  };
  return { server, key, d: mk(bd, 'dhruv'), s: mk(bs, 'sohini'), mk, bd, bs };
}

test('seats: wrong PIN and third person are refused', async () => {
  const { server, key } = await setup();
  const stranger = memoryBackend(server, 'user-x');
  const wrong = await C.deriveKey('000000', SALT, FAST);
  await assert.rejects(stranger.claimPerson('sohini', C.memberProof(wrong)), /wrong PIN/);
  await assert.rejects(stranger.claimPerson('sohini', C.memberProof(key)), /seat already taken/);
  await assert.rejects(stranger.listPhrases(null), /permission denied/);
});

test('a change shows instantly, syncs, and reaches the other phone live', async () => {
  const { d, s } = await setup();
  await d.store.load();
  await s.store.load();
  s.store.live();
  await d.store.change(createOp(phrase()));
  assert.equal(d.store.phrases.length, 1, 'shows before the server answers');
  await d.store.flush();
  assert.equal(d.store.status.pending, 0);
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(s.store.phrases.length, 1);
  assert.equal(s.store.phrases[0].english, 'Good night');
  assert.match(s.events.at(-1).news, /^Dhruv added/);
});

test('both phones editing the same phrase at once keep both changes', async () => {
  const { d, s } = await setup();
  await d.store.load(); await s.store.load();
  await d.store.change(createOp(phrase()));
  await d.store.flush();
  await s.store.refresh();
  // Both edit from the same version without seeing each other's change.
  const pd = d.store.change(addAttemptOp('p1', { id: 'td', by: 'dhruv', lang: 'bn', path: 'a', at: '1' }));
  const ps = s.store.change(editOp('p1', { bn: { roman: 'Shubho ratri' } }));
  await Promise.all([pd, ps]);
  await Promise.all([d.store.flush(), s.store.flush()]);
  await d.store.refresh(); await s.store.refresh();
  for (const st of [d.store, s.store]) {
    const p = st.byId('p1');
    assert.equal(p.attempts.length, 1);
    assert.equal(p.bn.roman, 'Shubho ratri');
  }
});

test('offline: changes queue up, survive a restart, and go out when back online', async () => {
  const { server, d, mk, bd, key } = await setup();
  await d.store.load();
  server.offline = true;
  await d.store.change(createOp(phrase()));
  await d.store.addFile('data/audio/v1.enc', new Uint8Array([1, 2, 3]), setAudioOp('p1', 'gu', { path: 'data/audio/v1.enc', mime: 'audio/mp4', by: 'dhruv', at: 'x' }));
  await d.store.flush();
  assert.equal(d.store.status.pending, 3);
  assert.equal(d.store.status.online, false);
  assert.deepEqual([...(await d.store.readFile('data/audio/v1.enc'))], [1, 2, 3], 'own voice plays offline');
  assert.ok(!(await d.kv.get('outbox.v1')).includes('Good night'), 'queued changes are encrypted on the phone');

  // App is killed and reopened, still offline.
  const again = createStore({ backend: bd, kv: d.kv, blobs: d.blobs, key, me: 'dhruv' });
  await again.load();
  assert.equal(again.phrases[0].audio.gu.path, 'data/audio/v1.enc');
  assert.equal(again.status.pending, 3);

  server.offline = false;
  assert.ok(await again.flush());
  assert.equal(again.status.pending, 0);
  assert.deepEqual([...C.decryptBytes(key, server.files.get('data/audio/v1.enc'))], [1, 2, 3]);
  assert.ok(!server.phrases.get('p1').enc.includes('Good'), 'server only has ciphertext');
  void mk;
});

test('a phrase deleted on one phone stays deleted when the other replays old changes', async () => {
  const { d, s } = await setup();
  await d.store.load(); await s.store.load();
  await d.store.change(createOp(phrase()));
  await d.store.flush();
  await s.store.refresh();
  await s.store.change(deleteOp('p1'));
  await s.store.flush();
  await d.store.change(editOp('p1', { note: 'late edit' }));
  await d.store.flush();
  await d.store.refresh();
  assert.equal(d.store.phrases.length, 0);
  assert.equal(d.store.status.pending, 0);
});

test('incremental refresh only pulls newer rows and the cache reloads', async () => {
  const { d, s, key, bs } = await setup();
  await d.store.load(); await s.store.load();
  for (let i = 0; i < 3; i++) await d.store.change(createOp(phrase({ id: 'p' + i, createdAt: `2026-12-0${i + 1}` })));
  await d.store.flush();
  await s.store.refresh();
  assert.equal(s.store.phrases.length, 3);
  const reopened = createStore({ backend: bs, kv: s.kv, blobs: s.blobs, key, me: 'sohini' });
  await reopened.load();
  assert.deepEqual(reopened.phrases.map((p) => p.id), ['p0', 'p1', 'p2']);
});

// ---------- moving from the old site ----------

test('migration copies phrases and files as-is, and is safe to run twice', async () => {
  const { server, key, bd } = await setup();
  const old = [phrase(), phrase({ id: 'p2', audio: { gu: { path: 'data/audio/a.enc' } }, attempts: [{ id: 't', path: 'data/att/b.enc' }] })];
  const site = new Map([['data/phrases.enc', C.encryptJSON(key, { v: 1, phrases: old })], ['data/audio/a.enc', C.encryptBytes(key, new Uint8Array([9]))], ['data/att/b.enc', C.encryptBytes(key, new Uint8Array([8]))]]);
  for (const p of PHOTOS) site.set(p, C.encryptBytes(key, new Uint8Array([7])));
  const fetchFn = async (url) => {
    const path = url.replace('https://x/', '').split('?')[0];
    const b = site.get(path);
    return b ? { ok: true, status: 200, arrayBuffer: async () => b.slice().buffer } : { ok: false, status: 404 };
  };
  const r1 = await migrateFromSite({ backend: bd, key, base: 'https://x/', fetchFn });
  assert.equal(r1.added, 2);
  assert.equal(r1.copied, 2 + PHOTOS.length);
  assert.deepEqual(r1.missing, []);
  assert.deepEqual(server.files.get('data/audio/a.enc'), site.get('data/audio/a.enc'), 'byte-for-byte');
  const r2 = await migrateFromSite({ backend: bd, key, base: 'https://x/', fetchFn });
  assert.equal(r2.added, 0);
  assert.equal(r2.copied, 0);
  assert.equal(r2.skipped, 2 + PHOTOS.length);
});

// ---------- converting old voice notes ----------

test('old WebM notes are found and swapped once, without touching newer recordings', () => {
  const base = {
    id: 'p1', english: 'Hello', gu: { roman: 'Kem cho' }, bn: { roman: 'Kemon acho' },
    audio: { gu: { path: 'data/audio/old-gu.enc', mime: 'audio/webm', by: 'dhruv' }, bn: { path: 'data/audio/old-bn.enc', mime: 'audio/webm', by: 'sohini' } },
    attempts: [{ id: 't1', by: 'sohini', lang: 'gu', path: 'data/audio/old-try.enc', mime: 'audio/webm' }, { id: 't2', path: 'data/audio/new-try.enc', mime: 'audio/mp4' }],
  };
  assert.deepEqual(M.legacyAudio([base]).map((x) => x.path), ['data/audio/old-gu.enc', 'data/audio/old-bn.enc', 'data/audio/old-try.enc']);

  const swap = swapFileOp('p1', 'data/audio/old-gu.enc', 'data/audio/new-gu.enc', 'audio/wav');
  const once = applyOp(base, swap);
  assert.deepEqual(once.audio.gu, { path: 'data/audio/new-gu.enc', mime: 'audio/wav', by: 'dhruv', was: 'data/audio/old-gu.enc' });
  assert.equal(once.audio.bn.path, 'data/audio/old-bn.enc');
  assert.deepEqual(applyOp(once, swap), once, 'replaying the swap changes nothing');

  // A fresh recording replaced the old one before the swap arrived: the fresh one stays.
  const rerecorded = applyOp(base, setAudioOp('p1', 'gu', { path: 'data/audio/fresh.enc', mime: 'audio/mp4', by: 'dhruv' }));
  assert.equal(applyOp(rerecorded, swap).audio.gu.path, 'data/audio/fresh.enc');

  const tries = applyOp(base, swapFileOp('p1', 'data/audio/old-try.enc', 'data/audio/conv-try.enc', 'audio/wav'));
  assert.equal(tries.attempts[0].path, 'data/audio/conv-try.enc');
  assert.equal(tries.attempts[1].path, 'data/audio/new-try.enc');
  assert.deepEqual(M.legacyAudio([applyOps(base, [swap, swapFileOp('p1', 'data/audio/old-bn.enc', 'x', 'audio/wav'), swapFileOp('p1', 'data/audio/old-try.enc', 'y', 'audio/wav')])]), []);
});

// ---------- the shared "us" record ----------

test('the shared record syncs like a phrase but stays out of the phrase list', async () => {
  const { setSharedOp, addPhotoOp, removePhotoOp } = await import('../src/core/ops.js');
  const { d, s: so } = await setup();
  const a = d.store, b = so.store;
  await a.load(); await b.load();
  const init = () => createOp({ ...M.EMPTY_SHARED });
  await a.change(init(), setSharedOp(M.SHARED_ID, { weddingDate: '2027-02-14' }));
  await b.change(init(), addPhotoOp(M.SHARED_ID, { id: 'ph1', path: 'data/photos/x.enc', by: 'sohini' }));
  await a.flush(); await b.flush(); await a.refresh(); await b.refresh();
  for (const st of [a, b]) {
    assert.equal(st.shared.weddingDate, '2027-02-14');
    assert.deepEqual(st.shared.photos.map((x) => x.id), ['ph1']);
    assert.ok(st.phrases.every((p) => !M.isShared(p.id)));
  }
  await a.change(init(), removePhotoOp(M.SHARED_ID, 'ph1'));
  await a.flush(); await b.refresh();
  assert.deepEqual(b.shared.photos, []);
});

test('a challenge syncs between phones and the result is worked out for each side', async () => {
  const { challengeScoreOp } = await import('../src/core/ops.js');
  const { d, s: so } = await setup();
  const a = d.store, b = so.store;
  await a.load(); await b.load();
  const row = { id: '_chx', kind: 'challenge', game: 'quiz', from: 'dhruv', to: 'sohini', spec: [{ id: 'p1', reverse: false, options: ['p1'] }], createdAt: '2026-12-09T10:00:00Z', scores: {} };
  await a.change(createOp(row), challengeScoreOp('_chx', 'dhruv', { score: 6, n: 8 }));
  await a.flush(); await b.refresh();
  assert.equal(b.shared.challenges.length, 1);
  assert.ok(b.phrases.every((p) => p.id !== '_chx'));
  assert.equal(M.challengeStatus(b.shared.challenges[0], 'sohini'), 'todo');
  assert.equal(M.challengeStatus(b.shared.challenges[0], 'dhruv'), 'waiting');
  await b.change(challengeScoreOp('_chx', 'sohini', { score: 7, n: 8 }));
  await b.change(challengeScoreOp('_chx', 'sohini', { score: 1, n: 8 })); // a second go doesn't overwrite the first
  await b.flush(); await a.refresh();
  const ch = a.shared.challenges[0];
  assert.equal(ch.scores.sohini.score, 7);
  assert.equal(M.challengeStatus(ch, 'sohini'), 'won');
  assert.equal(M.challengeStatus(ch, 'dhruv'), 'lost');
});

test('type it forgives spelling differences but not wrong words', () => {
  const ok = (a, b) => assert.equal(P.typedRight(a, b), 'right', `${a} ~ ${b}`);
  ok('Mane bau bhookh lagi che', 'Mane bahu bhukh lagi chhe');
  ok('kakhon ascho', 'Kokhon ashcho?');
  ok('ami tomake bhalobasi', 'Ami tomake bhalobashi');
  ok('Kem cho', 'Kem chho?');
  assert.equal(P.typedRight('ami tomake bhalo', 'Ami tomake bhalobashi'), 'close');
  assert.equal(P.typedRight('Ami tomake', 'Ami tomake bhalobashi'), 'wrong');
  assert.equal(P.typedRight('tumi ki khabe', 'Ami tomake bhalobashi'), 'wrong');
  assert.equal(P.typedRight('', 'Kem cho'), 'wrong');
});

test('hard challenge mixes voice-only and typed rounds and replays in the other language', () => {
  const ps = Array.from({ length: 10 }, (_, i) => phrase({ id: 'h' + i, english: 'E' + i, gu: { roman: 'g' + i }, bn: { roman: 'b' + i }, audio: { gu: { path: 'g' }, bn: { path: 'b' } } }));
  ps.push(phrase({ id: 'mute', english: 'M', gu: { roman: 'm' }, bn: { roman: 'm' } }));
  const spec = P.hardRounds(ps);
  assert.equal(spec.length, 8);
  assert.ok(spec.every((r) => r.id !== 'mute'));
  assert.deepEqual(spec.map((r) => r.mode), ['ear', 'type', 'ear', 'type', 'ear', 'type', 'ear', 'type']);
  const gu = P.roundsFromSpec(ps, spec, 'gu');
  assert.equal(gu.length, 8);
  assert.ok(gu.filter((r) => r.mode === 'ear').every((r) => r.options.length === 4 && r.options.includes(r.p)));
});

test('flashcard challenge: ten cards both of you can play', () => {
  const ps = Array.from({ length: 14 }, (_, i) => phrase({ id: 'c' + i, english: 'E' + i, gu: { roman: 'g' + i }, bn: { roman: 'b' + i } }));
  const spec = P.flashChallengeRounds(ps);
  assert.equal(spec.length, 10);
  assert.ok(spec.every((r) => r.mode === 'flash'));
  assert.equal(P.roundsFromSpec(ps, spec, 'gu').length, 10);
  assert.equal(P.roundsFromSpec(ps, spec, 'bn').length, 10);
});

test('family pack phrases are added once and get their own phrasebook section', async () => {
  const fam = (await import('../src/core/family.json', { with: { type: 'json' } })).default;
  const items = M.packItems(fam);
  assert.ok(items.length > 30);
  assert.equal(new Set(items.map((x) => x.id)).size, items.length, 'ids are unique');
  assert.ok(items.every((x) => x.english && x.gu?.roman && x.bn?.roman));
  const ps = [phrase({ id: 'a', pack: 'f05', date: null }), phrase({ id: 'b', date: null, starter: true }), phrase({ id: 'c', date: null })];
  assert.deepEqual([...M.packAdded(ps)], ['f05']);
  assert.deepEqual(M.phrasebook(ps).map((s) => s.title), ['Meeting the family', 'More of ours', 'Starter pack']);
});

test('our story and this week are worked out from the phrases', () => {
  const now = new Date('2027-01-20T10:00:00');
  const phrases = Array.from({ length: 12 }, (_, i) => ({
    id: 'p' + i, english: 'Phrase ' + i, date: `2027-01-${String(i + 1).padStart(2, '0')}`, addedBy: i % 2 ? 'sohini' : 'dhruv',
    createdAt: `2027-01-${String(i + 1).padStart(2, '0')}T09:00:00`, audio: {}, attempts: [],
  }));
  phrases[2].audio.gu = { path: 'x', by: 'dhruv', at: '2027-01-03T10:00:00' };
  phrases[11].attempts.push({ id: 't', by: 'sohini', lang: 'gu', at: '2027-01-15T10:00:00', reaction: 'shabash', reactedAt: '2027-01-15T11:00:00' });
  const story = M.ourStory(phrases, now);
  assert.deepEqual(story.items.map((x) => x.title), ['Day one', 'First voice note', 'A whole week in a row', '10 phrases', 'First try', 'First shabash']);
  assert.deepEqual(story.next, { n: 25, left: 13 });
  const week = M.thisWeek(phrases, now);
  assert.equal(week.sohini.tries, 1);
  assert.equal(week.dhruv.taught, 0);
  assert.equal(week.lead, 'sohini');
  assert.equal(M.daysUntil('2027-02-14', now), 25);
});
