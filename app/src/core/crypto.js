// AES-256-GCM with a PBKDF2-SHA256 key, byte-for-byte compatible with the old website,
// so the same PIN, salt and encrypted files keep working.
// Encrypted blob layout: [12-byte IV][ciphertext + 16-byte GCM tag]
// Pure JS (noble) so it runs the same on the phone, on the web and in Node tests.

import { gcm } from '@noble/ciphers/aes.js';
import { pbkdf2Async } from '@noble/hashes/pbkdf2.js';
import { hmac } from '@noble/hashes/hmac.js';
import { sha256 } from '@noble/hashes/sha2.js';

export const CHECK_TEXT = 'kem cho? kemon acho?';
const PROOF_LABEL = 'kemcho-member';

const te = new TextEncoder();
const td = new TextDecoder();

let random = (n) => globalThis.crypto.getRandomValues(new Uint8Array(n));
// The phone app plugs in expo-crypto here; browsers and Node have crypto.getRandomValues.
export function setRandomSource(fn) { random = fn; }
export const randomBytes = (n) => random(n);

// ---------- base64 (no atob/btoa: not every JS engine has them) ----------

const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const REV = new Int16Array(128).fill(-1);
for (let i = 0; i < 64; i++) REV[ABC.charCodeAt(i)] = i;

export function bytesToB64(bytes) {
  let out = '';
  let i = 0;
  for (; i + 2 < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | (bytes[i + 1] << 8) | bytes[i + 2];
    out += ABC[n >> 18] + ABC[(n >> 12) & 63] + ABC[(n >> 6) & 63] + ABC[n & 63];
  }
  const rest = bytes.length - i;
  if (rest === 1) {
    const n = bytes[i] << 16;
    out += ABC[n >> 18] + ABC[(n >> 12) & 63] + '==';
  } else if (rest === 2) {
    const n = (bytes[i] << 16) | (bytes[i + 1] << 8);
    out += ABC[n >> 18] + ABC[(n >> 12) & 63] + ABC[(n >> 6) & 63] + '=';
  }
  return out;
}

export function b64ToBytes(b64) {
  const s = b64.replace(/[\s=]+/g, '');
  const out = new Uint8Array(Math.floor((s.length * 3) / 4));
  let buf = 0, bits = 0, j = 0;
  for (let i = 0; i < s.length; i++) {
    const v = REV[s.charCodeAt(i)];
    if (v < 0 || v === undefined) throw new Error('Bad base64');
    buf = (buf << 6) | v;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out[j++] = (buf >> bits) & 0xff;
    }
  }
  return out.subarray(0, j);
}

// ---------- keys ----------

// Raw 32-byte AES key. Slow on purpose (600k rounds). Async so the screen keeps animating.
export function deriveKey(pin, saltB64, iterations) {
  return pbkdf2Async(sha256, te.encode(pin), b64ToBytes(saltB64), { c: iterations, dkLen: 32, asyncTick: 30 });
}

export function newSalt() { return bytesToB64(randomBytes(16)); }

// Sent to the server when taking a seat. Derived from the key, so it proves the PIN without revealing it.
export function memberProof(key) {
  return bytesToB64(hmac(sha256, key, te.encode(PROOF_LABEL)));
}

// ---------- encrypt / decrypt ----------

export function encryptBytes(key, bytes) {
  const iv = randomBytes(12);
  const ct = gcm(key, iv).encrypt(bytes);
  const out = new Uint8Array(12 + ct.length);
  out.set(iv);
  out.set(ct, 12);
  return out;
}

export function decryptBytes(key, bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  return gcm(key, b.subarray(0, 12)).decrypt(b.subarray(12));
}

export const encryptJSON = (key, obj) => encryptBytes(key, te.encode(JSON.stringify(obj)));
export const decryptJSON = (key, bytes) => JSON.parse(td.decode(decryptBytes(key, bytes)));
export const sealJSON = (key, obj) => bytesToB64(encryptJSON(key, obj));
export const openJSON = (key, b64) => decryptJSON(key, b64ToBytes(b64));

export const makeCheck = (key) => bytesToB64(encryptBytes(key, te.encode(CHECK_TEXT)));

export function verifyCheck(key, checkB64) {
  try {
    return td.decode(decryptBytes(key, b64ToBytes(checkB64))) === CHECK_TEXT;
  } catch {
    return false;
  }
}
