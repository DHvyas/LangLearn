import { useRef, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTheme, F, langColor } from '../lib/theme';
import { useSession } from '../lib/session';
import { PEOPLE, LANGS, fmtDate, today } from '../core/model';
import { T, Card, Chip, Press, Button, Avatar, PlayButton } from './ui';

export default function PhraseCard({ p, hero = false, actions = true }) {
  const t = useTheme();
  const { me } = useSession();
  const learns = PEOPLE[me].learns, native = PEOPLE[me].native;
  const [revealed, setRevealed] = useState(!hero);
  const tag = p.date ? (p.date === today() ? "Today's phrase" : fmtDate(p.date)) : p.pack ? 'Meeting the family' : p.starter ? 'Starter pack' : 'Ours';
  const by = p.addedBy ? ` · ${p.addedBy === me ? 'your pick' : `${PEOPLE[p.addedBy].name}'s pick`}` : '';
  return (
    <Card style={hero && { paddingTop: 22 }}>
      <View style={styles.top}>
        <T style={{ fontSize: hero ? 40 : 30, lineHeight: hero ? 46 : 36 }}>{p.emoji || '💬'}</T>
        <Chip>{tag + by}</Chip>
      </View>
      <T v={hero ? 'display' : 'title'} style={{ marginTop: 10 }}>{p.english}</T>
      <View style={{ gap: 10, marginTop: 16 }}>
        <Half p={p} lang={learns} hidden={!revealed} onReveal={() => setRevealed(true)} />
        <Half p={p} lang={native} />
      </View>
      {p.note ? (
        <View style={[styles.note, { backgroundColor: t.plumSoft }]}>
          <T v="body" color={t.plum} style={{ fontFamily: F.medium }}>✨ {p.note}</T>
        </View>
      ) : null}
      {actions ? <CardActions p={p} /> : null}
    </Card>
  );
}

function Half({ p, lang, hidden, onReveal }) {
  const t = useTheme();
  const router = useRouter();
  const { me, play } = useSession();
  const c = langColor(t, lang);
  const teacher = LANGS[lang].teacher;
  const e = p[lang];
  const fade = useRef(new Animated.Value(hidden ? 0 : 1)).current;

  const label = (
    <View style={styles.label}>
      <Avatar person={teacher} size={22} ring={false} />
      <T v="small" color={c.strong} style={{ fontFamily: F.bold }}>{PEOPLE[teacher].name}'s {LANGS[lang].name}</T>
    </View>
  );

  if (!e?.roman) {
    return (
      <View style={[styles.half, { backgroundColor: c.soft, borderColor: c.main, borderStyle: 'dashed' }]}>
        {label}
        {teacher === me ? (
          <Button small kind="solid" lang={lang} title={`✍️ Add your ${LANGS[lang].name}`} onPress={() => router.push({ pathname: '/edit', params: { id: p.id } })} style={{ alignSelf: 'flex-start', marginTop: 8 }} />
        ) : (
          <T v="small" style={{ marginTop: 6 }}>Waiting for {PEOPLE[teacher].name} to add it ✍️</T>
        )}
      </View>
    );
  }

  if (hidden) {
    return (
      <Press
        haptic="bump"
        onPress={() => {
          Animated.timing(fade, { toValue: 1, duration: 280, useNativeDriver: true }).start();
          onReveal();
          play(p, lang);
        }}
        style={[styles.half, { backgroundColor: c.soft, borderColor: c.main }]}
      >
        {label}
        <T v="roman" color={c.strong} style={{ marginTop: 6, opacity: 0.18 }}>{e.roman.replace(/\S/g, '•')}</T>
        <T v="small" color={c.strong} style={{ marginTop: 4 }}>Guess first, then tap to reveal</T>
      </Press>
    );
  }

  return (
    <Animated.View style={[styles.half, { backgroundColor: c.soft, borderColor: 'transparent', opacity: fade.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }) }]}>
      {label}
      <T v="roman" color={c.strong} style={{ marginTop: 6, marginBottom: 10 }} selectable>{e.roman}</T>
      <PlayButton p={p} lang={lang} />
    </Animated.View>
  );
}

function CardActions({ p }) {
  const router = useRouter();
  const { me, partner } = useSession();
  const native = PEOPLE[me].native, learns = PEOPLE[me].learns;
  const rec = (lang, kind) => router.push({ pathname: '/record', params: { id: p.id, lang, kind } });
  const out = [];
  if (p[native]?.roman) {
    out.push(p.audio?.[native]
      ? <Button key="t" small kind="ghost" icon="mic" title="Re-record" onPress={() => rec(native, 'teach')} />
      : <Button key="t" small kind="solid" lang={native} icon="mic" title={`Record it for ${PEOPLE[partner].name}`} onPress={() => rec(native, 'teach')} />);
  }
  if (p[learns]?.roman) out.push(<Button key="a" small kind="soft" lang={learns} title="🗣️ Try saying it" onPress={() => rec(learns, 'attempt')} />);
  if (!out.length) return null;
  return <View style={styles.actions}>{out}</View>;
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  half: { borderRadius: 18, padding: 14, borderWidth: 1.5 },
  label: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  note: { borderRadius: 16, padding: 12, marginTop: 14 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 16 },
});
