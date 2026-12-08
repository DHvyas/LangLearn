import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as AppleAuthentication from 'expo-apple-authentication';
import { useTheme, F, personColor } from '../lib/theme';
import { useSession } from '../lib/session';
import { PEOPLE, LANGS } from '../core/model';
import { T, Press, Button, Avatar } from './ui';
import Icon from './Icon';
import * as haptics from '../lib/haptics';

export default function Onboarding() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const s = useSession();
  return (
    <View style={{ flex: 1, backgroundColor: t.bg, paddingTop: insets.top + 24, paddingBottom: insets.bottom + 16, paddingHorizontal: 24 }}>
      <Brand />
      <View style={{ flex: 1, justifyContent: 'center' }}>
        {s.phase === 'signin' && <SignIn />}
        {s.phase === 'setup' && <PickAndPin mode="setup" />}
        {s.phase === 'claim' && <PickAndPin mode="claim" />}
        {s.phase === 'pin' && <PinOnly />}
        {s.phase === 'locked' && <Locked />}
        {s.phase === 'offline' && <Offline />}
      </View>
    </View>
  );
}

function Brand() {
  const t = useTheme();
  return (
    <View style={{ alignItems: 'center' }}>
      <View style={{ flexDirection: 'row' }}>
        <Avatar person="dhruv" size={44} />
        <View style={{ marginLeft: -12 }}><Avatar person="sohini" size={44} /></View>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', marginTop: 14 }}>
        <T v="display" color={t.guStrong}>Kem cho</T>
        <T v="title" color={t.muted}> × </T>
        <T v="display" color={t.bnStrong}>Kemon acho</T>
      </View>
      <T v="small" style={{ marginTop: 4 }}>Just for Dhruv & Sohini</T>
    </View>
  );
}

function ErrorLine() {
  const t = useTheme();
  const { error } = useSession();
  if (!error) return null;
  return <T v="strong" color={t.bad} style={{ textAlign: 'center', marginTop: 14 }}>{error}</T>;
}

