// Playback for voice notes and the phone's built-in voice. One sound at a time.
// Plays even with the ringer switch on silent, because you opened the app to hear it.
import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import { createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import * as Speech from 'expo-speech';
import { plainUri } from './files';
import { playLegacy, stopLegacy } from './webkit';
import { bytesToB64 } from '../core/crypto';
import { LANGS } from '../core/model';

// ---------- what's playing, for animated buttons ----------

let nowPlaying = null;
const subs = new Set();
const setPlaying = (id) => { nowPlaying = id; subs.forEach((f) => f()); };
const subscribe = (f) => { subs.add(f); return () => subs.delete(f); };
export const usePlaying = (id) => useSyncExternalStore(subscribe, () => nowPlaying === id);

// ---------- session ----------

let modeSet = false;
async function playbackMode() {
  if (modeSet) return;
  modeSet = true;
  await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false, interruptionMode: 'duckOthers' }).catch(() => { modeSet = false; });
}
export const resetAudioMode = () => { modeSet = false; };

let player = null;
let sub = null;

export function stopAll() {
  sub?.remove?.();
  sub = null;
  if (player) {
    try { player.pause(); player.remove(); } catch {}
    player = null;
  }
  stopLegacy();
  Speech.stop();
  setPlaying(null);
}

// bytes: decrypted audio. id: anything that identifies the button that asked.
export async function playBytes(id, path, bytes, mime) {
  stopAll();
  await playbackMode();
  setPlaying(id);
  const done = () => { if (nowPlaying === id) setPlaying(null); };
  try {
    if (mime === 'audio/webm' && Platform.OS === 'ios') {
      await playLegacy(bytesToB64(bytes), mime, done);
      return;
    }
    const uri = await plainUri(path, bytes, mime);
    player = createAudioPlayer({ uri });
    sub = player.addListener('playbackStatusUpdate', (s) => { if (s.didJustFinish) done(); });
    player.play();
  } catch (e) {
    done();
    throw e;
  }
}

// ---------- the phone's own voice ----------

// Gujarati and Bengali share their layout with Devanagari, so a Hindi voice can read either script.
export function toDevanagari(s) {
  return [...s].map((ch) => {
    const c = ch.codePointAt(0);
    if ((c >= 0x0980 && c <= 0x09ff) || (c >= 0x0a80 && c <= 0x0aff)) return String.fromCodePoint(0x0900 + (c & 0x7f));
    return ch;
  }).join('');
}

let voices = null;
export async function voiceFor(lang) {
  if (!voices) voices = await Speech.getAvailableVoicesAsync().catch(() => []);
  const find = (pre) => voices.find((v) => v.language?.toLowerCase().replace('_', '-').startsWith(pre));
  return { native: find(lang + '-') || find(lang), hindi: find('hi-'), en: find('en-in') || find('en-') };
}

export async function speak(id, p, lang) {
  stopAll();
  await playbackMode();
  const e = p[lang];
  const v = await voiceFor(lang);
  let text = e.script || e.roman;
  let voice = v.native;
  if (!voice && e.script && v.hindi) { voice = v.hindi; text = toDevanagari(e.script); }
  if (!voice) { voice = v.en; text = e.roman; }
  setPlaying(id);
  const done = () => { if (nowPlaying === id) setPlaying(null); };
  Speech.speak(text, {
    language: voice?.language || LANGS[lang].tts,
    voice: voice?.identifier,
    rate: Platform.OS === 'ios' ? 0.42 : 0.82,
    onDone: done,
    onStopped: done,
    onError: done,
  });
}

export async function describeVoices() {
  const out = {};
  for (const lang of ['gu', 'bn']) {
    const v = await voiceFor(lang);
    out[lang] = v.native ? `Native voice (${v.native.name})` : v.hindi ? 'A Hindi voice reads the script (approximate)' : 'An English voice reads the romanized text';
  }
  return out;
}
