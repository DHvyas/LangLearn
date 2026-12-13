import { useMemo } from 'react';
import { SectionList, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme, F, S } from '../lib/theme';
import { useSession } from '../lib/session';
import { PEOPLE, LANGS, packAdded } from '../core/model';
import family from '../core/family.json';
import { T, Press, IconButton } from '../components/ui';
import Icon from '../components/Icon';

// The "Meeting the family" suggestions. Tapping one opens it prefilled so you can fix it before adding.
export default function Pack() {
  const t = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { me, phrases } = useSession();
  const added = useMemo(() => packAdded(phrases), [phrases]);
  const byPack = useMemo(() => new Map(phrases.filter((p) => p.pack).map((p) => [p.pack, p])), [phrases]);
  const sections = family.sections.map((s) => ({ ...s, data: s.items }));
  const native = LANGS[PEOPLE[me].native].name;

  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      <View style={[styles.bar, { paddingTop: insets.top > 30 ? 14 : insets.top + 8 }]}>
        <IconButton name="x" onPress={() => router.back()} label="Close" />
      </View>
      <SectionList
        sections={sections}
        keyExtractor={(it) => it.id}
        stickySectionHeadersEnabled={false}
        contentContainerStyle={{ paddingHorizontal: S.gutter, paddingBottom: insets.bottom + 40 }}
        ListHeaderComponent={
          <View style={{ marginBottom: 6 }}>
            <T v="display">{family.title}</T>
            <T v="body" color={t.muted} style={{ marginTop: 6 }}>
              Everyday phrases for parents, aunties, cousins and friends. They're written the way people talk, not the textbook way. Tap one, change the {native} to how your family says it, and add it. Then record it for each other like any phrase.
            </T>
            <T v="small" style={{ marginTop: 8 }}>{added.size} of {family.sections.reduce((n, s) => n + s.items.length, 0)} added</T>
          </View>
        }
        renderSectionHeader={({ section }) => <T v="tiny" style={{ marginTop: 20, marginBottom: 10 }}>{section.title}</T>}
        ItemSeparatorComponent={() => <View style={{ height: 8 }} />}
        renderItem={({ item }) => {
          const mine = byPack.get(item.id);
          const show = mine || item;
          return (
            <Press haptic="tap" scale={0.98}
              onPress={() => (mine ? router.push({ pathname: '/phrase/[id]', params: { id: mine.id } }) : router.push({ pathname: '/edit', params: { pack: item.id } }))}
              style={[styles.row, { backgroundColor: mine ? t.goodSoft : t.card, borderColor: mine ? t.good : t.line }]}>
              <T style={{ fontSize: 22 }}>{show.emoji}</T>
              <View style={{ flex: 1, minWidth: 0 }}>
                <T v="strong">{show.english}</T>
                <T v="small" color={t.guStrong} style={{ fontFamily: F.bold, marginTop: 2 }}>{show.gu?.roman}</T>
                <T v="small" color={t.bnStrong} style={{ fontFamily: F.bold }}>{show.bn?.roman}</T>
              </View>
              {mine ? <Icon name="check" size={20} color={t.good} /> : <View style={[styles.add, { backgroundColor: t.plum }]}><Icon name="plus" size={16} color={t.onAccent} /></View>}
            </Press>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { paddingHorizontal: S.gutter, paddingBottom: 6, alignItems: 'flex-start' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 18, borderWidth: StyleSheet.hairlineWidth },
  add: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
});