function SignIn() {
  const t = useTheme();
  const { signIn } = useSession();
  return (
    <View style={{ alignItems: 'center' }}>
      <T v="title" style={{ textAlign: 'center' }}>Welcome to the app version</T>
      <T v="body" color={t.muted} style={{ textAlign: 'center', marginTop: 8, marginBottom: 28 }}>
        Sign in with Apple once on this phone. Apple only confirms it's you; it shares no name or email with Kem Cho.
      </T>
      {Platform.OS === 'ios' ? (
        <AppleAuthentication.AppleAuthenticationButton
          buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
          buttonStyle={t.dark ? AppleAuthentication.AppleAuthenticationButtonStyle.WHITE : AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
          cornerRadius={25}
          style={{ width: '100%', height: 52 }}
          onPress={signIn}
        />
      ) : <Button title="Continue with Apple" onPress={signIn} wide />}
      <ErrorLine />
    </View>
  );
}

// First time (setup) or joining (claim): who are you, then the PIN.
function PickAndPin({ mode }) {
  const t = useTheme();
  const { vault, setup, unlockWithPin } = useSession();
  const taken = vault?.taken || [];
  const free = ['dhruv', 'sohini'].filter((p) => !taken.includes(p));
  const [who, setWho] = useState(free.length === 1 ? free[0] : null);
  const [step, setStep] = useState(null);

  if (!who) {
    return (
      <View>
        <T v="title" style={{ textAlign: 'center' }}>{mode === 'setup' ? "Let's move you two in" : 'Join your phrasebook'}</T>
        <T v="body" color={t.muted} style={{ textAlign: 'center', marginTop: 8 }}>Who's holding this phone?</T>
        <View style={{ flexDirection: 'row', gap: 12, marginTop: 24 }}>
          {free.map((id) => {
            const c = personColor(t, id);
            return (
              <Press key={id} onPress={() => setWho(id)} style={[styles.who, { backgroundColor: c.soft, borderColor: c.main }]} haptic="bump">
                <Avatar person={id} size={72} />
                <T v="title" color={c.strong} style={{ marginTop: 10 }}>{PEOPLE[id].name}</T>
                <T v="small">learning {LANGS[PEOPLE[id].learns].name}</T>
              </Press>
            );
          })}
        </View>
      </View>
    );
  }

  return (
    <PinPad
      title={`Hi ${PEOPLE[who].name}! Your PIN, please`}
      sub={mode === 'setup' ? 'The same PIN as the website. Everything comes over with it.' : 'The same PIN you two use on the website.'}
      busy={step}
      onBack={free.length > 1 ? () => setWho(null) : null}
      onDone={async (pin) => {
        if (mode === 'setup') {
          await setup({ person: who, pin, onStep: setStep });
        } else {
          setStep('Opening your phrasebook');
          await unlockWithPin({ person: who, pin });
        }
        setStep(null);
      }}
    />
  );
}

function PinOnly() {
  const { me, unlockWithPin } = useSession();
  const [busy, setBusy] = useState(null);
  return (
    <PinPad
      title={me ? `Welcome back, ${PEOPLE[me].name}` : 'Welcome back'}
      sub="Type your PIN once on this phone. After that, Face ID opens it."
      busy={busy}
      onDone={async (pin) => {
        setBusy('Opening your phrasebook');
        await unlockWithPin({ person: me, pin });
        setBusy(null);
      }}
    />
  );
}

function Locked() {
  const t = useTheme();
  const { me, unlockWithFaceID, lock } = useSession();
  const tried = useRef(false);
  useEffect(() => {
    if (!tried.current) { tried.current = true; unlockWithFaceID(); }
  }, [unlockWithFaceID]);
  return (
    <View style={{ alignItems: 'center' }}>
      <T v="title" style={{ textAlign: 'center' }}>{me ? `Kem cho, ${PEOPLE[me].name}?` : 'Kem cho?'}</T>
      <Press onPress={unlockWithFaceID} style={[styles.faceBtn, { backgroundColor: t.plumSoft }]} haptic="bump">
        <Icon name="face" size={44} color={t.plum} />
      </Press>
      <Button title="Unlock" onPress={unlockWithFaceID} />
      <Press onPress={lock} haptic={null} style={{ marginTop: 18 }}>
        <T v="small" color={t.plum}>Use PIN instead</T>
      </Press>
    </View>
  );
}

function Offline() {
  const t = useTheme();
  const { retry } = useSession();
  return (
    <View style={{ alignItems: 'center' }}>
      <Icon name="cloud" size={48} color={t.muted} />
      <T v="title" style={{ textAlign: 'center', marginTop: 12 }}>Can't reach the internet</T>
      <T v="body" color={t.muted} style={{ textAlign: 'center', marginTop: 8, marginBottom: 20 }}>The first time on a phone needs a connection. After that, Kem Cho works offline too.</T>
      <Button title="Try again" onPress={retry} />
      <ErrorLine />
    </View>
  );
}

// ---------- PIN pad ----------

function PinPad({ title, sub, onDone, busy, onBack }) {
  const t = useTheme();
  const { error, setError, demoPin } = useSession();
  const LEN = demoPin ? demoPin.length : 6;
  const [pin, setPin] = useState('');
  const shake = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!error) return;
    setPin('');
    Animated.sequence([10, -10, 8, -8, 0].map((x) => Animated.timing(shake, { toValue: x, duration: 55, useNativeDriver: true }))).start();
  }, [error, shake]);

  const press = (k) => {
    if (busy) return;
    haptics.tap();
    if (error) setError(null);
    if (k === 'del') return setPin((p) => p.slice(0, -1));
    const next = (pin + k).slice(0, LEN);
    setPin(next);
    if (next.length === LEN) setTimeout(() => onDone(next), 120);
  };

  return (
    <View style={{ alignItems: 'center' }}>
      {onBack ? (
        <Press onPress={onBack} haptic={null} style={{ alignSelf: 'flex-start', marginBottom: 8 }}>
          <T v="small" color={t.plum}>‹ Not me</T>
        </Press>
      ) : null}
      <T v="title" style={{ textAlign: 'center' }}>{title}</T>
      <T v="body" color={t.muted} style={{ textAlign: 'center', marginTop: 6 }}>{sub}</T>
      {demoPin ? <T v="small" style={{ marginTop: 6 }}>Preview PIN: {demoPin}</T> : null}
      <Animated.View style={[styles.dots, { transform: [{ translateX: shake }] }]}>
        {Array.from({ length: LEN }, (_, i) => (
          <View key={i} style={[styles.dot, { borderColor: t.plum, backgroundColor: i < pin.length ? t.plum : 'transparent' }]} />
        ))}
      </Animated.View>
      {busy ? (
        <View style={{ height: 300, alignItems: 'center', justifyContent: 'center', gap: 12 }}>
          <ActivityIndicator color={t.plum} size="large" />
          <T v="strong">{busy}…</T>
          <T v="small" style={{ textAlign: 'center' }}>Only the first time on this phone</T>
        </View>
      ) : (
        <View style={styles.keys}>
          {['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'].map((k, i) => (
            k === '' ? <View key={i} style={styles.key} /> : (
              <Press key={i} onPress={() => press(k)} haptic={null} scale={0.9} style={[styles.key, k !== 'del' && { backgroundColor: t.card, borderColor: t.line, borderWidth: StyleSheet.hairlineWidth }]} accessibilityLabel={k === 'del' ? 'Delete' : k}>
                {k === 'del' ? <Icon name="back" size={26} color={t.ink} /> : <T style={{ fontFamily: F.display, fontSize: 28, color: t.ink }}>{k}</T>}
              </Press>
            )
          ))}
        </View>
      )}
      <ErrorLine />
    </View>
  );
}

const styles = StyleSheet.create({
  who: { flex: 1, alignItems: 'center', padding: 18, borderRadius: 24, borderWidth: 1.5 },
  faceBtn: { width: 96, height: 96, borderRadius: 48, alignItems: 'center', justifyContent: 'center', marginVertical: 24 },
  dots: { flexDirection: 'row', gap: 14, marginTop: 24, marginBottom: 20 },
  dot: { width: 14, height: 14, borderRadius: 7, borderWidth: 2 },
  keys: { flexDirection: 'row', flexWrap: 'wrap', width: 282, justifyContent: 'center', gap: 14 },
  key: { width: 78, height: 66, borderRadius: 33, alignItems: 'center', justifyContent: 'center' },
});
