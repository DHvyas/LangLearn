// Who's who, and everything the screens work out from the phrase list.
// Pure functions: the same inputs always give the same answer, so they're easy to test.

export const PEOPLE = {
  dhruv: { id: 'dhruv', name: 'Dhruv', native: 'gu', learns: 'bn', photo: 'data/photos/avatar-dhruv.enc', bio: 'Gujarati through and through' },
  sohini: { id: 'sohini', name: 'Sohini', native: 'bn', learns: 'gu', photo: 'data/photos/avatar-sohini.enc', bio: 'Bengali through and through' },
};

export const LANGS = {
  gu: { id: 'gu', name: 'Gujarati', teacher: 'dhruv', tts: 'gu-IN', cheer: 'Shabash!', cheerMeaning: 'well done', example: 'Kem cho?', scriptExample: 'કેમ છો?' },
  bn: { id: 'bn', name: 'Bengali', teacher: 'sohini', tts: 'bn-IN', cheer: 'Darun!', cheerMeaning: 'amazing', example: 'Kemon acho?', scriptExample: 'কেমন আছো?' },
};

export const GALLERY = ['s3', 'd1', 's1', 'd2', 's2'].map((n) => `data/photos/${n}.enc`);
export const US_PHOTO = 'data/photos/us.enc';
export const EMOJIS = ['💬', '❤️', '🍛', '☕', '😂', '🌙', '☀️', '🛍️', '🙏', '😴', '🎉', '🥺', '🏠', '🚗', '📞', '🌧️'];

export const other = (id) => (id === 'dhruv' ? 'sohini' : 'dhruv');

// ---------- small helpers ----------

