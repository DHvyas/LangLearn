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

export const MIN_POOL = { flash: 1, match: 3, quiz: 4, build: 2, listen: 4 };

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

export const buildPool = (phrases, lang) => pool(phrases, lang).filter((p) => p[lang].roman.trim().split(/\s+/).length >= 2);

export function buildRounds(phrases, lang, rand = Math.random) {
  return shuffle(buildPool(phrases, lang), rand).slice(0, 6);
}

// Word tiles in an order that isn't already the answer.
export function scrambleWords(roman, rand = Math.random) {
  const words = roman.trim().split(/\s+/);
  let tiles;
  do { tiles = shuffle(words.map((w, k) => ({ k, w })), rand); } while (words.length > 1 && tiles.every((t, k) => t.k === k));
  return tiles;
}

export const builtRight = (placed, roman) => norm(placed.map((t) => t.w).join(' ')) === norm(roman);

// Prefers phrases with a real recording, so you train on the real voice.
export function listenRounds(phrases, lang, rand = Math.random) {
  const P = pool(phrases, lang);
  const withRec = P.filter((p) => p.audio?.[lang]);
  const base = withRec.length >= 4 ? withRec : P;
  return shuffle(base, rand).slice(0, 6).map((p) => ({ p, options: shuffle([p, ...distractors(P, p, rand)], rand) }));
}
