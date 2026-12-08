// Encrypted copies of voice notes and photos, kept in the app's documents folder so they work offline.
// Decrypted copies are written to the cache folder only while needed for playback or display.
import { Directory, File, Paths } from 'expo-file-system';

const safe = (path) => path.replace(/[^a-zA-Z0-9._-]/g, '_');
const dir = (name) => {
  const d = new Directory(name === 'vault' ? Paths.document : Paths.cache, name);
  if (!d.exists) d.create({ intermediates: true });
  return d;
};

export const blobs = {
  async get(path) {
    const f = new File(dir('vault'), safe(path));
    return f.exists ? f.bytes() : null;
  },
  async put(path, bytes) {
    const f = new File(dir('vault'), safe(path));
    f.create({ overwrite: true });
    await f.write(bytes);
  },
};

const MIME_EXT = { 'audio/mp4': 'm4a', 'audio/m4a': 'm4a', 'audio/aac': 'aac', 'audio/mpeg': 'mp3', 'audio/webm': 'webm', 'audio/wav': 'wav', 'image/jpeg': 'jpg', 'image/png': 'png' };

// A playable/displayable file for decrypted bytes. Same path, same file, so repeat plays are instant.
export async function plainUri(path, bytes, mime) {
  const f = new File(dir('plain'), `${safe(path)}.${MIME_EXT[mime] || 'bin'}`);
  if (!f.exists) {
    f.create({ overwrite: true });
    await f.write(bytes);
  }
  return f.uri;
}

export async function readUri(uri) {
  return new File(uri).bytes();
}

export function wipeFiles() {
  for (const d of [new Directory(Paths.document, 'vault'), new Directory(Paths.cache, 'plain')]) {
    try { if (d.exists) d.delete(); } catch {}
  }
}