export const localDate = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const today = (now = new Date()) => localDate(now);
export const addDays = (n, now = new Date()) => { const d = new Date(now); d.setDate(d.getDate() + n); return localDate(d); };
export const fmtDate = (s) => new Date(s + 'T12:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
export const fmtMonth = (s) => new Date(s + 'T12:00').toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
export const norm = (s) => String(s || '').toLowerCase().replace(/[^\p{L}\p{N} ]/gu, '').replace(/\s+/g, ' ').trim();
export const uid = (prefix) => prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

export function shuffle(a, rand = Math.random) {
  a = [...a];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Days in a row ending today (or yesterday, so the streak survives until tonight).
export function runStreak(dates, now = new Date()) {
  const set = new Set(dates);
  const d = new Date(now);
  if (!set.has(localDate(d))) d.setDate(d.getDate() - 1);
  let n = 0;
  while (set.has(localDate(d))) { n++; d.setDate(d.getDate() - 1); }
  return n;
}

export function greeting(me, now = new Date()) {
  const h = now.getHours();
  const slot = h < 12 ? 0 : h < 17 ? 1 : h < 21 ? 2 : 3;
  const lang = PEOPLE[me].learns;
  const words = {
    bn: ['Shubho sokal', 'Shubho dupur', 'Shubho shondhya', 'Shubho ratri'],
    gu: ['Suprabhat', 'Shubh bapor', 'Shubh saanj', 'Shubh ratri'],
  }[lang];
  return { text: words[slot], meaning: ['Good morning', 'Good afternoon', 'Good evening', 'Good night'][slot], lang };
}

// ---------- today ----------

export const dated = (phrases) => phrases.filter((p) => p.date).sort((a, b) => a.date.localeCompare(b.date) || (a.createdAt || '').localeCompare(b.createdAt || ''));

export function todayInfo(phrases, me, now = new Date()) {
  const t = today(now);
  const list = dated(phrases);
  const todays = list.filter((p) => p.date === t);
  const last = list[list.length - 1];
  return {
    phrase: todays[todays.length - 1] || null,
    turn: last ? other(last.addedBy || me) : me,
    streak: runStreak(list.map((p) => p.date), now),
    sharedCount: list.length,
    latest: last || null,
  };
}

// What the home-screen widget and the evening reminder show.
export function widgetFeed(phrases, me, now = new Date()) {
  const info = todayInfo(phrases, me, now);
  const lang = PEOPLE[me].learns;
  const shown = info.phrase || info.latest || phrases.find((p) => p[lang]?.roman);
  return {
    day: today(now),
    hasToday: !!info.phrase,
    reminder: info.turn === me ? "It's your turn to pick today's phrase." : `${PEOPLE[info.turn].name}'s turn to pick today's phrase.`,
    english: shown?.english || '',
    roman: shown?.[lang]?.roman || '…',
    emoji: shown?.emoji || '💬',
    langName: LANGS[lang].name,
    teacherName: PEOPLE[LANGS[lang].teacher].name,
    streak: info.streak,
  };
}

// ---------- "for you" inbox ----------

export function inboxItems(phrases, me, seenReactions = []) {
  const partner = other(me), mine = PEOPLE[me].native, seen = new Set(seenReactions);
  const items = [];
  for (const p of phrases) {
    for (const a of p.attempts || []) {
      if (a.by === partner && !a.reaction) items.push({ type: 'attempt', key: 'a' + a.id, p, a });
      if (a.by === me && a.reaction && !seen.has(a.id)) items.push({ type: 'reaction', key: 'r' + a.id, p, a });
    }
    if (p.english && !p[mine]?.roman) items.push({ type: 'fill', key: 'f' + p.id, p });
  }
  const needVoice = phrases.filter((p) => p[mine]?.roman && !p.audio?.[mine]);
  needVoice.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  if (needVoice.length) items.push({ type: 'voice', key: 'voice', list: needVoice, p: needVoice[0] });
  return items;
}

// A one-line heads-up about what the partner just did, e.g. "Sohini added "Good night" 💌".
export function whatsNew(before, after, me) {
  const partner = other(me), name = PEOPLE[partner].name, lang = PEOPLE[partner].native;
  const old = new Map(before.map((p) => [p.id, p]));
  const msgs = [];
  for (const p of after) {
    const o = old.get(p.id);
    if (!o) { if (p.addedBy === partner) msgs.push(`${name} added "${p.english}" 💌`); continue; }
    if (p[lang]?.roman && !o[lang]?.roman) msgs.push(`${name} added the ${LANGS[lang].name} for "${p.english}" ✍️`);
    if (p.audio?.[lang] && p.audio[lang].at !== o.audio?.[lang]?.at) msgs.push(`${name} recorded "${p.english}" 🎧`);
    const oldTries = new Map((o.attempts || []).map((a) => [a.id, a]));
    for (const a of p.attempts || []) {
      const oa = oldTries.get(a.id);
      if (!oa && a.by === partner) msgs.push(`${name} tried saying "${p.english}" 🗣️`);
      if (oa && a.by === me && a.reaction && !oa.reaction) msgs.push(a.reaction === 'shabash' ? `${name} says Shabash! 🎉` : `${name} says: try again 🔁`);
    }
  }
  if (!msgs.length) return '';
  return msgs.length === 1 ? msgs[0] : `${msgs[0]} (+${msgs.length - 1} more)`;
}

// ---------- phrasebook ----------

export const FILTERS = [['all', 'All'], ['daily', 'Ours'], ['starter', 'Starter pack'], ['voice', 'Needs a voice']];

export function phrasebook(phrases, { q = '', filter = 'all' } = {}) {
  const nq = norm(q);
  const list = phrases.filter((p) => {
    if (filter === 'daily' && !p.date) return false;
    if (filter === 'starter' && !p.starter) return false;
    if (filter === 'voice' && p.audio?.gu && p.audio?.bn) return false;
    if (!nq) return true;
    return norm([p.english, p.gu?.roman, p.bn?.roman, p.note].join(' ')).includes(nq);
  });
  const daily = list.filter((p) => p.date).sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt || '').localeCompare(a.createdAt || ''));
  const sections = [];
  for (const p of daily) {
    const title = fmtMonth(p.date);
    if (sections[sections.length - 1]?.title !== title) sections.push({ title, data: [] });
    sections[sections.length - 1].data.push(p);
  }
  const family = list.filter((p) => !p.date && p.pack);
  if (family.length) sections.push({ title: 'Meeting the family', data: family });
  const more = list.filter((p) => !p.date && !p.pack && !p.starter);
  if (more.length) sections.push({ title: 'More of ours', data: more });
  const starters = list.filter((p) => !p.date && !p.pack && p.starter);
  if (starters.length) sections.push({ title: 'Starter pack', hint: 'Edit these to sound like home', data: starters });
  return sections;
}

