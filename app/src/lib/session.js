// Everything the screens need, in one place: who you are, the phrasebook, and the things you can do.
//
// Getting in, step by step:
//   signin  → Sign in with Apple (proves it's your phone; Apple shares nothing else)
//   setup   → very first time for the two of you: pick who you are, type the PIN, bring everything over from the website
//   claim   → the other person's first time: pick who you are, type the PIN
//   pin     → a new phone (or after "Lock"): type the PIN once; Face ID after that
//   locked  → the PIN key is on this phone; Face ID (or passcode) to open
//   ready
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import * as Network from 'expo-network';
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ExpoCrypto from 'expo-crypto';

import { DEMO, SUPABASE_URL, SUPABASE_ANON_KEY } from './config';
import { kv, getJSON, setJSON, clearAll } from './storage';
import { blobs, readUri, wipeFiles } from './files';
import * as keychain from './keychain';
import { deriveKey, convertLegacy } from './webkit';
import { playBytes, speak, stopAll } from './audio';
import { setupNotifications, pushToken, sendPush, planReminders, updateWidget, onNotificationAction } from './notify';
import { toast } from './toast';
import * as haptics from './haptics';
import { supabase, signInWithApple, hasSession } from './supabase';
import { supabaseBackend } from '../backend/supabase';
import { createDemo, DEMO_PIN } from './demo';

import { setRandomSource, verifyCheck, memberProof, makeCheck, newSalt, sealJSON, bytesToB64, b64ToBytes } from '../core/crypto';
import { createStore } from '../core/store';
import { PEOPLE, LANGS, other, today, uid, widgetFeed, blobPaths, legacyAudio, GALLERY, US_PHOTO, SHARED_ID, EMPTY_SHARED } from '../core/model';
import { grade as gradeCard, nudge as nudgeCard } from '../core/practice';
import { createOp, editOp, deleteOp, setAudioOp, addAttemptOp, reactOp, swapFileOp, setSharedOp, addPhotoOp, removePhotoOp, challengeScoreOp } from '../core/ops';
import { migrateFromSite, readOldMeta } from '../core/migrate';
import starters from '../core/starters.json';

if (Platform.OS !== 'web') setRandomSource((n) => ExpoCrypto.getRandomBytes(n));

const Ctx = createContext(null);
export const useSession = () => useContext(Ctx);

const NEW_ITERATIONS = 600000;
const friendly = (e) => {
  const m = String(e?.message || e);
  if (/wrong PIN/i.test(m)) return "That PIN doesn't match. Try again?";
  if (/seat already taken/i.test(m)) return 'Someone already took that spot. Pick the other one?';
  if (/vault already exists/i.test(m)) return 'Your partner just set things up. Try again to join them.';
  if (/network|fetch|timed out|Failed to fetch/i.test(m)) return "Can't reach the internet right now.";
  if (/ERR_REQUEST_CANCELED|canceled/i.test(m)) return null;
  return m;
};

