import { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View, Platform } from 'react-native';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme, F, R, langColor, personColor } from '../lib/theme';
import { useSession } from '../lib/session';
import { usePlaying } from '../lib/audio';
import { plainUri } from '../lib/files';
import { useToast, hideToast } from '../lib/toast';
import * as haptics from '../lib/haptics';
import { PEOPLE, LANGS } from '../core/model';
import Icon from './Icon';

// ---------- text ----------

export function T({ v = 'body', color, style, children, ...rest }) {
  const t = useTheme();
  const base = {
    hero: { fontFamily: F.displayBold, fontSize: 34, lineHeight: 40, letterSpacing: -0.6 },
    display: { fontFamily: F.displayBold, fontSize: 28, lineHeight: 34, letterSpacing: -0.4 },
    title: { fontFamily: F.display, fontSize: 22, lineHeight: 28, letterSpacing: -0.2 },
    roman: { fontFamily: F.displayBold, fontSize: 26, lineHeight: 32 },
    head: { fontFamily: F.bold, fontSize: 17, lineHeight: 22 },
    body: { fontFamily: F.body, fontSize: 15, lineHeight: 21 },
    strong: { fontFamily: F.semibold, fontSize: 15, lineHeight: 21 },
    small: { fontFamily: F.medium, fontSize: 13, lineHeight: 18 },
    tiny: { fontFamily: F.semibold, fontSize: 11, lineHeight: 14, letterSpacing: 0.6, textTransform: 'uppercase' },
  }[v];
  const muted = v === 'small' || v === 'tiny';
  // A bigger font with the variant's line height gets its tops clipped on iOS, so scale the line height with it.
  const flat = StyleSheet.flatten(style) || {};
  const fit = flat.fontSize && !flat.lineHeight && flat.fontSize * 1.25 > base.lineHeight
    ? { lineHeight: Math.round(flat.fontSize * 1.3) } : null;
  return <Text style={[base, { color: color || (muted ? t.muted : t.ink) }, style, fit]} {...rest}>{children}</Text>;
}

// ---------- pressables ----------

// Shrinks a touch when pressed, like native buttons.
// Sizing and placement belong on the touchable itself; the look goes on the inner, animated view.
const OUTER = ['flex', 'flexGrow', 'flexShrink', 'flexBasis', 'alignSelf', 'width', 'minWidth', 'maxWidth', 'position', 'top', 'left', 'right', 'bottom', 'zIndex',
  'margin', 'marginTop', 'marginBottom', 'marginLeft', 'marginRight', 'marginHorizontal', 'marginVertical'];

export function Press({ onPress, style, children, haptic = 'tap', disabled, scale = 0.97, ...rest }) {
  const s = useRef(new Animated.Value(1)).current;
  const to = (v) => Animated.spring(s, { toValue: v, useNativeDriver: Platform.OS !== 'web', speed: 40, bounciness: 6 }).start();
  const flat = StyleSheet.flatten(style) || {};
  const outer = {}, inner = {};
  for (const [k, v] of Object.entries(flat)) (OUTER.includes(k) ? outer : inner)[k] = v;
  if (outer.flex != null || outer.flexGrow != null) inner.flexGrow = 1;
  if (outer.width != null || outer.alignSelf === 'stretch') inner.alignSelf = 'stretch';
  const { transform: innerTransform = [], ...innerRest } = inner;
  return (
    <Pressable
      onPress={(e) => { if (haptic) haptics[haptic]?.(); onPress?.(e); }}
      onPressIn={() => to(scale)}
      onPressOut={() => to(1)}
      disabled={disabled}
      accessibilityRole="button"
      style={outer}
      {...rest}
    >
      <Animated.View style={[innerRest, { transform: [...innerTransform, { scale: s }] }, disabled && { opacity: 0.5 }]}>{children}</Animated.View>
    </Pressable>
  );
}

