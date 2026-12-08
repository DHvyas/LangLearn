// Small values on the phone. Phrase data in here is always encrypted (see core/store.js);
// practice progress and preferences are not secret and stay readable.
import AsyncStorage from '@react-native-async-storage/async-storage';

const P = 'kc.';

export const kv = {
  get: (k) => AsyncStorage.getItem(P + k),
  set: (k, v) => AsyncStorage.setItem(P + k, v),
  del: (k) => AsyncStorage.removeItem(P + k),
};

export async function getJSON(k, fallback) {
  try {
    const v = await kv.get(k);
    return v == null ? fallback : JSON.parse(v);
  } catch {
    return fallback;
  }
}

export const setJSON = (k, v) => kv.set(k, JSON.stringify(v)).catch(() => {});

export async function clearAll() {
  const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(P));
  await AsyncStorage.multiRemove(keys);
}
