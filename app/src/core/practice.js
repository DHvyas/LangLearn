// Spaced repetition and the rounds for each game. State in, state out; no storage here.

import { shuffle, today, addDays, norm } from './model.js';

// Days until the next review for each box. A card is "known" from box 3.
export const INTERVALS = [0, 1, 2, 4, 8, 16, 32, 64];
export const KNOWN_BOX = 3;

export const pool = (phrases, lang) => phrases.filter((p) => p.english && p[lang]?.roman);
export const dueList = (phrases, lang, srs, now = new Date()) => {
  const t = today(now);
  return pool(phrases, lang).filter((p) => srs[p.id] && srs[p.id].due <= t);
};
export const learnedCount = (phrases, lang, srs) => pool(phrases, lang).filter((p) => (srs[p.id]?.box || 0) >= KNOWN_BOX).length;
export const boxOf = (srs, id) => srs[id]?.box || 0;

// delta: -1 forgot, 1 got it, 2 easy
export function grade(srs, id, delta, now = new Date()) {
  const box = delta < 0 ? 0 : Math.min((srs[id]?.box || 0) + delta, INTERVALS.length - 1);
  return { ...srs, [id]: { box, due: delta < 0 ? today(now) : addDays(INTERVALS[box], now) } };
}

// Due cards first, topped up with new ones to ten. If nothing is due or new, ten at random.
export function flashQueue(phrases, lang, srs, now = new Date(), rand = Math.random) {
  const all = pool(phrases, lang), t = today(now);
  const due = shuffle(all.filter((p) => srs[p.id] && srs[p.id].due <= t), rand);
  const fresh = shuffle(all.filter((p) => !srs[p.id]), rand).slice(0, Math.max(0, 10 - due.length));
  const q = due.concat(fresh);
  if (q.length) return { queue: q, extra: false };
  return { queue: shuffle(all, rand).slice(0, 10), extra: true };
}

export const MIN_POOL = { flash: 1, match: 3, quiz: 4, build: 2, listen: 4, challenge: 4, type: 3, hard: 6 };

export function matchRound(phrases, lang, rand = Math.random) {
  const items = shuffle(pool(phrases, lang), rand).slice(0, 5);
  return { items, left: shuffle(items, rand), right: shuffle(items, rand) };
}

const distractors = (P, p, rand) => shuffle(P.filter((x) => x.id !== p.id && x.english !== p.english), rand).slice(0, 3);

// Alternates direction: odd questions show the language and ask for the meaning.
export function quizRounds(phrases, lang, rand = Math.random) {
  const P = pool(phrases, lang);
  return shuffle(P, rand).slice(0, 8).map((p, k) => ({ p, reverse: k % 2 === 1, options: shuffle([p, ...distractors(P, p, rand)], rand) }));
}

