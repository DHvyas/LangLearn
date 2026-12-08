import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';
import { useTheme, F, S, langColor } from '../../lib/theme';
import { useSession } from '../../lib/session';
import { PEOPLE, LANGS, runStreak } from '../../core/model';
import { pool, dueList, learnedCount, MIN_POOL, buildPool } from '../../core/practice';
import { T, Press, Card } from '../../components/ui';
import Icon from '../../components/Icon';
import { toast } from '../../lib/toast';

export default function Practice() {
  const t = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { me, phrases, prefs } = useSession();
  const [lang, setLang] = useState(PEOPLE[me].learns);
  const c = langColor(t, lang);
  const srs = prefs.srs[lang];
  const total = pool(phrases, lang).length;
  const learned = learnedCount(phrases, lang, srs);
  const due = dueList(phrases, lang, srs).length;
  const best = prefs.best[`match.${lang}`];
  const teacher = PEOPLE[LANGS[lang].teacher].name;

  const modes = [
    { id: 'flash', icon: 'cards', title: 'Flashcards', sub: due ? `${due} due · spaced repetition` : 'Smart review that remembers what you forget' },
    { id: 'match', icon: 'grid', title: 'Match pairs', sub: `Race the clock${best ? ` · best ${best}s` : ''}` },
    { id: 'quiz', icon: 'quiz', title: 'Quick quiz', sub: '8 questions, both directions' },
    { id: 'build', icon: 'blocks', title: 'Build it', sub: 'Put the words in the right order' },
    { id: 'listen', icon: 'ear', title: 'Listen & guess', sub: `Tune your ear to ${teacher}'s voice` },
  ];

  const start = (id) => {
    const have = id === 'build' ? buildPool(phrases, lang).length : total;
    if (have < MIN_POOL[id]) return toast(id === 'build' ? `Add a few longer ${LANGS[lang].name} phrases first` : `Add a few more ${LANGS[lang].name} phrases first`);
    router.push({ pathname: '/play/[game]', params: { game: id, lang } });
  };

  const R = 62, CIRC = 2 * Math.PI * R;
  const pct = total ? learned / total : 0;

  return (
    <ScrollView style={{ flex: 1, backgroundColor: t.bg }} contentContainerStyle={{ paddingTop: insets.top + 12, paddingHorizontal: S.gutter, paddingBottom: 40 }}>
      <T v="display">Practice</T>
      <View style={[styles.seg, { backgroundColor: t.bg2 }]}>
        {['bn', 'gu'].map((l) => {
          const on = l === lang;
          return (
            <Press key={l} onPress={() => setLang(l)} style={[styles.segBtn, on && { backgroundColor: t.card }]} scale={0.95}>
              <T v="strong" color={on ? langColor(t, l).strong : t.muted} style={{ fontFamily: on ? F.bold : F.medium }}>{LANGS[l].name}</T>
            </Press>
          );
        })}
      </View>

      <Card style={{ alignItems: 'center', marginTop: 16, backgroundColor: c.soft, borderColor: 'transparent' }}>
        <View style={{ width: 150, height: 150, alignItems: 'center', justifyContent: 'center' }}>
          <Svg width={150} height={150} style={StyleSheet.absoluteFill}>
            <Circle cx={75} cy={75} r={R} stroke={t.card} strokeWidth={12} fill="none" />
            <Circle cx={75} cy={75} r={R} stroke={c.main} strokeWidth={12} fill="none" strokeLinecap="round"
              strokeDasharray={`${CIRC} ${CIRC}`} strokeDashoffset={CIRC * (1 - pct)} transform="rotate(-90 75 75)" />
          </Svg>
          <T v="hero" color={c.strong}>{learned}</T>
          <T v="small" color={c.strong}>of {total}</T>
        </View>
        <T v="title" style={{ textAlign: 'center', marginTop: 12 }}>
          {learned ? `${LANGS[lang].cheer} You know ${learned} ${LANGS[lang].name} phrase${learned > 1 ? 's' : ''}` : `Let's start your ${LANGS[lang].name}`}
        </T>
        <T v="small" style={{ textAlign: 'center', marginTop: 6 }}>
          {runStreak(prefs.practiced)} day practice streak · a phrase counts as known after 3 good reviews
        </T>
      </Card>

      <View style={{ gap: 10, marginTop: 18 }}>
        {modes.map((m) => (
          <Press key={m.id} onPress={() => start(m.id)} style={[styles.mode, { backgroundColor: t.card, borderColor: t.line }]} haptic="bump">
            <View style={[styles.modeIcon, { backgroundColor: c.soft }]}>
              <Icon name={m.icon} size={24} color={c.strong} />
            </View>
            <View style={{ flex: 1 }}>
              <T v="head">{m.title}</T>
              <T v="small">{m.sub}</T>
            </View>
            <Icon name="chevron" size={18} color={t.muted} />
          </Press>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  seg: { flexDirection: 'row', borderRadius: 999, padding: 4, marginTop: 14 },
  segBtn: { flex: 1, alignItems: 'center', paddingVertical: 9, borderRadius: 999 },
  mode: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, borderRadius: 20, borderWidth: StyleSheet.hairlineWidth },
  modeIcon: { width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
});
