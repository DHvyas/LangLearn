// A tiny invisible WebKit page that does two things React Native can't do well on its own:
//  - PBKDF2 with the phone's native crypto (well under a second, vs ~20s in plain JS)
//  - playing the WebM voice notes recorded on the old website (iOS's native player can't)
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
