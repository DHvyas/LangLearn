// The vault key lives in the iPhone Keychain (this device only), so the slow PIN step happens once.
// Opening the app is gated by Face ID (with the phone passcode as backup) when that's switched on.
import * as SecureStore from 'expo-secure-store';
import * as LocalAuthentication from 'expo-local-authentication';
import { bytesToB64, b64ToBytes } from '../core/crypto';

const KEY = 'vaultKey.v2';
const OPTS = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };

export async function saveKey(key) {
  await SecureStore.setItemAsync(KEY, bytesToB64(key), OPTS);
}

export async function loadKey() {
  try {
    const v = await SecureStore.getItemAsync(KEY, OPTS);
    return v ? b64ToBytes(v) : null;
  } catch {
    return null;
  }
}

export async function forgetKey() {
  await SecureStore.deleteItemAsync(KEY, OPTS).catch(() => {});
}

export async function canUseFaceID() {
  try {
    return (await LocalAuthentication.hasHardwareAsync()) && (await LocalAuthentication.isEnrolledAsync());
  } catch {
    return false;
  }
}

export async function confirmItsYou() {
  try {
    const r = await LocalAuthentication.authenticateAsync({ promptMessage: 'Unlock Mishti Vaat', fallbackLabel: 'Use passcode' });
    return r.success;
  } catch {
    return false;
  }
}
