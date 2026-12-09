import { useEffect, useRef, useState } from 'react';
import { Animated, Linking, Platform, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  useAudioRecorder, useAudioRecorderState, RecordingPresets, requestRecordingPermissionsAsync,
  setAudioModeAsync, createAudioPlayer,
} from 'expo-audio';
import { useTheme, langColor } from '../lib/theme';
import { useSession } from '../lib/session';
import { stopAll, resetAudioMode } from '../lib/audio';
import { PEOPLE, LANGS } from '../core/model';
import { T, Button, Press, PlayButton } from '../components/ui';
import Icon from '../components/Icon';
import { toast } from '../lib/toast';
import * as haptics from '../lib/haptics';

const MAX_SECONDS = 20;
const BARS = 36;

export default function Recorder() {
  const t = useTheme();
  const router = useRouter();
  const { id, lang, kind } = useLocalSearchParams();
  const { byId, partner, saveRecording } = useSession();
  const p = byId(id);
  const c = langColor(t, lang);
  const recorder = useAudioRecorder({ ...RecordingPresets.HIGH_QUALITY, isMeteringEnabled: true });
  const rs = useAudioRecorderState(recorder, 80);
  const [state, setState] = useState('idle'); // idle | recording | done | sending
  const [levels, setLevels] = useState([]);
  const [uri, setUri] = useState(null);
  const preview = useRef(null);
  const [previewing, setPreviewing] = useState(false);
  const glow = useRef(new Animated.Value(0)).current;

  // Live waveform from the mic level.
  useEffect(() => {
    if (state !== 'recording' || rs.metering == null) return;
    const level = Math.max(0.06, Math.min(1, (rs.metering + 55) / 50));
    setLevels((l) => [...l.slice(-(BARS - 1)), level]);
    Animated.timing(glow, { toValue: level, duration: 80, useNativeDriver: true }).start();
  }, [rs.durationMillis]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (state === 'recording' && rs.durationMillis >= MAX_SECONDS * 1000) stop();
  }, [rs.durationMillis]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => {
    preview.current?.remove();
    if (recorder.isRecording) recorder.stop().catch(() => {});
    setAudioModeAsync({ allowsRecording: false }).catch(() => {});
    resetAudioMode();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (!p) return null;

  async function start() {
    stopAll();
    const perm = await requestRecordingPermissionsAsync();
    if (!perm.granted) {
      toast('Mishti Vaat needs the microphone to record. Opening Settings…', { ms: 3500 });
      if (Platform.OS === 'ios') setTimeout(() => Linking.openSettings(), 1200);
      return;
    }
    preview.current?.remove();
    preview.current = null;
    await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
    resetAudioMode();
    await recorder.prepareToRecordAsync();
    recorder.record();
    setLevels([]);
    setUri(null);
    setState('recording');
    haptics.thud();
  }

  async function stop() {
    await recorder.stop();
    await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
    setUri(recorder.uri);
    setState('done');
    haptics.bump();
    Animated.timing(glow, { toValue: 0, duration: 200, useNativeDriver: true }).start();
  }

  function listenBack() {
    if (!uri) return;
    if (!preview.current) {
      preview.current = createAudioPlayer({ uri });
      preview.current.addListener('playbackStatusUpdate', (s) => { if (s.didJustFinish) { setPreviewing(false); preview.current.seekTo(0); } });
    }
    if (previewing) { preview.current.pause(); setPreviewing(false); return; }
    preview.current.play();
    setPreviewing(true);
  }

  async function send() {
    setState('sending');
    try {
      preview.current?.pause();
      await saveRecording({ id, lang, kind, uri, mime: Platform.OS === 'web' ? 'audio/webm' : 'audio/mp4' });
      toast(kind === 'teach' ? `Saved! ${PEOPLE[partner].name} can hear you now 🎧` : `Sent! ${PEOPLE[partner].name} will let you know 💌`, { ms: 3200 });
      router.back();
    } catch (e) {
      setState('done');
      toast(`Couldn't save: ${e.message}`, { ms: 4000 });
    }
  }

  const secs = Math.floor((rs.durationMillis || 0) / 1000);
  const recording = state === 'recording';

  return (
    <View style={styles.wrap}>
      <T v="tiny" color={c.strong} style={{ textAlign: 'center' }}>
        {kind === 'teach' ? `Teach ${PEOPLE[partner].name}` : `Your turn: try it in ${LANGS[lang].name}`}
      </T>
      <T v="display" color={c.strong} style={{ textAlign: 'center', marginTop: 8 }}>{p[lang]?.roman}</T>
      <T v="body" color={t.muted} style={{ textAlign: 'center', marginTop: 4 }}>"{p.english}"</T>
      {kind === 'attempt' ? <View style={{ alignSelf: 'center', marginTop: 12 }}><PlayButton p={p} lang={lang} /></View> : null}

      <View style={styles.wave}>
        {[...Array(Math.max(0, BARS - levels.length)).fill(0), ...levels].map((v, i) => (
          <View key={i} style={[styles.bar, { height: 6 + v * 54, backgroundColor: v > 0.05 ? c.main : t.line }]} />
        ))}
      </View>

      <View style={styles.micWrap}>
        <Animated.View style={[styles.glow, { backgroundColor: c.main, opacity: glow.interpolate({ inputRange: [0, 1], outputRange: [0.15, 0.45] }), transform: [{ scale: glow.interpolate({ inputRange: [0, 1], outputRange: [1, 1.5] }) }] }]} />
        <Press onPress={recording ? stop : start} haptic={null} scale={0.92} style={[styles.mic, { backgroundColor: c.main }]} accessibilityLabel={recording ? 'Stop' : 'Record'} disabled={state === 'sending'}>
          <Icon name={recording ? 'stop' : 'mic'} size={34} color={t.onAccent} stroke={2.2} />
        </Press>
      </View>
      <T v="small" style={{ textAlign: 'center', marginTop: 12 }}>
        {recording ? `${secs}s · tap to stop` : state === 'done' || state === 'sending' ? 'Listen back, then send' : 'Tap the mic and say it out loud'}
      </T>

      {state === 'done' || state === 'sending' ? (
        <View style={styles.actions}>
          <Button kind="ghost" small icon={previewing ? 'pause' : 'play'} title="Listen" onPress={listenBack} haptic="bump" />
          <Button kind="ghost" small title="Redo" onPress={start} />
          <Button small lang={lang} title={state === 'sending' ? 'Saving…' : kind === 'teach' ? `Save for ${PEOPLE[partner].name}` : `Send to ${PEOPLE[partner].name}`} onPress={send} disabled={state === 'sending'} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, padding: 24, paddingTop: 34 },
  wave: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 3, height: 70, marginTop: 22 },
  bar: { width: 4, borderRadius: 2 },
  micWrap: { alignItems: 'center', justifyContent: 'center', marginTop: 14, height: 110 },
  glow: { position: 'absolute', width: 96, height: 96, borderRadius: 48 },
  mic: { width: 84, height: 84, borderRadius: 42, alignItems: 'center', justifyContent: 'center' },
  actions: { flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap', gap: 8, marginTop: 20 },
});

