// Us: the two of you. The wedding countdown, how this week went, the story so far, and your album.
import { useState } from 'react';
import { Alert, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme, F, S, personColor } from '../../lib/theme';
import { useSession } from '../../lib/session';
import { PEOPLE, GALLERY, US_PHOTO, personStats, daysTogether, daysUntil, thisWeek, ourStory, fmtDate } from '../../core/model';
import { T, Press, Card, Photo, Avatar, Button, SectionTitle } from '../../components/ui';
import Icon from '../../components/Icon';
import WeddingSheet from '../../components/WeddingSheet';

const IDS = ['dhruv', 'sohini'];

export default function Us() {
  const t = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { phrases, shared } = useSession();
  const [dateOpen, setDateOpen] = useState(false);
  const days = daysTogether(phrases);
  const openPhoto = (path) => router.push({ pathname: '/photo', params: { path } });

  return (
    <ScrollView style={{ flex: 1, backgroundColor: t.bg }} contentContainerStyle={{ paddingTop: insets.top + 12, paddingHorizontal: S.gutter, paddingBottom: 48 }}>
      <View style={styles.top}>
        <Press onPress={() => openPhoto(US_PHOTO)} style={[styles.polaroid, { backgroundColor: t.card, transform: [{ rotate: '-3deg' }] }]} scale={0.97}>
          <Photo path={US_PHOTO} style={{ aspectRatio: 1, borderRadius: 3 }} />
        </Press>
        <View style={{ flex: 1 }}>
          <T v="display" style={{ fontFamily: F.displayHeavy }}>Dhruv{'\n'}& Sohini</T>
          <T v="small" style={{ marginTop: 6 }}>
            One <T v="small" color={t.guStrong} style={{ fontFamily: F.bold }}>Gujarati</T>, one <T v="small" color={t.bnStrong} style={{ fontFamily: F.bold }}>Bengali</T>.
            {days ? ` ${days} day${days > 1 ? 's' : ''} of learning each other.` : ''}
          </T>
        </View>
      </View>

      <Countdown date={shared.weddingDate} onSet={() => setDateOpen(true)} />
      <Week />
      <Story />
      <Album onOpen={openPhoto} />

      <T v="small" style={{ textAlign: 'center', marginTop: 28, paddingHorizontal: 20 }}>
        In Bengali, love is <T v="small" color={t.bnStrong} style={{ fontFamily: F.bold }}>bhalobasha</T>, literally "a good place to live".
      </T>
      <Button kind="ghost" icon="gear" title="Settings" onPress={() => router.push('/settings')} style={{ marginTop: 18 }} wide />
      <WeddingSheet open={dateOpen} onClose={() => setDateOpen(false)} />
    </ScrollView>
  );
}

// ---------- wedding countdown ----------

function Countdown({ date, onSet }) {
  const t = useTheme();
  const n = daysUntil(date);
  if (n === null) {
    return (
      <Press onPress={onSet} haptic="bump">
        <Card style={[styles.countdown, { backgroundColor: t.plumSoft, borderColor: t.plumSoft }]}>
          <T style={{ fontSize: 34 }}>💍</T>
          <View style={{ flex: 1 }}>
            <T v="head">When's the big day?</T>
            <T v="small">Add your wedding date for a countdown on both phones.</T>
          </View>
          <Icon name="chevron" size={18} color={t.plum} />
        </Card>
      </Press>
    );
  }
  const when = new Date(date + 'T12:00').toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
  const [big, line] = n > 1 ? [String(n), 'days until the wedding'] : n === 1 ? ['1', 'day to go. Tomorrow!'] : n === 0 ? ['💍', "Today's the day!"] : [String(-n), `day${n === -1 ? '' : 's'} married 💞`];
  return (
    <Press onPress={onSet} scale={0.98}>
      <View style={[styles.countBig, { backgroundColor: t.plum }]}>
        <View style={styles.countRow}>
          <T style={{ fontFamily: F.displayHeavy, fontSize: 64, lineHeight: 70, color: t.onAccent }}>{big}</T>
          <View style={{ flex: 1 }}>
            <T v="head" color={t.onAccent}>{line}</T>
            <T v="small" color={t.onAccent} style={{ opacity: 0.8 }}>{when}</T>
          </View>
        </View>
        {n > 0 ? (
          <T v="small" color={t.onAccent} style={{ opacity: 0.9, marginTop: 10 }}>
            {n > 60 ? `About ${Math.round(n / 7)} weeks of phrases to go. Plenty of time to surprise the in-laws.` : n > 14 ? 'Time to practise greeting the family in their language.' : 'Almost there. Practise those family greetings!'}
          </T>
        ) : null}
      </View>
    </Press>
  );
}

// ---------- this week ----------

