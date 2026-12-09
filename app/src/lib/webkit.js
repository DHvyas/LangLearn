// A tiny invisible WebKit page that does two things React Native can't do well on its own:
//  - PBKDF2 with the phone's native crypto (well under a second, vs ~20s in plain JS)
//  - playing the WebM voice notes recorded on the old website (iOS's native player can't),
//    and converting them once to WAV so they play instantly through the native player
// If it ever fails, callers fall back to the pure-JS path.
import { useRef } from 'react';
import { WebView } from 'react-native-webview';
import { deriveKey as slowDeriveKey, b64ToBytes } from '../core/crypto';

const HTML = `<!doctype html><meta charset="utf-8"><body><script>
const post = (m) => window.ReactNativeWebView.postMessage(JSON.stringify(m));
const b2u = (b) => Uint8Array.from(atob(b), (c) => c.charCodeAt(0));
const u2b = (u) => { let s = ''; for (let i = 0; i < u.length; i++) s += String.fromCharCode(u[i]); return btoa(s); };
const audio = new Audio();
audio.onended = () => post({ event: 'ended' });

// 16-bit mono WAV from float samples.
function wav(samples, rate) {
  const out = new DataView(new ArrayBuffer(44 + samples.length * 2));
  const str = (o, t) => { for (let i = 0; i < t.length; i++) out.setUint8(o + i, t.charCodeAt(i)); };
  str(0, 'RIFF'); out.setUint32(4, 36 + samples.length * 2, true); str(8, 'WAVE');
  str(12, 'fmt '); out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, 1, true);
  out.setUint32(24, rate, true); out.setUint32(28, rate * 2, true); out.setUint16(32, 2, true); out.setUint16(34, 16, true);
  str(36, 'data'); out.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) {
    const v = Math.max(-1, Math.min(1, samples[i]));
    out.setInt16(44 + i * 2, v < 0 ? v * 0x8000 : v * 0x7fff, true);
  }
  return new Uint8Array(out.buffer);
}

// Decode the whole file at once, then mix down to mono at 24 kHz (plenty for a voice).
async function decodeToWav(bytes) {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  const ctx = new Ctx();
  try {
    const buf = await new Promise((res, rej) => {
      const r = ctx.decodeAudioData(bytes.buffer.slice(0), res, rej);
      if (r && r.then) r.then(res, rej);
    });
    const rate = 24000;
    const Off = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    const off = new Off(1, Math.max(1, Math.ceil(buf.duration * rate)), rate);
    const src = off.createBufferSource();
    src.buffer = buf;
    src.connect(off.destination);
    src.start(0);
    const out = await new Promise((res, rej) => {
      off.oncomplete = (e) => res(e.renderedBuffer);
      const r = off.startRendering();
      if (r && r.then) r.then(res, rej);
    });
    return { bytes: wav(out.getChannelData(0), rate), mime: 'audio/wav', seconds: buf.duration };
  } finally {
    if (ctx.close) ctx.close();
  }
}

// Fallback: play the note silently into a recorder, in real time, and keep the AAC it makes.
async function recordToAac(b64, mime) {
  if (!window.MediaRecorder || !MediaRecorder.isTypeSupported('audio/mp4')) throw new Error('no AAC recorder');
  const el = new Audio('data:' + mime + ';base64,' + b64);
  const Ctx = window.AudioContext || window.webkitAudioContext;
  const ctx = new Ctx();
  const dest = ctx.createMediaStreamDestination();
  ctx.createMediaElementSource(el).connect(dest);
  const rec = new MediaRecorder(dest.stream, { mimeType: 'audio/mp4' });
  const chunks = [];
  rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
  const stopped = new Promise((r) => { rec.onstop = r; });
  const ended = new Promise((r, j) => { el.onended = r; el.onerror = () => j(new Error('could not play')); });
  rec.start();
  await el.play();
  await ended;
  rec.stop();
  await stopped;
  if (ctx.close) ctx.close();
  const blob = new Blob(chunks, { type: 'audio/mp4' });
  if (!blob.size) throw new Error('nothing recorded');
  return { bytes: new Uint8Array(await blob.arrayBuffer()), mime: 'audio/mp4', seconds: el.duration };
}

async function convert(b64, mime) {
  let r;
  try { r = await decodeToWav(b2u(b64)); } catch (e) { r = await recordToAac(b64, mime); }
  if (!(r.seconds > 0.2) || r.bytes.length < 1000) throw new Error('converted note looks empty');
  return { b64: u2b(r.bytes), mime: r.mime, seconds: r.seconds };
}
window.kc = async (id, type, a) => {
  try {
    let value = null;
    if (type === 'pbkdf2') {
      const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(a.pin), 'PBKDF2', false, ['deriveBits']);
      value = u2b(new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: b2u(a.salt), iterations: a.iterations, hash: 'SHA-256' }, base, 256)));
    } else if (type === 'play') {
      audio.pause();
      audio.src = 'data:' + a.mime + ';base64,' + a.b64;
      await audio.play();
    } else if (type === 'convert') {
      value = await convert(a.b64, a.mime);
    } else if (type === 'stop') {
      audio.pause();
    }
    post({ id, ok: true, value });
  } catch (e) {
    post({ id, ok: false, error: String(e && e.message || e) });
  }
};
post({ event: 'ready' });
</script>`;

