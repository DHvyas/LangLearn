import { useMemo, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme, F, S, langColor } from '../../lib/theme';
import { useSession } from '../../lib/session';
import { PEOPLE, LANGS, greeting, todayInfo, inboxItems, shuffle, daysUntil } from '../../core/model';
import { dueList } from '../../core/practice';
import { T, Card, Press, Button, Avatar, IconButton, SectionTitle, SyncPill } from '../../components/ui';
import PhraseCard from '../../components/PhraseCard';
import Icon from '../../components/Icon';

export default function Today() {
  const t = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { me, partner, phrases, prefs, sync, shared } = useSession();
  const wedding = daysUntil(shared.weddingDate);
  const [refreshing, setRefreshing] = useState(false);
  const info = todayInfo(phrases, me);
  const g = greeting(me);
  const due = dueList(phrases, PEOPLE[me].learns, prefs.srs[PEOPLE[me].learns]).length;
  const starter = useMemo(
    () => shuffle(phrases.filter((p) => p.starter && !prefs.srs[PEOPLE[me].learns][p.id]))[0] || phrases[0],
    [phrases.length, me], // eslint-disable-line react-hooks/exhaustive-deps
  );

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: t.bg }}
      contentContainerStyle={{ paddingTop: insets.top + 8, paddingHorizontal: S.gutter, paddingBottom: 40 }}
      refreshControl={<RefreshControl refreshing={refreshing} tintColor={t.plum} onRefresh={async () => { setRefreshing(true); await sync(); setRefreshing(false); }} />}
    >
      <View style={styles.header}>
        <Press onPress={() => router.navigate('/us')} style={styles.couple} accessibilityLabel="Us">
          <Avatar person="dhruv" size={36} />
          <View style={{ marginLeft: -10 }}><Avatar person="sohini" size={36} /></View>
        </Press>
        <View style={styles.brand}>
          <T v="head" color={t.bnStrong} style={{ fontFamily: F.displayBold }}>Mishti </T>
          <T v="head" color={t.guStrong} style={{ fontFamily: F.displayBold }}>Vaat</T>
        </View>
        <IconButton name="gear" onPress={() => router.push('/settings')} label="Settings" />
      </View>
      <SyncPill />

      <View style={{ marginTop: 18 }}>
        <T v="display">
          <T v="display" color={langColor(t, g.lang).strong}>{g.text}</T>, {PEOPLE[me].name}!
        </T>
        <T v="small" style={{ marginTop: 2 }}>{g.meaning} in {LANGS[g.lang].name}, from {PEOPLE[partner].name}</T>
        <View style={styles.stats}>
          {info.streak ? <Stat n={info.streak} label={`day streak 🔥`} /> : null}
          {due ? <Stat n={due} label="to review" onPress={() => router.navigate('/practice')} /> : null}
          {wedding !== null && wedding >= 0 ? <Stat n={wedding || '💍'} label={wedding ? 'days to the wedding 💍' : 'wedding day!'} onPress={() => router.navigate('/us')} /> : null}
        </View>
      </View>

      <View style={{ marginTop: 18 }}>
        {info.phrase ? (
          <PhraseCard p={info.phrase} hero />
        ) : (
          <Card style={{ alignItems: 'center', paddingVertical: 28 }}>
            <Avatar person={info.turn} size={68} />
            <T v="title" style={{ textAlign: 'center', marginTop: 14 }}>
              {info.turn === me ? "It's your turn to pick today's phrase" : `${PEOPLE[partner].name}'s turn to pick today's phrase`}
            </T>
            <T v="body" color={t.muted} style={{ textAlign: 'center', marginTop: 8 }}>
              {info.turn === me
                ? `Something you'd actually say to ${PEOPLE[partner].name} today. Add your ${LANGS[PEOPLE[me].native].name}; ${PEOPLE[partner].name} adds the ${LANGS[PEOPLE[me].learns].name}.`
                : `Nudge ${PEOPLE[partner].name} 😉 or go ahead and add one yourself.`}
            </T>
            <Button title="Add today's phrase" icon="plus" onPress={() => router.push('/edit')} style={{ marginTop: 18 }} haptic="thud" />
            {starter ? (
              <Press onPress={() => router.push({ pathname: '/phrase/[id]', params: { id: starter.id } })} style={[styles.starter, { borderColor: t.line, backgroundColor: t.bg }]}>
                <T style={{ fontSize: 26 }}>{starter.emoji}</T>
                <View style={{ flex: 1 }}>
                  <T v="small">While you wait, try</T>
                  <T v="strong">{starter.english}</T>
                  <T v="small" color={langColor(t, PEOPLE[me].learns).strong} style={{ fontFamily: F.bold }}>{starter[PEOPLE[me].learns]?.roman}</T>
                </View>
                <Icon name="chevron" size={18} color={t.muted} />
              </Press>
            ) : null}
          </Card>
        )}
      </View>

      <Inbox />

      <Press onPress={() => router.navigate('/practice')} style={[styles.cta, { backgroundColor: t.plum }]} haptic="bump">
        <View style={{ flex: 1 }}>
          <T v="head" color={t.onAccent}>Five minutes of {LANGS[PEOPLE[me].learns].name}?</T>
          <T v="small" color={t.onAccent} style={{ opacity: 0.85, marginTop: 2 }}>
            {due ? `${due} card${due > 1 ? 's' : ''} ready for review` : 'Play a quick game with your phrases'}
          </T>
        </View>
        <T v="title" color={t.onAccent}>→</T>
      </Press>
    </ScrollView>
  );
}