// ---------- suggestion packs ----------

// Pack items are drafts: you add one (after fixing it to how your family says it) and it becomes a normal phrase
// that remembers which suggestion it came from.
export const packItems = (pack) => pack.sections.flatMap((s) => s.items.map((it) => ({ ...it, section: s.id })));
export const packAdded = (phrases) => new Set(phrases.map((p) => p.pack).filter(Boolean));

// ---------- us ----------

export function personStats(phrases, id) {
  let voices = 0, tries = 0, shabash = 0;
  for (const p of phrases) {
    for (const a of Object.values(p.audio || {})) if (a?.by === id) voices++;
    for (const a of p.attempts || []) if (a.by === id) { tries++; if (a.reaction === 'shabash') shabash++; }
  }
  return { picked: phrases.filter((p) => p.addedBy === id).length, voices, tries, shabash };
}

export function daysTogether(phrases, now = new Date()) {
  const list = dated(phrases);
  if (!list.length) return 0;
  return Math.round((new Date(today(now) + 'T12:00') - new Date(list[0].date + 'T12:00')) / 864e5) + 1;
}

// ---------- the shared "us" record ----------
// One extra encrypted row, synced like a phrase, for things you both share: the wedding date and the album.
export const SHARED_ID = '_us';
export const isShared = (id) => typeof id === 'string' && id.startsWith('_');
export const EMPTY_SHARED = { id: SHARED_ID, kind: 'us', photos: [], createdAt: '' };
export const isChallenge = (id) => typeof id === 'string' && id.startsWith('_ch');

// A challenge is a fixed quiz one of you sends the other. Both answer the same phrases,
// each in the language they're learning. Newest first.
export function challengeStatus(c, me) {
  const mine = c.scores?.[me], theirs = c.scores?.[c.from === me ? c.to : c.from];
  if (!mine) return 'todo';
  if (!theirs) return 'waiting';
  return mine.score > theirs.score ? 'won' : mine.score < theirs.score ? 'lost' : 'tie';
}

export function daysUntil(date, now = new Date()) {
  if (!date) return null;
  return Math.round((new Date(date + 'T12:00') - new Date(today(now) + 'T12:00')) / 864e5);
}

const dayOf = (iso) => (iso ? localDate(new Date(iso)) : null);

// What each of you did in the last 7 days, for a little friendly competition.
export function thisWeek(phrases, now = new Date()) {
  const from = addDays(-6, now);
  const inWeek = (d) => d && d >= from && d <= today(now);
  const out = {};
  for (const id of Object.keys(PEOPLE)) out[id] = { taught: 0, voices: 0, tries: 0, shabash: 0 };
  for (const p of phrases) {
    if (p.addedBy && out[p.addedBy] && inWeek(p.date || dayOf(p.createdAt))) out[p.addedBy].taught++;
    for (const a of Object.values(p.audio || {})) if (a?.by && out[a.by] && inWeek(dayOf(a.at))) out[a.by].voices++;
    for (const a of p.attempts || []) {
      if (out[a.by] && inWeek(dayOf(a.at))) out[a.by].tries++;
      if (a.reaction === 'shabash' && out[a.by] && inWeek(dayOf(a.reactedAt))) out[a.by].shabash++;
    }
  }
  const score = (x) => x.taught * 3 + x.voices * 2 + x.tries;
  const [a, b] = Object.keys(PEOPLE);
  const lead = score(out[a]) === score(out[b]) ? null : score(out[a]) > score(out[b]) ? a : b;
  return { ...out, lead, quiet: !score(out[a]) && !score(out[b]) };
}