export function SessionProvider({ children, onOpen }) {
  const [phase, setPhase] = useState('loading');
  const [error, setError] = useState(null);
  const [vault, setVault] = useState(null);   // { vault, taken, me } from the server
  const [me, setMe] = useState(null);
  const [phrases, setPhrases] = useState([]);
  const [shared, setShared] = useState({ ...EMPTY_SHARED, challenges: [] });
  const [status, setStatus] = useState({ pending: 0, online: true });
  const [prefs, setPrefs] = useState({ srs: { gu: {}, bn: {} }, practiced: [], best: {}, seen: [], faceId: true, reminders: true });
  const [importing, setImporting] = useState(null);

  const backend = useRef(null);
  const store = useRef(null);
  const key = useRef(null);
  const demo = useRef(null);

  // ---------- starting up ----------

  const decide = useCallback(async () => {
    setError(null);
    try {
      if (DEMO) {
        if (!demo.current) {
          const step = Platform.OS === 'web' ? new URLSearchParams(globalThis.location?.search || '').get('step') : null;
          demo.current = await createDemo({ step });
          backend.current = demo.current.backend;
        }
      } else {
        if (!(await hasSession())) return setPhase('signin');
        backend.current = backend.current || supabaseBackend(supabase, { url: SUPABASE_URL, anonKey: SUPABASE_ANON_KEY });
      }
      const s = await backend.current.status();
      setVault(s);
      if (!s.vault) return setPhase('setup');
      if (!s.me) return setPhase('claim');
      setMe(s.me);
      await kv.set('me', s.me);
      const saved = await keychain.loadKey();
      if (saved && verifyCheck(saved, s.vault.check)) {
        key.current = saved;
        const faceId = (await getJSON('settings', {})).faceId !== false;
        if (faceId && (await keychain.canUseFaceID())) return setPhase('locked');
        return open(s.me);
      }
      setPhase('pin');
    } catch (e) {
      // Offline with a key already on the phone: open from the cache.
      const saved = await keychain.loadKey();
      const savedMe = await kv.get('me');
      if (saved && savedMe) {
        key.current = saved;
        setMe(savedMe);
        if (!backend.current && !DEMO) backend.current = supabaseBackend(supabase, { url: SUPABASE_URL, anonKey: SUPABASE_ANON_KEY });
        const faceId = (await getJSON('settings', {})).faceId !== false;
        if (faceId && (await keychain.canUseFaceID())) return setPhase('locked');
        return open(savedMe);
      }
      setError(friendly(e));
      setPhase('offline');
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    setupNotifications();
    decide();
  }, [decide]);

  // ---------- opening the phrasebook ----------

  const open = useCallback(async (person) => {
    const settings = await getJSON('settings', {});
    const loaded = {
      srs: { gu: await getJSON(`srs.${person}.gu`, {}), bn: await getJSON(`srs.${person}.bn`, {}) },
      practiced: await getJSON(`practice.${person}`, []),
      best: await getJSON(`best.${person}`, {}),
      seen: await getJSON('seenReactions', []),
      faceId: settings.faceId !== false,
      reminders: settings.reminders !== false,
    };
    setPrefs(loaded);
    store.current?.stop();
    store.current = createStore({
      backend: backend.current,
      kv,
      blobs,
      key: key.current,
      me: person,
      log: (...a) => console.warn('[sync]', ...a),
      onChange: ({ phrases: list, shared: sh, status: st, news }) => {
        setPhrases(list);
        if (sh) setShared(sh);
        setStatus(st);
        if (news) { toast(news, { ms: 4000 }); haptics.bump(); }
      },
    });
    await store.current.load();
    setPhase('ready');
    store.current.refresh().then(async () => {
      // Old website voice notes first, so they're quick to play; then keep everything on the phone for offline.
      await convertOldVoices(store.current);
      const paths = [US_PHOTO, ...GALLERY, PEOPLE.dhruv.photo, PEOPLE.sohini.photo, ...store.current.shared.photos.map((x) => x.path), ...store.current.phrases.flatMap(blobPaths)];
      store.current.prefetch(paths);
    }).catch(() => {});
    store.current.live();
    registerDevice(person);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Voice notes from the old website are WebM, which iPhones can only play through the hidden browser,
  // slowly. Convert each one once, upload the copy and point the phrase at it. The original file
  // stays in storage. Either phone can do it; if both do, the second swap simply finds nothing to swap.
  async function convertOldVoices(s) {
    if (Platform.OS !== 'ios' || DEMO) return;
    let done = 0;
    for (const item of legacyAudio(s.phrases)) {
      if (store.current !== s) return; // locked or switched in the meantime
      if (!legacyAudio(s.phrases).some((x) => x.path === item.path)) continue; // the other phone got there first
      try {
        const out = await convertLegacy(bytesToB64(await s.readFile(item.path)), item.mime);
        const path = `data/audio/${uid('a')}.enc`;
        await s.addFile(path, b64ToBytes(out.b64), swapFileOp(item.id, item.path, path, out.mime));
        done++;
      } catch (e) {
        console.warn('could not convert', item.path, e);
      }
    }
    if (done) console.log(`converted ${done} old voice note${done > 1 ? 's' : ''}`);
  }

  async function registerDevice(person) {
    try {
      const t = await pushToken();
      if (t) await backend.current.registerDevice(t, person);
    } catch (e) {
      console.warn('push registration failed', e);
    }
  }

  // Back in the app, or back online: catch up and send anything waiting.
  useEffect(() => {
    if (phase !== 'ready') return undefined;
    const a = AppState.addEventListener('change', (s) => {
      if (s === 'active') { store.current?.refresh().catch(() => {}); store.current?.live(); }
    });
    let n = null;
    try {
      n = Network.addNetworkStateListener((s) => { if (s.isInternetReachable) store.current?.refresh().catch(() => {}); });
    } catch {}
    const timer = setInterval(() => { if (store.current?.status.pending) store.current.flush(); }, 30000);
    return () => { a.remove(); n?.remove?.(); clearInterval(timer); };
  }, [phase]);

  // Widget and evening reminder follow the phrasebook.
  useEffect(() => {
    if (phase !== 'ready' || !me) return;
    const feed = widgetFeed(phrases, me);
    updateWidget(feed);
    planReminders(feed, { enabled: prefs.reminders }).catch(() => {});
  }, [phase, me, phrases, prefs.reminders]);

  // ---------- getting in ----------

  const signIn = useCallback(async () => {
    setError(null);
    try {
      await signInWithApple();
      await decide();
    } catch (e) {
      setError(friendly(e));
    }
  }, [decide]);

  // First time for the two of you. Reuses the website's salt, so the same PIN opens the same files.
  const setup = useCallback(async ({ person, pin, onStep = () => {} }) => {
    setError(null);
    try {
      let meta = null;
      onStep('Looking for your website');
      try {
        meta = DEMO ? demo.current.oldSite : await readOldMeta();
      } catch {
        meta = null;
      }
      onStep('Checking your PIN');
      const salt = meta?.salt || newSalt();
      const iterations = meta?.iterations || NEW_ITERATIONS;
      const k = await deriveKey(pin, salt, iterations);
      if (meta && !verifyCheck(k, meta.check)) throw new Error('wrong PIN');
      await backend.current.createVault({ salt, iterations, check: meta?.check || makeCheck(k), proof: memberProof(k), person });
      key.current = k;
      await keychain.saveKey(k);
      setMe(person);
      await kv.set('me', person);
      if (meta && !DEMO) {
        onStep('Bringing everything over');
        const r = await migrateFromSite({ backend: backend.current, key: k, onProgress: setImporting });
        setImporting(null);
        if (r.missing.length) toast(`${r.missing.length} file${r.missing.length > 1 ? "s" : ''} couldn't be copied. Try "Import again" in Settings.`, { ms: 6000 });
      } else if (!meta) {
        onStep('Adding the starter pack');
        for (const [i, s] of starters.entries()) {
          await backend.current.insertPhrase({ id: s.id, enc: sealJSON(k, { ...s, date: null, addedBy: null, createdAt: new Date(Date.now() + i).toISOString(), starter: true, audio: {}, attempts: [] }) });
        }
      }
      await open(person);
      haptics.yay();
      return true;
    } catch (e) {
      setImporting(null);
      setError(friendly(e));
      haptics.nope();
      return false;
    }
  }, [open]);

  // Joining (claim) or a new phone (pin). Same PIN, same key.
  const unlockWithPin = useCallback(async ({ person, pin }) => {
    setError(null);
    try {
      const s = vault || (await backend.current.status());
      const k = await deriveKey(pin, s.vault.salt, s.vault.iterations);
      if (!verifyCheck(k, s.vault.check)) throw new Error('wrong PIN');
      if (!s.me) await backend.current.claimPerson(person, memberProof(k));
      key.current = k;
      await keychain.saveKey(k);
      const who = s.me || person;
      setMe(who);
      await kv.set('me', who);
      await open(who);
      haptics.yay();
      return true;
    } catch (e) {
      setError(friendly(e));
      haptics.nope();
      return false;
    }
  }, [vault, open]);

  const unlockWithFaceID = useCallback(async () => {
    if (await keychain.confirmItsYou()) {
      await open(me || (await kv.get('me')));
      return true;
    }
    return false;
  }, [me, open]);

  // Forget the key on this phone; the PIN is needed again.
  const lock = useCallback(async () => {
    stopAll();
    store.current?.stop();
    key.current = null;
    await keychain.forgetKey();
    setPhrases([]);
    setPhase('pin');
  }, []);

  // Everything off this phone, and sign out.
  const forgetPhone = useCallback(async () => {
    await lock();
    await clearAll();
    wipeFiles();
    if (supabase) await supabase.auth.signOut().catch(() => {});
    backend.current = DEMO ? backend.current : null;
    setMe(null);
    setPhase(DEMO ? 'pin' : 'signin');
  }, [lock]);

  // ---------- partner notifications ----------

  const notifyPartner = useCallback(async (title, body, data = {}, category) => {
    if (!me) return;
    try {
      const tokens = await backend.current.devicesFor(other(me));
      await sendPush(tokens, { title, body, data, category });
    } catch (e) {
      console.warn('notify failed', e);
    }
  }, [me]);

  // ---------- changes ----------

  const byId = useCallback((id) => phrases.find((p) => p.id === id) || null, [phrases]);

  const addPhrase = useCallback(async (fields, { isToday }) => {
    const p = { id: uid('p'), ...fields, date: isToday ? today() : null, addedBy: me, createdAt: new Date().toISOString(), starter: false, audio: {}, attempts: [] };
    await store.current.change(createOp(p));
    haptics.yay();
    const theirs = PEOPLE[other(me)].native;
    notifyPartner(`${PEOPLE[me].name} added ${isToday ? "today's phrase" : 'a phrase'} 💌`,
      `"${p.english}"${p[theirs] ? ` · ${p[theirs].roman}` : ` · how do you say it in ${LANGS[theirs].name}?`}`, { phraseId: p.id, kind: 'phrase' });
    return p.id;
  }, [me, notifyPartner]);

  const editPhrase = useCallback(async (id, fields) => {
    const before = byId(id);
    await store.current.change(editOp(id, fields));
    const mine = PEOPLE[me].native;
    if (fields[mine]?.roman && !before?.[mine]?.roman) {
      notifyPartner(`${PEOPLE[me].name} added the ${LANGS[mine].name} ✍️`, `"${fields.english || before?.english}" is "${fields[mine].roman}"`, { phraseId: id, kind: 'phrase' });
    }
  }, [me, byId, notifyPartner]);

  const deletePhrase = useCallback(async (id) => {
    await store.current.change(deleteOp(id));
    haptics.thud();
  }, []);

  const react = useCallback(async (id, attemptId, reaction) => {
    const p = byId(id);
    const a = p?.attempts?.find((x) => x.id === attemptId);
    if (!a || a.reaction === reaction) return;
    await store.current.change(reactOp(id, attemptId, reaction));
    const said = ` on your "${p[a.lang]?.roman}"`;
    if (reaction === 'shabash') {
      haptics.yay();
      notifyPartner(`${PEOPLE[me].name} says Shabash! 👏`, `Well done${said}.`, { phraseId: id, kind: 'reaction' });
    } else {
      haptics.bump();
      notifyPartner(`${PEOPLE[me].name} says: almost! 🔁`, `Give it another go${said}.`, { phraseId: id, kind: 'reaction' });
    }
  }, [me, byId, notifyPartner]);

  // kind: 'teach' (your own language, for your partner) or 'attempt' (you trying theirs)
  const saveRecording = useCallback(async ({ id, lang, kind, uri, mime = 'audio/mp4' }) => {
    const p = byId(id);
    const bytes = await readUri(uri);
    const path = `data/audio/${uid('a')}.enc`;
    const at = new Date().toISOString();
    if (kind === 'teach') {
      await store.current.addFile(path, bytes, setAudioOp(id, lang, { path, mime, by: me, at }));
      notifyPartner(`${PEOPLE[me].name} recorded "${p.english}" 🎧`, `Tap to hear it in ${LANGS[lang].name}.`, { phraseId: id, kind: 'voice', lang }, 'voice');
    } else {
      const attempt = { id: uid('t'), by: me, lang, path, mime, at };
      await store.current.addFile(path, bytes, addAttemptOp(id, attempt));
      notifyPartner(`${PEOPLE[me].name} tried your ${LANGS[lang].name}! 🗣️`, `"${p[lang].roman}". Give it a listen?`, { phraseId: id, attemptId: attempt.id, kind: 'try' }, 'try');
    }
    haptics.yay();
  }, [me, byId, notifyPartner]);

  // ---------- sound ----------

  const play = useCallback(async (p, lang) => {
    const a = p.audio?.[lang];
    const id = `${p.id}:${lang}`;
    if (!a) return speak(id, p, lang);
    try {
      await playBytes(id, a.path, await store.current.readFile(a.path), a.mime);
    } catch (e) {
      console.warn(e);
      speak(id, p, lang); // the recording couldn't load (offline?), so the phone reads it instead
    }
  }, []);

  const playAttempt = useCallback(async (p, a) => {
    try {
      await playBytes(`try:${a.id}`, a.path, await store.current.readFile(a.path), a.mime);
    } catch {
      toast("Couldn't play that one. Are you offline?");
    }
  }, []);

  // Photos and voices can only be opened once the PIN key is here. Changes identity on unlock,
  // so anything that asked too early tries again.
  const readFile = useCallback(
    (path) => (phase === 'ready' && store.current ? store.current.readFile(path) : Promise.reject(new Error('locked'))),
    [phase],
  );

  // ---------- practice progress (kept on this phone) ----------

  const grade = useCallback((lang, id, delta) => {
    setPrefs((pr) => {
      const srs = { ...pr.srs, [lang]: gradeCard(pr.srs[lang], id, delta) };
      setJSON(`srs.${me}.${lang}`, srs[lang]);
      return { ...pr, srs };
    });
  }, [me]);

  const markPracticed = useCallback(() => {
    setPrefs((pr) => {
      if (pr.practiced.includes(today())) return pr;
      const practiced = [...pr.practiced, today()].slice(-400);
      setJSON(`practice.${me}`, practiced);
      return { ...pr, practiced };
    });
  }, [me]);

  // A right or wrong answer in any game moves the card a little, without the full flashcard jump.
  const nudge = useCallback((lang, id, correct) => {
    setPrefs((pr) => {
      const next = nudgeCard(pr.srs[lang] || {}, id, correct);
      if (next === pr.srs[lang]) return pr;
      setJSON(`srs.${me}.${lang}`, next);
      return { ...pr, srs: { ...pr.srs, [lang]: next } };
    });
  }, [me]);

  // Returns { best, prev }: best is true for a new record. Times are lower-is-better; scores pass higher=true.
  const recordBest = useCallback((game, lang, value, higher = false) => {
    const k = `${game}.${lang}`;
    const prev = prefs.best[k];
    if (prev != null && (higher ? prev >= value : prev <= value)) return { best: false, prev };
    setPrefs((pr) => {
      const best = { ...pr.best, [k]: value };
      setJSON(`best.${me}`, best);
      return { ...pr, best };
    });
    return { best: true, prev };
  }, [me, prefs.best]);

  // ---------- challenges ----------

  const sendChallenge = useCallback(async (spec, score, game = 'quiz') => {
    const to = other(me);
    const row = { id: `_ch${uid('')}`, kind: 'challenge', game, from: me, to, spec, createdAt: new Date().toISOString(), scores: {} };
    await store.current.change(createOp(row), challengeScoreOp(row.id, me, { score, n: spec.length, at: row.createdAt }));
    notifyPartner(`${PEOPLE[me].name} sent you a ${game === 'hard' ? 'hard challenge 🔥' : game === 'flash' ? 'flashcard challenge 🃏' : 'challenge 🏆'}`, `${score}/${spec.length} on your ${LANGS[PEOPLE[me].learns].name}. Can you beat it in ${LANGS[PEOPLE[to].learns].name}?`, { kind: 'challenge', challengeId: row.id });
    return row.id;
  }, [me, notifyPartner]);

  const answerChallenge = useCallback(async (id, score, n) => {
    const c = store.current.shared.challenges.find((x) => x.id === id);
    if (!c || c.scores?.[me]) return;
    await store.current.change(challengeScoreOp(id, me, { score, n, at: new Date().toISOString() }));
    const theirs = c.scores?.[c.from]?.score ?? 0;
    const verdict = score > theirs ? `beat your ${theirs} 😤` : score === theirs ? `tied with you at ${theirs} 🤝` : `couldn't beat your ${theirs} 😏`;
    notifyPartner(`${PEOPLE[me].name} scored ${score}/${n}`, `In your challenge, ${PEOPLE[me].name} ${verdict}`, { kind: 'challenge', challengeId: id });
  }, [me, notifyPartner]);

  const markSeen = useCallback((attemptId) => {
    setPrefs((pr) => {
      const seen = [...pr.seen, attemptId].slice(-500);
      setJSON('seenReactions', seen);
      return { ...pr, seen };
    });
  }, []);

  // ---------- things you share: wedding date and album ----------

  // The shared record is created on first use; replaying the create is harmless.
  const withShared = (...ops) => [createOp({ ...EMPTY_SHARED }), ...ops];

  const setWeddingDate = useCallback(async (date) => {
    await store.current.change(...withShared(setSharedOp(SHARED_ID, { weddingDate: date || null })));
  }, []);

  // Pick photos, shrink them to a sensible size, encrypt and add them to the album.
  const addPhotos = useCallback(async () => {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: 10, quality: 1 });
    if (res.canceled || !res.assets?.length) return 0;
    let n = 0;
    for (const asset of res.assets) {
      try {
        const ctx = ImageManipulator.manipulate(asset.uri);
        if ((asset.width || 0) > 1600) ctx.resize({ width: 1600 });
        const img = await ctx.renderAsync();
        const out = await img.saveAsync({ format: SaveFormat.JPEG, compress: 0.82 });
        const bytes = await readUri(out.uri);
        const path = `data/photos/${uid('ph')}.enc`;
        const photo = { id: uid('ph'), path, by: me, at: new Date().toISOString(), w: out.width, h: out.height };
        await store.current.addFile(path, bytes, ...withShared(addPhotoOp(SHARED_ID, photo)));
        n++;
      } catch (e) {
        console.warn('could not add photo', e);
      }
    }
    if (n) {
      haptics.yay();
      notifyPartner(`${PEOPLE[me].name} added ${n === 1 ? 'a photo' : `${n} photos`} to your album 📸`, 'Open Us to see.', { kind: 'photo' });
    }
    return n;
  }, [me, notifyPartner]);

  const removePhoto = useCallback(async (photoId) => {
    await store.current.change(...withShared(removePhotoOp(SHARED_ID, photoId)));
  }, []);

  const setSetting = useCallback(async (name, value) => {
    const s = { ...(await getJSON('settings', {})), [name]: value };
    await setJSON('settings', s);
    setPrefs((pr) => ({ ...pr, [name]: value }));
  }, []);

  const importAgain = useCallback(async () => {
    try {
      const r = await migrateFromSite({ backend: backend.current, key: key.current, onProgress: setImporting });
      setImporting(null);
      await store.current.refresh();
      toast(r.added || r.copied ? `Brought over ${r.added} phrase${r.added === 1 ? '' : 's'} and ${r.copied} file${r.copied === 1 ? '' : 's'} ✓` : 'Already up to date ✓');
    } catch (e) {
      setImporting(null);
      toast(friendly(e) || 'Import failed', { ms: 5000 });
    }
  }, []);

  // ---------- notification buttons ----------

  const handleAction = useCallback(({ action, data }) => {
    if (data?.kind === 'challenge') return onOpen?.(null, { route: '/practice' });
    if (!data?.phraseId) return;
    if (action === 'shabash' && data.attemptId) {
      react(data.phraseId, data.attemptId, 'shabash');
      toast('Shabash sent 👏');
    }
    onOpen?.(data.phraseId, { play: action === 'listen' ? (data.attemptId ? `try:${data.attemptId}` : data.lang || 'auto') : null });
  }, [react, onOpen]);

  // A tap can arrive before the phrasebook is open (it may be what launched the app), so it waits here.
  const [pendingAction, setPendingAction] = useState(null);
  useEffect(() => onNotificationAction(setPendingAction), []);
  useEffect(() => {
    if (phase === 'ready' && pendingAction && (phrases.length || pendingAction.data?.kind === 'challenge')) {
      setPendingAction(null);
      handleAction(pendingAction);
    }
  }, [phase, pendingAction, phrases.length, handleAction]);

  const value = useMemo(() => ({
    phase, error, setError, vault, me, partner: me ? other(me) : null, phrases, shared, status, prefs, importing, setWeddingDate, addPhotos, removePhoto,
    demo: DEMO, demoPin: DEMO ? DEMO_PIN : null,
    signIn, setup, unlockWithPin, unlockWithFaceID, lock, forgetPhone, retry: decide,
    byId, addPhrase, editPhrase, deletePhrase, react, saveRecording,
    play, playAttempt, readFile, grade, nudge, markPracticed, recordBest, sendChallenge, answerChallenge, markSeen, setSetting, importAgain,
    sync: () => store.current?.refresh().catch(() => toast("Can't reach the internet right now.")),
  }), [phase, error, vault, me, phrases, shared, status, prefs, importing, setWeddingDate, addPhotos, removePhoto, signIn, setup, unlockWithPin, unlockWithFaceID, lock, forgetPhone, decide, byId, addPhrase, editPhrase, deletePhrase, react, saveRecording, play, playAttempt, readFile, grade, nudge, markPracticed, recordBest, sendChallenge, answerChallenge, markSeen, setSetting, importAgain]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
