import { useEffect } from 'react';
import { Alert, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTheme, S } from '../../lib/theme';
import { useSession } from '../../lib/session';
import { usePlaying } from '../../lib/audio';
import { PEOPLE, LANGS, fmtDate } from '../../core/model';
import { boxOf } from '../../core/practice';
import { T, Button, Avatar, Press, SectionTitle } from '../../components/ui';
import PhraseCard from '../../components/PhraseCard';
import Icon from '../../components/Icon';

export default function PhraseSheet() {
  const t = useTheme();
  const router = useRouter();
  const { id, play: autoplay } = useLocalSearchParams();
  const { byId, me, partner, prefs, deletePhrase, play, playAttempt } = useSession();
  const p = byId(id);

  // Opened from a notification's "Listen" button.
  useEffect(() => {
    if (!p || !autoplay) return;
    if (autoplay.startsWith('try:')) {
      const a = p.attempts?.find((x) => `try:${x.id}` === autoplay);
      if (a) playAttempt(p, a);
    } else {
      const lang = LANGS[autoplay] ? autoplay : PEOPLE[me].learns;
      if (p[lang]?.roman) play(p, lang);
    }
  }, [p?.id, autoplay]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!p) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 40 }}>
        <T v="body" color={t.muted}>This phrase was deleted.</T>
      </View>
    );
  }

  const box = boxOf(prefs.srs[PEOPLE[me].learns], p.id);
  const tries = (p.attempts || []).slice().reverse();

  const confirmDelete = () => {
    const go = async () => { await deletePhrase(p.id); router.back(); };
    if (Platform.OS === 'web') return go();
    Alert.alert(`Delete "${p.english}"?`, `It disappears for ${PEOPLE[partner].name} too.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: go },
    ]);
  };

  return (
    <ScrollView contentContainerStyle={{ padding: S.gutter, paddingTop: 28, paddingBottom: 48 }}>
      <PhraseCard p={p} />
      <View style={styles.meta}>
        <T v="small">Your {LANGS[PEOPLE[me].learns].name}:</T>
        <View style={{ flexDirection: 'row', gap: 3 }}>
          {[1, 2, 3].map((i) => <View key={i} style={[styles.dot, { backgroundColor: box >= i ? t.good : t.line }]} />)}
        </View>
        <T v="small">{box >= 3 ? 'known 🎉' : box ? 'getting there' : 'new'}</T>
      </View>

      {tries.length ? (
        <>
          <SectionTitle>Tries</SectionTitle>
          <View style={{ gap: 8 }}>
            {tries.map((a) => <TryRow key={a.id} p={p} a={a} />)}
          </View>
        </>
      ) : null}

      <View style={styles.footer}>
        <Button kind="ghost" icon="edit" title="Edit" onPress={() => router.push({ pathname: '/edit', params: { id: p.id } })} style={{ flex: 1 }} />
        <Button kind="ghost" icon="trash" title="Delete" color={t.bad} onPress={confirmDelete} style={{ flex: 1 }} haptic="thud" />
      </View>
    </ScrollView>
  );
}

function TryRow({ p, a }) {
  const t = useTheme();
  const { me, partner, playAttempt, react } = useSession();
  const playing = usePlaying(`try:${a.id}`);
  const mine = a.by === me;
  return (
    <View style={[styles.try, { backgroundColor: t.card, borderColor: t.line }]}>
      <Avatar person={a.by} size={34} />
      <View style={{ flex: 1 }}>
        <T v="strong">{mine ? 'You' : PEOPLE[a.by].name} tried the {LANGS[a.lang].name}</T>
        <T v="small">{fmtDate(a.at.slice(0, 10))}{a.reaction ? ` · ${a.reaction === 'shabash' ? 'Shabash 👏' : 'try again 🔁'}` : ''}</T>
      </View>
      <Press onPress={() => playAttempt(p, a)} haptic="bump" style={[styles.round, { backgroundColor: t.bg2 }]} accessibilityLabel="Listen">
        <Icon name={playing ? 'pause' : 'play'} size={16} color={t.ink} />
      </Press>
      {a.by === partner && !a.reaction ? (
        <Press onPress={() => react(p.id, a.id, 'shabash')} style={[styles.round, { backgroundColor: t.goodSoft }]} accessibilityLabel="Shabash">
          <T style={{ fontSize: 16 }}>👏</T>
        </Press>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  meta: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 16, justifyContent: 'center' },
  dot: { width: 8, height: 8, borderRadius: 4 },
  try: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 18, borderWidth: StyleSheet.hairlineWidth },
  round: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  footer: { flexDirection: 'row', gap: 10, marginTop: 28 },
});

