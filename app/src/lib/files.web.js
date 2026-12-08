// Web preview: files live in memory for the session.
const mem = new Map();
const urls = new Map();

export const blobs = {
  async get(path) { return mem.get(path) || null; },
  async put(path, bytes) { mem.set(path, bytes); },
};

export async function plainUri(path, bytes, mime) {
  if (!urls.has(path)) urls.set(path, URL.createObjectURL(new Blob([bytes], { type: mime })));
  return urls.get(path);
}

export async function readUri(uri) {
  return new Uint8Array(await (await fetch(uri)).arrayBuffer());
}

export function wipeFiles() { mem.clear(); }