export function Button({ title, onPress, icon, kind = 'solid', lang, color, small, wide, disabled, style, haptic }) {
  const t = useTheme();
  const c = lang ? langColor(t, lang) : { main: color || t.plum, strong: color || t.plum, soft: t.plumSoft };
  const solid = kind === 'solid';
  const bg = solid ? c.main : kind === 'soft' ? c.soft : 'transparent';
  const fg = solid ? t.onAccent : kind === 'soft' ? c.strong : t.ink;
  return (
    <Press
      onPress={onPress}
      disabled={disabled}
      haptic={haptic}
      style={[
        styles.btn,
        small && styles.btnSmall,
        wide && { alignSelf: 'stretch' },
        { backgroundColor: bg, borderColor: kind === 'ghost' ? t.line : 'transparent' },
        style,
      ]}
    >
      {icon ? <Icon name={icon} size={small ? 16 : 19} color={fg} /> : null}
      <T v={small ? 'small' : 'strong'} color={fg} style={{ fontFamily: F.bold }}>{title}</T>
    </Press>
  );
}

export function IconButton({ name, onPress, color, size = 22, style, label }) {
  const t = useTheme();
  return (
    <Press onPress={onPress} style={[styles.iconBtn, { backgroundColor: t.card, borderColor: t.line }, style]} accessibilityLabel={label}>
      <Icon name={name} size={size} color={color || t.ink} />
    </Press>
  );
}

// ---------- surfaces ----------

export function Card({ style, children, tint }) {
  const t = useTheme();
  return <View style={[styles.card, { backgroundColor: tint || t.card, borderColor: t.line, shadowColor: t.shadow }, style]}>{children}</View>;
}

export function Chip({ children, color, bg, style }) {
  const t = useTheme();
  return (
    <View style={[styles.chip, { backgroundColor: bg || t.bg2 }, style]}>
      <T v="small" color={color || t.ink} style={{ fontFamily: F.semibold }}>{children}</T>
    </View>
  );
}

export function SectionTitle({ children, hint, style }) {
  const t = useTheme();
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'baseline', gap: 8, marginTop: 28, marginBottom: 10 }, style]}>
      <T v="tiny" color={t.muted}>{children}</T>
      {hint ? <T v="small" style={{ fontSize: 12 }}>{hint}</T> : null}
    </View>
  );
}

// ---------- encrypted images ----------

const uriCache = new Map();
export function useFileUri(path, mime = 'image/jpeg') {
  const { readFile } = useSession();
  const [uri, setUri] = useState(() => uriCache.get(path) || null);
  useEffect(() => {
    if (!path || uriCache.has(path)) return undefined;
    let live = true;
    readFile(path)
      .then((bytes) => plainUri(path, bytes, mime))
      .then((u) => { uriCache.set(path, u); if (live) setUri(u); })
      .catch(() => {});
    return () => { live = false; };
  }, [path, mime, readFile]);
  return uri;
}

export function Photo({ path, style, contentFit = 'cover' }) {
  const t = useTheme();
  const uri = useFileUri(path);
  return (
    <View style={[{ backgroundColor: t.bg2, overflow: 'hidden' }, style]}>
      {uri ? <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit={contentFit} transition={250} /> : null}
    </View>
  );
}

export function Avatar({ person, size = 36, ring = true }) {
  const t = useTheme();
  const c = personColor(t, person);
  const uri = useFileUri(PEOPLE[person]?.photo);
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: c.soft, borderWidth: ring ? 2 : 0, borderColor: c.main, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
      {uri ? (
        <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} />
      ) : (
        <Text style={{ fontFamily: F.displayBold, fontSize: size * 0.42, color: c.strong }}>{PEOPLE[person]?.name[0]}</Text>
      )}
    </View>
  );
}

// ---------- sound ----------

