// Made-up data for the web preview and for builds without a server. PIN: 1234.
import { createMemoryServer, memoryBackend } from '../backend/memory';
import { deriveKey, makeCheck, memberProof, sealJSON, newSalt } from '../core/crypto';
import { addDays } from '../core/model';
import starters from '../core/starters.json';

export const DEMO_PIN = '1234';
const ITER = 2000;

export async function createDemo({ step } = {}) {
  const server = createMemoryServer();
  const salt = newSalt();
  const key = await deriveKey(DEMO_PIN, salt, ITER);
  const partner = memoryBackend(server, 'demo-sohini');
  if (step === 'setup') return { backend: memoryBackend(server, 'demo-dhruv'), server, oldSite: { salt, iterations: ITER, check: makeCheck(key) } };
  await partner.createVault({ salt, iterations: ITER, check: makeCheck(key), proof: memberProof(key), person: 'sohini' });
  const me = memoryBackend(server, 'demo-dhruv');
  if (step !== 'claim') await me.claimPerson('dhruv', memberProof(key));

  const now = new Date();
  const at = (days, h = 9) => { const d = new Date(now); d.setDate(d.getDate() + days); d.setHours(h); return d.toISOString(); };
  const list = starters.map((s, i) => ({ ...s, date: null, addedBy: null, createdAt: `2026-11-01T00:00:${String(i).padStart(2, '0')}Z`, starter: true, audio: {}, attempts: [] }));
  const daily = [
    { id: 'd1', emoji: '☕', english: 'Shall we get chai?', gu: { roman: 'Chaa pishu?' }, bn: { roman: 'Cha khabe?' }, note: 'Asked at 4pm sharp, every single day.', date: addDays(-4), addedBy: 'dhruv' },
    { id: 'd2', emoji: '😂', english: "You're so dramatic", gu: { roman: 'Tu bahu natak kare chhe' }, bn: { roman: 'Tumi khub drama koro' }, note: '', date: addDays(-3), addedBy: 'sohini' },
    { id: 'd3', emoji: '🌧️', english: "It's raining so hard", gu: { roman: 'Bahu varsad pade chhe' }, bn: { roman: 'Khub brishti hocche' }, note: 'Brishti also means "rain" in poems, so it sounds a little romantic.', date: addDays(-2), addedBy: 'dhruv' },
    { id: 'd4', emoji: '🍛', english: 'What should we eat tonight?', gu: { roman: 'Aaje raat na shu jamishu?' }, bn: null, note: '', date: addDays(-1), addedBy: 'dhruv' },
  ].map((p, i) => ({ ...p, createdAt: at(-4 + i), starter: false, audio: {}, attempts: [] }));
  daily[1].attempts = [{ id: 't1', by: 'dhruv', lang: 'bn', path: 'x', mime: 'audio/mp4', at: at(-2, 21), reaction: 'shabash', reactedAt: at(-1, 8) }];
  daily[2].attempts = [{ id: 't2', by: 'sohini', lang: 'gu', path: 'x', mime: 'audio/mp4', at: at(-1, 20) }];
  list.push(...daily);
  for (const p of list) await partner.insertPhrase({ id: p.id, enc: sealJSON(key, p) });
  return { backend: me, server, oldSite: null };
}