function Week() {
  const t = useTheme();
  const { phrases } = useSession();
  const w = thisWeek(phrases);
  const headline = w.quiet ? 'A quiet week so far' : w.lead ? `${PEOPLE[w.lead].name} is ahead this week` : 'Neck and neck this week';
  const sub = w.quiet ? 'One phrase today gets it going.' : w.lead ? `Your move, ${PEOPLE[w.lead === 'dhruv' ? 'sohini' : 'dhruv'].name} 😉` : 'Perfectly matched, as usual.';
  return (
    <View>
      <SectionTitle>This week</SectionTitle>
      <Card style={{ padding: 16 }}>
        <T v="head">{headline}</T>
        <T v="small" style={{ marginTop: 2 }}>{sub}</T>
        <View style={styles.weekRow}>
          {IDS.map((id) => {
            const c = personColor(t, id);
            const x = w[id];
            const all = personStats(phrases, id);
            return (
              <View key={id} style={[styles.weekCol, { backgroundColor: c.soft, borderColor: w.lead === id ? c.main : 'transparent' }]}>
                <View style={styles.weekWho}>
                  <Avatar person={id} size={30} />
                  <T v="strong" color={c.strong}>{PEOPLE[id].name}{w.lead === id ? ' 👑' : ''}</T>
                </View>
                {[[x.taught, 'taught'], [x.voices, 'voice notes'], [x.tries, 'tries']].map(([n, l]) => (
                  <View key={l} style={styles.weekLine}>
                    <T style={{ fontFamily: F.displayBold, fontSize: 22, color: c.strong, minWidth: 28 }}>{n}</T>
                    <T v="small">{l}</T>
                  </View>
                ))}
                <T v="small" style={{ fontSize: 11, marginTop: 6 }}>{all.picked} phrase{all.picked === 1 ? '' : 's'} all time</T>
              </View>
            );
          })}
        </View>
      </Card>
    </View>
  );
}

// ---------- our story ----------

function Story() {
  const t = useTheme();
  const { phrases } = useSession();
  const { items, next } = ourStory(phrases);
  if (!items.length) return null;
  return (
    <View>
      <SectionTitle>Our story</SectionTitle>
      <View>
        {[...items].reverse().map((it, i) => {
          const c = it.who ? personColor(t, it.who) : { soft: t.plumSoft, strong: t.plum };
          return (
            <View key={it.title + it.date} style={styles.storyRow}>
              <View style={styles.storyRail}>
                <View style={[styles.storyDot, { backgroundColor: c.soft }]}><T style={{ fontSize: 18 }}>{it.emoji}</T></View>
                {i < items.length - 1 || next ? <View style={[styles.storyLine, { backgroundColor: t.line }]} /> : null}
              </View>
              <View style={{ flex: 1, paddingBottom: 18 }}>
                <T v="small">{fmtDate(it.date)}</T>
                <T v="strong">{it.title}</T>
                <T v="small" color={t.muted}>{it.detail}</T>
              </View>
            </View>
          );
        })}
        {next ? (
          <View style={styles.storyRow}>
            <View style={styles.storyRail}>
              <View style={[styles.storyDot, { borderWidth: 1.5, borderStyle: 'dashed', borderColor: t.muted }]}><T style={{ fontSize: 16 }}>✨</T></View>
            </View>
            <View style={{ flex: 1 }}>
              <T v="small">Next</T>
              <T v="strong">{next.n} phrases together</T>
              <T v="small" color={t.muted}>{next.left} to go</T>
            </View>
          </View>
        ) : null}
      </View>
    </View>
  );
}

// ---------- album ----------

function Album({ onOpen }) {
  const t = useTheme();
  const { me, shared, addPhotos, removePhoto } = useSession();
  const [busy, setBusy] = useState(false);
  const added = [...(shared.photos || [])].reverse();
  const add = async () => {
    setBusy(true);
    try { await addPhotos(); } finally { setBusy(false); }
  };
  const remove = (p) => {
    const go = () => removePhoto(p.id);
    if (Platform.OS === 'web') return go();
    Alert.alert('Remove this photo?', 'It disappears from the album on both phones.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: go },
    ]);
  };
  return (
    <View>
      <SectionTitle hint={added.length ? 'Long-press yours to remove' : null}>Our album</SectionTitle>
      <View style={styles.grid}>
        <Press onPress={add} disabled={busy} style={[styles.tile, styles.addTile, { borderColor: t.plum, backgroundColor: t.plumSoft }]} haptic="bump">
          <Icon name="plus" size={26} color={t.plum} stroke={2.2} />
          <T v="small" color={t.plum} style={{ fontFamily: F.bold, marginTop: 4 }}>{busy ? 'Adding…' : 'Add photos'}</T>
        </Press>
        {added.map((p) => (
          <Press key={p.id} onPress={() => onOpen(p.path)} onLongPress={p.by === me ? () => remove(p) : undefined} style={styles.tile} scale={0.96}>
            <Photo path={p.path} style={StyleSheet.absoluteFill} />
            <View style={[styles.byDot, { backgroundColor: personColor(t, p.by).main }]} />
          </Press>
        ))}
        {GALLERY.map((path) => (
          <Press key={path} onPress={() => onOpen(path)} style={styles.tile} scale={0.96}>
            <Photo path={path} style={StyleSheet.absoluteFill} />
          </Press>
        ))}
      </View>
    </View>
  );
}

const shadow = { shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 10, shadowOffset: { width: 0, height: 5 }, elevation: 3 };
const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: 18, marginBottom: 20 },
  polaroid: { width: 132, padding: 8, paddingBottom: 22, borderRadius: 4, ...shadow },
  countdown: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16 },
  countBig: { borderRadius: 24, padding: 20 },
  countRow: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  weekRow: { flexDirection: 'row', gap: 10, marginTop: 14 },
  weekCol: { flex: 1, borderRadius: 16, padding: 12, borderWidth: 1.5 },
  weekWho: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
  weekLine: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  storyRow: { flexDirection: 'row', gap: 12 },
  storyRail: { alignItems: 'center', width: 40 },
  storyDot: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  storyLine: { width: 2, flex: 1, marginVertical: 4 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tile: { width: '31.6%', aspectRatio: 1, borderRadius: 14, overflow: 'hidden' },
  addTile: { alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderStyle: 'dashed' },
  byDot: { position: 'absolute', right: 6, bottom: 6, width: 10, height: 10, borderRadius: 5, borderWidth: 1.5, borderColor: '#fff' },
});