let view = null;
let ready = null;
let markReady = () => {};
const resetReady = () => { ready = new Promise((r) => { markReady = r; }); };
resetReady();
const pending = new Map();
let seq = 0;
let onEnded = null;

function call(type, args, timeoutMs = 10000) {
  return Promise.race([
    ready.then(() => new Promise((resolve, reject) => {
      const id = ++seq;
      pending.set(id, { resolve, reject });
      view?.injectJavaScript(`window.kc(${id}, ${JSON.stringify(type)}, ${JSON.stringify(args)}); true;`);
    })),
    new Promise((_, reject) => setTimeout(() => reject(new Error('WebKit helper timed out')), timeoutMs)),
  ]);
}

export async function deriveKey(pin, salt, iterations) {
  try {
    return b64ToBytes(await call('pbkdf2', { pin, salt, iterations }, 8000));
  } catch {
    return slowDeriveKey(pin, salt, iterations);
  }
}

export function playLegacy(b64, mime, ended) {
  onEnded = ended;
  return call('play', { b64, mime });
}

// Old WebM bytes (base64) in, { b64, mime, seconds } of an iPhone-native copy out.
export function convertLegacy(b64, mime) {
  return call('convert', { b64, mime }, 90000);
}

export function stopLegacy() {
  onEnded = null;
  return call('stop', {}).catch(() => {});
}

const hidden = { position: 'absolute', top: 0, left: 0, width: 1, height: 1, opacity: 0, flex: 0 };

export function WebKitHelper() {
  const ref = useRef(null);
  return (
    <WebView
      ref={(r) => { ref.current = r; view = r; }}
      source={{ html: HTML, baseUrl: 'https://kemcho.local/' }}
      // The library wraps the WebView in a container that defaults to flex: 1, which would take half the screen.
      containerStyle={hidden}
      style={hidden}
      pointerEvents="none"
      originWhitelist={['*']}
      allowsInlineMediaPlayback
      mediaPlaybackRequiresUserAction={false}
      onContentProcessDidTerminate={() => { resetReady(); ref.current?.reload(); }}
      onMessage={(e) => {
        let m;
        try { m = JSON.parse(e.nativeEvent.data); } catch { return; }
        if (m.event === 'ready') return markReady();
        if (m.event === 'ended') { const cb = onEnded; onEnded = null; return cb?.(); }
        const p = pending.get(m.id);
        if (!p) return;
        pending.delete(m.id);
        if (m.ok) p.resolve(m.value); else p.reject(new Error(m.error));
      }}
    />
  );
}