// Words without their punctuation, so "koto?" doesn't give away which word goes last.
export const wordsOf = (roman) => roman.trim().split(/\s+/).map((w) => w.replace(/[^\p{L}\p{N}'’-]/gu, '')).filter(Boolean);

export const buildPool = (phrases, lang) => pool(phrases, lang).filter((p) => wordsOf(p[lang].roman).length >= 2);

// Longer phrases first: three or more words make a real puzzle. Two-word ones only fill in.
export function buildRounds(phrases, lang, rand = Math.random) {
  const all = shuffle(buildPool(phrases, lang), rand);
  const long = all.filter((p) => wordsOf(p[lang].roman).length >= 3);
  return [...long, ...all.filter((p) => !long.includes(p))].slice(0, 6);
}

// The answer's words in a shuffled order that isn't already right, plus a couple of decoy
// words from other phrases. k is the answer position; decoys have k = -1.
export function scrambleWords(roman, rand = Math.random, others = [], decoys = 2) {
  const words = wordsOf(roman);
  const have = new Set(words.map(norm));
  const spare = shuffle([...new Set(others.flatMap((r) => wordsOf(r)).filter((w) => !have.has(norm(w))))], rand).slice(0, decoys);
  let tiles;
  do {
    tiles = shuffle([...words.map((w, k) => ({ k, w })), ...spare.map((w, j) => ({ k: -1 - j, w }))], rand);
  } while (words.length > 1 && tiles.filter((t) => t.k >= 0).every((t, k) => t.k === k));
  return tiles;
}

export const answerLength = (roman) => wordsOf(roman).length;
export const builtRight = (placed, roman) => norm(placed.map((t) => t.w).join(' ')) === norm(wordsOf(roman).join(' '));

// Only real recordings: the phone has no Bengali or Gujarati voice, and guessing from a
// Hindi or English voice would train the wrong sounds.
export const listenPool = (phrases, lang) => pool(phrases, lang).filter((p) => p.audio?.[lang]?.path);

export function listenRounds(phrases, lang, rand = Math.random) {
  const P = pool(phrases, lang);
  return shuffle(listenPool(phrases, lang), rand).slice(0, 6).map((p) => ({ p, options: shuffle([p, ...distractors(P, p, rand)], rand) }));
}

// Getting it right in any game counts a little: a new phrase starts its schedule, and one that
// was due moves up a box. A miss brings it back for review today without wiping its progress.
export function nudge(srs, id, correct, now = new Date()) {
  const t = today(now);
  const cur = srs[id];
  if (correct) {
    if (!cur) return { ...srs, [id]: { box: 1, due: addDays(INTERVALS[1], now) } };
    if (cur.due <= t) return grade(srs, id, 1, now);
    return srs;
  }
  return cur ? { ...srs, [id]: { ...cur, due: t } } : srs;
}

// ---------- challenges ----------

// A quiz you send to your partner. They answer the same phrases in the language they're learning,
// so it's fair: you in theirs, them in yours. Only phrases that have both languages qualify.
export const challengePool = (phrases) => phrases.filter((p) => p.english && p.gu?.roman && p.bn?.roman);

export function challengeRounds(phrases, rand = Math.random) {
  const P = challengePool(phrases);
  return shuffle(P, rand).slice(0, 8).map((p, k) => ({
    id: p.id,
    reverse: k % 2 === 1,
    options: shuffle([p, ...distractors(P, p, rand)], rand).map((o) => o.id),
  }));
}

// Turns a saved challenge back into quiz rounds for one language. Phrases deleted since are skipped.
export function roundsFromSpec(phrases, spec, lang) {
  const by = new Map(phrases.map((p) => [p.id, p]));
  const ok = (p) => p && p.english && p[lang]?.roman;
  return spec.map((r) => ({ p: by.get(r.id), reverse: r.reverse, mode: r.mode, options: r.options.map((id) => by.get(id)).filter(ok) }))
    .filter((r) => ok(r.p) && (r.mode === 'type' || r.mode === 'flash' || r.options.length >= 2) && (r.mode !== 'ear' || r.p.audio?.[lang]?.path));
}

// ---------- type it (forgiving spelling) ----------

// Everyone romanizes differently: che/chhe, bau/bahu, bhookh/bhukh, kokhon/kakhon. This boils a phrase down
// to its sound skeleton so those all match, then allows a few slips on top.
export function loose(s) {
  return norm(s)
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/w/g, 'v').replace(/z/g, 'j').replace(/q/g, 'k').replace(/ph/g, 'f').replace(/x/g, 'ks')
    .replace(/\Bh/g, '') // drop every h inside a word: chh/ch, bh/b, bahu/bau
    .replace(/ee/g, 'i').replace(/oo/g, 'u').replace(/ou/g, 'o')
    .replace(/y(?=[aeiou])/g, '')
    .replace(/(.)\1+/g, '$1')
    .replace(/\s+/g, ' ').trim();
}

function distance(a, b) {
  const m = a.length, n = b.length;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[n];
}

// 'right' (a different spelling still counts), 'close' (one or two slips), or 'wrong'.
export function typedRight(input, roman) {
  const a = loose(input), b = loose(roman);
  if (!a) return 'wrong';
  const d = distance(a.replace(/ /g, ''), b.replace(/ /g, ''));
  const len = b.replace(/ /g, '').length;
  if (d <= Math.max(1, Math.floor(len * 0.12))) return 'right';
  if (d <= Math.max(2, Math.floor(len * 0.3))) return 'close';
  return 'wrong';
}

export function typeRounds(phrases, lang, rand = Math.random) {
  return shuffle(pool(phrases, lang), rand).slice(0, 6).map((p) => ({ p, mode: 'type' }));
}

// ---------- hard challenge ----------

// Half the rounds play only your partner's voice (no words on screen), half ask you to type it from memory.
// Needs recordings in both languages so both of you can play the same phrases.
export const hardPool = (phrases) => challengePool(phrases).filter((p) => p.audio?.gu?.path && p.audio?.bn?.path);

export function hardRounds(phrases, rand = Math.random) {
  const P = hardPool(phrases);
  return shuffle(P, rand).slice(0, 8).map((p, k) => ({
    id: p.id,
    mode: k % 2 ? 'type' : 'ear',
    options: k % 2 ? [p.id] : shuffle([p, ...distractors(P, p, rand)], rand).map((o) => o.id),
  }));
}

// ---------- flashcard challenge ----------

// Ten cards: see the English, say it out loud, flip, and be honest. Same cards for both of you, each in your own
// learning language. Self-marked, so it runs on trust (and a little teasing).
export const CHALLENGE_NAMES = { quiz: 'challenge', hard: 'hard challenge', flash: 'flashcard challenge' };

export function flashChallengeRounds(phrases, rand = Math.random) {
  return shuffle(challengePool(phrases), rand).slice(0, 10).map((p) => ({ id: p.id, mode: 'flash', options: [] }));
}
