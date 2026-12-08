import { ScrollView, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme, F, S, personColor } from '../../lib/theme';
import { useSession } from '../../lib/session';
import { PEOPLE, LANGS, GALLERY, US_PHOTO, personStats, daysTogether } from '../../core/model';
import { T, Press, Card, Photo, Avatar, Button } from '../../components/ui';

export default function Us() {
  const t = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { phrases } = useSession();
  const days = daysTogether(phrases);
  const openPhoto = (path) => router.push({ pathname: '/photo', params: { path } });

  return (
    <ScrollView style={{ flex: 1, backgroundColor: t.bg }} contentContainerStyle={{ paddingTop: insets.top + 16, paddingHorizontal: S.gutter, paddingBottom: 40 }}>
      <Press onPress={() => openPhoto(US_PHOTO)} style={[styles.polaroid, { backgroundColor: t.card, transform: [{ rotate: '-2deg' }] }]} scale={0.98}>
        <Photo path={US_PHOTO} style={{ aspectRatio: 1, borderRadius: 4 }} />
        <T v="title" style={{ textAlign: 'center', marginTop: 10, fontFamily: F.displayBold }}>Dhruv & Sohini</T>
      </Press>
      <T v="title" style={{ textAlign: 'center', marginTop: 22 }}>One Gujarati. One Bengali.</T>
      <T v="body" color={t.muted} style={{ textAlign: 'center', marginTop: 6, paddingHorizontal: 12 }}>
        In Bengali, love is <T v="body" color={t.bnStrong} style={{ fontFamily: F.bold }}>bhalobasha</T>: literally a good place to live.
      </T>
      {days ? <T v="small" style={{ textAlign: 'center', marginTop: 10 }}>{days} day{days > 1 ? 's' : ''} of learning each other's languages</T> : null}

      <View style={styles.people}>
        {['dhruv', 'sohini'].map((id) => {
          const s = personStats(phrases, id);
          const c = personColor(t, id);
          return (
            <Card key={id} style={{ flex: 1, alignItems: 'center', padding: 16 }}>
              <Avatar person={id} size={72} />
              <T v="title" style={{ marginTop: 10 }}>{PEOPLE[id].name}</T>
              <T v="small" style={{ textAlign: 'center' }}>{PEOPLE[id].bio}</T>
              <T v="small" style={{ textAlign: 'center', marginTop: 6 }}>
                Teaches <T v="small" color={c.strong} style={{ fontFamily: F.bold }}>{LANGS[PEOPLE[id].native].name}</T>
              </T>
              <View style={styles.grid}>
                {[[s.picked, 'phrases'], [s.voices, 'voice notes'], [s.tries, 'tries'], [s.shabash, 'shabash 👏']].map(([n, l]) => (
                  <View key={l} style={styles.cell}>
                    <T v="title" color={c.strong} style={{ fontFamily: F.displayBold }}>{n}</T>
                    <T v="small" style={{ fontSize: 11 }}>{l}</T>
                  </View>
                ))}
              </View>
            </Card>
          );
        })}
      </View>

      <View style={styles.gallery}>
        {GALLERY.map((path, i) => (
          <Press key={path} onPress={() => openPhoto(path)} scale={0.96}
            style={[styles.small, { backgroundColor: t.card, transform: [{ rotate: `${[-3, 2, -1][i % 3]}deg` }] }]}>
            <Photo path={path} style={{ aspectRatio: 1, borderRadius: 3 }} />
          </Press>
        ))}
      </View>

      <Button kind="ghost" icon="gear" title="Settings" onPress={() => router.push('/settings')} style={{ marginTop: 28 }} wide />
    </ScrollView>
  );
}

const shadow = { shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 3 };
const styles = StyleSheet.create({
  polaroid: { padding: 12, paddingBottom: 14, borderRadius: 6, alignSelf: 'center', width: '82%', ...shadow },
  people: { flexDirection: 'row', gap: 12, marginTop: 26 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 12 },
  cell: { width: '50%', alignItems: 'center', paddingVertical: 6 },
  gallery: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 14, marginTop: 28 },
  small: { width: '44%', padding: 8, paddingBottom: 18, borderRadius: 4, ...shadow },
});
