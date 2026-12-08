// In a browser we already have WebCrypto and WebM playback.
import { b64ToBytes, bytesToB64 } from '../core/crypto';

export async function deriveKey(pin, salt, iterations) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: b64ToBytes(salt), iterations, hash: 'SHA-256' }, base, 256));
}

const audio = typeof Audio !== 'undefined' ? new Audio() : null;
export async function playLegacy(b64, mime, ended) {
  audio.pause();
  audio.src = `data:${mime};base64,${b64}`;
  audio.onended = ended;
  await audio.play();
}
export async function stopLegacy() { audio?.pause(); }
export function WebKitHelper() { return null; }
export { bytesToB64 };
