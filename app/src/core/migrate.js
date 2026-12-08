// One-time move from the old website (encrypted files on GitHub Pages) to the new server.
// Uses the same salt, so the PIN gives the same key: files are copied byte-for-byte, never decrypted.
// Safe to run again: phrases and files that are already there are skipped.

import { decryptJSON, sealJSON } from './crypto.js';
import { blobPaths, GALLERY, US_PHOTO, PEOPLE } from './model.js';

export const OLD_SITE = 'https://dhvyas.github.io/LangLearn/';

export const PHOTOS = [US_PHOTO, ...GALLERY, ...Object.values(PEOPLE).map((p) => p.photo)];

export async function fetchBytes(base, path, fetchFn = fetch) {
  const r = await fetchFn(`${base}${path}?t=${Date.now()}`, { cache: 'no-store' });
  if (!r.ok) throw new Error(`Couldn't load ${path} from the old site (${r.status})`);
  return new Uint8Array(await r.arrayBuffer());
}

export async function readOldMeta(base = OLD_SITE, fetchFn = fetch) {
  const r = await fetchFn(`${base}data/meta.json?t=${Date.now()}`, { cache: 'no-store' });
  if (!r.ok) throw new Error(`Couldn't reach the old site (${r.status})`);
  return r.json(); // { v, salt, iterations, check }
}

const folderOf = (path) => path.slice(0, path.lastIndexOf('/'));
const nameOf = (path) => path.slice(path.lastIndexOf('/') + 1);

export async function migrateFromSite({ backend, key, base = OLD_SITE, fetchFn = fetch, onProgress = () => {} }) {
  onProgress({ step: 'Reading the old phrasebook', done: 0, total: 1 });
  const phrases = decryptJSON(key, await fetchBytes(base, 'data/phrases.enc', fetchFn)).phrases;

  const existing = new Set((await backend.listPhrases(null)).map((r) => r.id));
  let added = 0;
  for (const p of phrases) {
    if (existing.has(p.id)) continue;
    if (await backend.insertPhrase({ id: p.id, enc: sealJSON(key, p) })) added++;
  }

  const paths = [...new Set([...PHOTOS, ...phrases.flatMap(blobPaths)])];
  const have = new Map();
  const listed = async (folder) => {
    if (!have.has(folder)) have.set(folder, new Set(await backend.listBlobs(folder)));
    return have.get(folder);
  };
  let copied = 0, skipped = 0;
  const missing = [];
  for (let i = 0; i < paths.length; i++) {
    const path = paths[i];
    onProgress({ step: 'Copying voices and photos', done: i, total: paths.length });
    if ((await listed(folderOf(path))).has(nameOf(path))) { skipped++; continue; }
    try {
      await backend.uploadBlob(path, await fetchBytes(base, path, fetchFn));
      copied++;
    } catch (e) {
      missing.push(path);
    }
  }
  onProgress({ step: 'Done', done: paths.length, total: paths.length });
  return { phrases: phrases.length, added, files: paths.length, copied, skipped, missing };
}