// Firsts and round numbers, worked out from what you've already done. Oldest first.
export function ourStory(phrases, now = new Date()) {
  const list = dated(phrases);
  const items = [];
  const push = (date, emoji, title, detail, who) => { if (date) items.push({ date, emoji, title, detail, who }); };
  if (list.length) push(list[0].date, '🌱', 'Day one', `"${list[0].english}"`, list[0].addedBy);

  const firstOf = (pick) => {
    let best = null;
    for (const p of phrases) for (const x of pick(p)) if (x.at && (!best || x.at < best.at)) best = { ...x, p };
    return best;
  };
  const v = firstOf((p) => Object.entries(p.audio || {}).filter(([, a]) => a?.at).map(([lang, a]) => ({ ...a, lang })));
  if (v) push(dayOf(v.at), '🎙️', 'First voice note', `${PEOPLE[v.by]?.name || 'One of you'} said "${v.p.english}" in ${LANGS[v.lang].name}`, v.by);
  const t = firstOf((p) => (p.attempts || []).filter((a) => a.at));
  if (t) push(dayOf(t.at), '🗣️', 'First try', `${PEOPLE[t.by]?.name || 'One of you'} tried "${t.p.english}" in ${LANGS[t.lang]?.name || 'the other language'}`, t.by);
  const s = firstOf((p) => (p.attempts || []).filter((a) => a.reaction === 'shabash' && a.reactedAt).map((a) => ({ ...a, at: a.reactedAt })));
  if (s) push(dayOf(s.at), '👏', 'First shabash', `For ${PEOPLE[s.by]?.name || 'a try'}'s "${s.p.english}"`, s.by);

  const goals = [10, 25, 50, 100, 200, 365];
  for (const n of goals) if (list.length >= n) push(list[n - 1].date, '🎉', `${n} phrases`, `Reached with "${list[n - 1].english}"`, list[n - 1].addedBy);

  // Streak milestones: the day a run of daily phrases first hit 7 and 30 days.
  const days = [...new Set(list.map((p) => p.date))].sort();
  let run = 0;
  const hit = {};
  for (let i = 0; i < days.length; i++) {
    run = i && addDays(1, new Date(days[i - 1] + 'T12:00')) === days[i] ? run + 1 : 1;
    for (const n of [7, 30, 100]) if (run === n && !hit[n]) hit[n] = days[i];
  }
  for (const n of [7, 30, 100]) push(hit[n], '🔥', n === 7 ? 'A whole week in a row' : `${n} days in a row`, 'A phrase every single day', null);

  items.sort((a, b) => a.date.localeCompare(b.date));
  const nextGoal = goals.find((n) => list.length < n);
  return { items, next: nextGoal ? { n: nextGoal, left: nextGoal - list.length } : null };
}

// Voice notes and tries recorded on the old website, in a format iPhones can't play natively.
export function legacyAudio(phrases) {
  const out = [];
  for (const p of phrases) {
    const files = [...Object.values(p.audio || {}), ...(p.attempts || [])];
    for (const a of files) if (a?.path && a.mime === 'audio/webm') out.push({ id: p.id, path: a.path, mime: a.mime });
  }
  return out;
}

// Every encrypted file a phrase points at (voices and tries).
export function blobPaths(p) {
  const out = [];
  for (const a of Object.values(p.audio || {})) if (a?.path) out.push(a.path);
  for (const a of p.attempts || []) if (a?.path) out.push(a.path);
  return out;
}
