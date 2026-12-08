// Bridge to the Kem Cho iPhone app (app/App.js on the ios-app branch), which loads this site
// in a WebView. In a normal browser every function here is a harmless no-op.

const RN = window.ReactNativeWebView;

export const inApp = !!RN;

export const info = () => window.__kcNative || {};

export function post(msg) {
  try { RN?.postMessage(JSON.stringify(msg)); } catch {}
}

// The app reads the vault key from the Keychain behind Face ID and hands it over once.
export function takeSavedKey() {
  const k = info().savedKey || null;
  if (window.__kcNative) delete window.__kcNative.savedKey;
  return k;
}

// Small values mirrored into the Keychain, so a WebView storage purge doesn't log you out.
export const secureGet = (name) => info().secure?.[name] ?? null;
export function secureSet(name, value) {
  if (!inApp) return;
  const n = (window.__kcNative = window.__kcNative || {});
  n.secure = { ...n.secure, [name]: value };
  post({ type: 'secure-set', name, value });
}