function Stat({ n, label, onPress }) {
  const t = useTheme();
  const body = (
    <View style={[styles.stat, { backgroundColor: t.card, borderColor: t.line }]}>
      <T v="strong" style={{ fontFamily: F.heavy }}>{n}</T>
      <T v="small" color={onPress ? t.plum : t.muted}>{label}</T>
    </View>
  );
  return onPress ? <Press onPress={onPress}>{body}</Press> : body;
}

function Inbox() {
  const t = useTheme();
  const router = useRouter();
  const { me, partner, phrases, prefs, react, playAttempt, markSeen } = useSession();
  const items = inboxItems(phrases, me, prefs.seen);
  if (!items.length) return null;
  const mine = LANGS[PEOPLE[me].native];
  const name = PEOPLE[partner].name;
  const open = (id) => router.push({ pathname: '/phrase/[id]', params: { id } });
  return (
    <View>
      <SectionTitle>For you</SectionTitle>
      <View style={{ gap: 10 }}>
        {items.map((it) => {
          if (it.type === 'attempt') {
            return (
              <Card key={it.key} style={styles.item}>
                <View style={styles.itemRow}>
                  <Avatar person={partner} size={42} />
                  <View style={{ flex: 1 }}>
                    <T v="strong">{name} tried your {mine.name}!</T>
                    <T v="small">"{it.p[it.a.lang]?.roman}"</T>
                  </View>
                </View>
                <View style={[styles.itemRow, { marginTop: 12 }]}>
                  <Button small kind="ghost" icon="play" title="Listen" onPress={() => playAttempt(it.p, it.a)} haptic="bump" />
                  <Button small title="Shabash 👏" lang={PEOPLE[me].native} onPress={() => react(it.p.id, it.a.id, 'shabash')} />
                  <Button small kind="soft" title="Again 🔁" onPress={() => react(it.p.id, it.a.id, 'again')} />
                </View>
              </Card>
            );
          }
          if (it.type === 'reaction') {
            const yay = it.a.reaction === 'shabash';
            return (
              <Press key={it.key} onPress={() => markSeen(it.a.id)}>
                <Card style={[styles.item, styles.itemRow, { backgroundColor: yay ? t.goodSoft : t.bg2 }]}>
                  <Avatar person={partner} size={42} />
                  <View style={{ flex: 1 }}>
                    <T v="strong">{yay ? `${name} says Shabash! 🎉` : `${name} says: almost, try again 🔁`}</T>
                    <T v="small">on your "{it.p[it.a.lang]?.roman}" · tap to clear</T>
                  </View>
                  <Icon name="x" size={18} color={t.muted} />
                </Card>
              </Press>
            );
          }
          if (it.type === 'fill') {
            return (
              <Press key={it.key} onPress={() => router.push({ pathname: '/edit', params: { id: it.p.id } })}>
                <Card style={[styles.item, styles.itemRow]}>
                  <T style={{ fontSize: 28 }}>{it.p.emoji || '✍️'}</T>
                  <View style={{ flex: 1 }}>
                    <T v="strong">How do you say this in {mine.name}?</T>
                    <T v="small">"{it.p.english}" · {name} is waiting</T>
                  </View>
                  <Icon name="chevron" size={18} color={t.muted} />
                </Card>
              </Press>
            );
          }
          return (
            <Press key={it.key} onPress={() => open(it.list[0].id)}>
              <Card style={[styles.item, styles.itemRow]}>
                <T style={{ fontSize: 28 }}>🎙️</T>
                <View style={{ flex: 1 }}>
                  <T v="strong">{it.list.length} phrase{it.list.length > 1 ? 's' : ''} need your voice</T>
                  <T v="small">{name} learns best hearing you. Start with "{it.list[0].english}"</T>
                </View>
                <Icon name="chevron" size={18} color={t.muted} />
              </Card>
            </Press>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  couple: { flexDirection: 'row' },
  brand: { flexDirection: 'row', alignItems: 'baseline' },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14 },
  stat: { flexDirection: 'row', alignItems: 'baseline', gap: 5, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, borderWidth: StyleSheet.hairlineWidth },
  starter: { flexDirection: 'row', alignItems: 'center', gap: 12, alignSelf: 'stretch', marginTop: 18, padding: 14, borderRadius: 18, borderWidth: StyleSheet.hairlineWidth },
  item: { padding: 14 },
  itemRow: { flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' },
  cta: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 28, padding: 20, borderRadius: 24 },
});
