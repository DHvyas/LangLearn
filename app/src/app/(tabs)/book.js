import { useMemo, useState } from 'react';
import { SectionList, StyleSheet, TextInput, View, ScrollView } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme, F, S } from '../../lib/theme';
import { useSession } from '../../lib/session';
import { PEOPLE, FILTERS, phrasebook, fmtDate, packItems, packAdded } from '../../core/model';
import family from '../../core/family.json';
import { boxOf } from '../../core/practice';
import { T, Press, Avatar } from '../../components/ui';
import Icon from '../../components/Icon';

export default function Book() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { phrases, me, prefs } = useSession();
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState('all');
  const sections = useMemo(() => phrasebook(phrases, { q, filter }), [phrases, q, filter]);
  const srs = prefs.srs[PEOPLE[me].learns];
  const router = useRouter();
  const total = packItems(family).length;
  const added = packAdded(phrases).size;

  return (
    <SectionList
      style={{ flex: 1, backgroundColor: t.bg }}
      contentContainerStyle={{ paddingTop: insets.top + 12, paddingHorizontal: S.gutter, paddingBottom: 40 }}
      keyboardDismissMode="on-drag"
      keyboardShouldPersistTaps="handled"
      stickySectionHeadersEnabled={false}
      sections={sections}
      keyExtractor={(p) => p.id}
      ListHeaderComponent={
        <View>
          <T v="display">Our phrasebook</T>
          <Press onPress={() => router.push('/pack')} haptic="bump" style={[styles.pack, { backgroundColor: t.plumSoft }]}>
            <T style={{ fontSize: 30, lineHeight: 38 }}>👨‍👩‍👧‍👦</T>
            <View style={{ flex: 1 }}>
              <T v="head">Meeting the family</T>
              <T v="small">{added ? `${added} of ${total} added · greetings, food, who's who` : `${total} phrases for parents, aunties and friends`}</T>
            </View>
            <Icon name="chevron" size={18} color={t.muted} />
          </Press>
          <View style={[styles.search, { backgroundColor: t.card, borderColor: t.line }]}>
            <Icon name="search" size={18} color={t.muted} />
            <TextInput
              value={q}
              onChangeText={setQ}
              placeholder="Search in any language…"
              placeholderTextColor={t.muted}
              style={[styles.input, { color: t.ink }]}
              clearButtonMode="while-editing"
              autoCorrect={false}
              returnKeyType="search"
            />
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 12 }}>
            {FILTERS.map(([id, label]) => {
              const on = filter === id;
              return (
                <Press key={id} onPress={() => setFilter(id)} scale={0.94} style={[styles.filter, { backgroundColor: on ? t.plum : t.card, borderColor: on ? t.plum : t.line }]}>
                  <T v="small" color={on ? t.onAccent : t.ink} style={{ fontFamily: F.semibold }}>{label}</T>
                </Press>
              );
            })}
          </ScrollView>
        </View>
      }
      renderSectionHeader={({ section }) => (
        <View style={styles.secHead}>
          <T v="tiny">{section.title}</T>
          {section.hint ? <T v="small" style={{ fontSize: 12 }}>{section.hint}</T> : null}
        </View>
      )}
      renderItem={({ item }) => <Row p={item} box={boxOf(srs, item.id)} />}
      ItemSeparatorComponent={() => <View style={{ height: 8 }} />}
      ListEmptyComponent={<T v="body" color={t.muted} style={{ textAlign: 'center', marginTop: 40 }}>Nothing matches. Maybe it's tomorrow's phrase? 😉</T>}
    />
  );
}

function Row({ p, box }) {
  const t = useTheme();
  const router = useRouter();
  return (
    <Press onPress={() => router.push({ pathname: '/phrase/[id]', params: { id: p.id } })} style={[styles.row, { backgroundColor: t.card, borderColor: t.line }]} scale={0.98}>
      {p.addedBy ? <Avatar person={p.addedBy} size={34} /> : <View style={[styles.emoji, { backgroundColor: t.bg2 }]}><T style={{ fontSize: 18 }}>{p.emoji || '💬'}</T></View>}
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={{ flexDirection: 'row', gap: 6, alignItems: 'baseline' }}>
          {p.date ? <T v="small" style={{ fontSize: 12 }}>{fmtDate(p.date)}</T> : null}
          <T v="strong" numberOfLines={2} style={{ flex: 1 }}>{p.english}</T>
        </View>
        <View style={{ marginTop: 3, gap: 1 }}>
          <T v="small" color={p.gu?.roman ? t.guStrong : t.muted} numberOfLines={2} style={{ fontFamily: F.bold }}>{p.gu?.roman || 'Gujarati to come…'}</T>
          <T v="small" color={p.bn?.roman ? t.bnStrong : t.muted} numberOfLines={2} style={{ fontFamily: F.bold }}>{p.bn?.roman || 'Bengali to come…'}</T>
        </View>
      </View>
      <View style={{ alignItems: 'flex-end', gap: 6 }}>
        <View style={{ flexDirection: 'row', gap: 3 }} accessibilityLabel={`Known ${box} of 3`}>
          {[1, 2, 3].map((i) => <View key={i} style={[styles.dot, { backgroundColor: box >= i ? t.good : t.line }]} />)}
        </View>
        <View style={{ flexDirection: 'row', gap: 3 }}>
          {p.audio?.gu ? <View style={[styles.mic, { backgroundColor: t.gu }]} /> : null}
          {p.audio?.bn ? <View style={[styles.mic, { backgroundColor: t.bn }]} /> : null}
        </View>
      </View>
    </Press>
  );
}

const styles = StyleSheet.create({
  pack: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 18, marginTop: 14 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, height: 46, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, marginTop: 14 },
  input: { flex: 1, fontFamily: F.medium, fontSize: 16, height: 46 },
  filter: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, borderWidth: StyleSheet.hairlineWidth },
  secHead: { flexDirection: 'row', gap: 8, alignItems: 'baseline', marginTop: 18, marginBottom: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 18, borderWidth: StyleSheet.hairlineWidth },
  emoji: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 7, height: 7, borderRadius: 4 },
  mic: { width: 8, height: 8, borderRadius: 4 },
});