// Plays the recording if there is one, otherwise the phone's voice.
export function PlayButton({ p, lang, big, label: showLabel = true }) {
  const t = useTheme();
  const { play } = useSession();
  const c = langColor(t, lang);
  const playing = usePlaying(`${p.id}:${lang}`);
  const rec = p.audio?.[lang];
  const pulse = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!playing) { pulse.setValue(0); return undefined; }
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: 600, useNativeDriver: true }),
      Animated.timing(pulse, { toValue: 0, duration: 600, useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [playing, pulse]);
  const size = big ? 84 : 36;
  const text = rec ? `${PEOPLE[LANGS[lang].teacher].name}'s voice` : 'Listen';
  return (
    <Press onPress={() => play(p, lang)} haptic="bump" style={[styles.play, big && { flexDirection: 'column' }]} accessibilityLabel={`Play ${LANGS[lang].name}`}>
      <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
        <Animated.View style={[StyleSheet.absoluteFill, { borderRadius: size / 2, backgroundColor: c.main, opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0, 0.35] }), transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.35] }) }] }]} />
        <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: rec ? c.main : big ? c.soft : t.card, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name={playing ? 'pause' : 'play'} size={big ? 34 : 16} color={rec ? t.onAccent : c.strong} />
        </View>
      </View>
      {!big && showLabel ? <T v="small" color={c.strong} style={{ fontFamily: F.bold }}>{text}</T> : null}
    </Press>
  );
}

// ---------- feedback ----------

export function ToastHost() {
  const t = useTheme();
  const msg = useToast();
  const insets = useSafeAreaInsets();
  const y = useRef(new Animated.Value(-120)).current;
  const [shown, setShown] = useState(null);
  useEffect(() => {
    if (msg) setShown(msg);
    Animated.spring(y, { toValue: msg ? 0 : -140, useNativeDriver: true, speed: 18, bounciness: 7 }).start();
  }, [msg, y]);
  if (!shown) return null;
  return (
    <Animated.View pointerEvents="box-none" style={[styles.toastWrap, { top: insets.top + 6, transform: [{ translateY: y }] }]}>
      <Pressable onPress={hideToast} style={[styles.toast, { backgroundColor: t.dark ? '#F7EEE6' : '#2B1B2E' }]}>
        <Text style={{ fontFamily: F.semibold, fontSize: 14, color: t.dark ? '#2B1B2E' : '#FFFCF7', textAlign: 'center' }}>{shown.text}</Text>
      </Pressable>
    </Animated.View>
  );
}

// "Offline · 2 changes waiting" — only when something is actually waiting or unreachable.
export function SyncPill() {
  const t = useTheme();
  const { status, sync } = useSession();
  if (status.online && !status.pending) return null;
  const text = !status.online
    ? status.pending ? `Offline · ${status.pending} change${status.pending > 1 ? 's' : ''} waiting` : 'Offline · showing saved copy'
    : 'Saving…';
  return (
    <Press onPress={sync} style={[styles.pill, { backgroundColor: t.bg2, borderColor: t.line }]}>
      <Icon name="cloud" size={15} color={t.muted} />
      <T v="small" style={{ fontSize: 12 }}>{text}</T>
    </Press>
  );
}

export const shadow = (t) => Platform.select({
  ios: { shadowColor: t.shadow, shadowOpacity: 1, shadowRadius: 18, shadowOffset: { width: 0, height: 10 } },
  default: { elevation: 3 },
});

const styles = StyleSheet.create({
  btn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 20, height: 50, borderRadius: R.pill, borderWidth: 1.5 },
  btnSmall: { height: 38, paddingHorizontal: 14, gap: 6 },
  iconBtn: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth },
  card: {
    borderRadius: R.card,
    padding: 20,
    borderWidth: StyleSheet.hairlineWidth,
    ...Platform.select({ ios: { shadowOpacity: 1, shadowRadius: 22, shadowOffset: { width: 0, height: 12 } }, default: { elevation: 2 } }),
  },
  chip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: R.pill, alignSelf: 'flex-start' },
  play: { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start' },
  toastWrap: { position: 'absolute', left: 16, right: 16, alignItems: 'center', zIndex: 1000 },
  toast: { paddingHorizontal: 18, paddingVertical: 12, borderRadius: 18, maxWidth: 440 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'center', paddingHorizontal: 12, paddingVertical: 6, borderRadius: R.pill, borderWidth: StyleSheet.hairlineWidth, marginTop: 6 },
});
