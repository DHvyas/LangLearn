import { StyleSheet, View } from 'react-native';
import { Tabs, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme, F } from '../../lib/theme';
import { T, Press } from '../../components/ui';
import Icon from '../../components/Icon';

const TABS = [
  { name: 'index', title: 'Today', icon: 'sun' },
  { name: 'practice', title: 'Practice', icon: 'spark' },
  { name: 'add', add: true },
  { name: 'book', title: 'Phrasebook', icon: 'book' },
  { name: 'us', title: 'Us', icon: 'heart' },
];

export default function TabsLayout() {
  return (
    <Tabs screenOptions={{ headerShown: false }} tabBar={(props) => <TabBar {...props} />}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="practice" />
      <Tabs.Screen name="book" />
      <Tabs.Screen name="us" />
    </Tabs>
  );
}

function TabBar({ state }) {
  const t = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const current = state.routes[state.index]?.name;
  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 10), backgroundColor: t.card, borderTopColor: t.line }]}>
      {TABS.map((tab) => {
        if (tab.add) {
          return (
            <Press key="add" haptic="thud" onPress={() => router.push('/edit')} style={[styles.add, { backgroundColor: t.plum }]} accessibilityLabel="Add a phrase">
              <Icon name="plus" size={28} color={t.onAccent} stroke={2.4} />
            </Press>
          );
        }
        const on = current === tab.name;
        return (
          <Press
            key={tab.name}
            scale={0.9}
            onPress={() => { if (!on) router.navigate(tab.name === 'index' ? '/' : `/${tab.name}`); }}
            style={styles.tab}
            accessibilityState={{ selected: on }}
            accessibilityLabel={tab.title}
          >
            <Icon name={tab.icon} size={24} color={on ? t.plum : t.muted} stroke={on ? 2.2 : 1.8} />
            <T v="small" color={on ? t.plum : t.muted} style={{ fontSize: 11, fontFamily: on ? F.bold : F.medium }}>{tab.title}</T>
          </Press>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', paddingTop: 8, borderTopWidth: StyleSheet.hairlineWidth },
  tab: { alignItems: 'center', gap: 3, minWidth: 64, paddingVertical: 2 },
  add: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', marginTop: -22 },
});
