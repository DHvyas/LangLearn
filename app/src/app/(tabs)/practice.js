import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';
import { useTheme, F, S, langColor } from '../../lib/theme';
import { useSession } from '../../lib/session';
import { PEOPLE, LANGS, runStreak, challengeStatus } from '../../core/model';
import { pool, dueList, learnedCount, MIN_POOL, buildPool, listenPool, challengePool, hardPool, CHALLENGE_NAMES } from '../../core/practice';
import { T, Press, Card } from '../../components/ui';
import Icon from '../../components/Icon';
import { toast } from '../../lib/toast';

export default function Practice() {
  const t = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { me, partner, phrases, prefs, shared } = useSession();
  const [lang, setLang] = useState(PEOPLE[me].learns);
  const c = langColor(t, lang);
  const srs = prefs.srs[lang];
  const total = pool(phrases, lang).length;
  const learned = learnedCount(phrases, lang, srs);
  const due = dueList(phrases, lang, srs).length;
  const best = prefs.best[`match.${lang}`];
  const teacher = PEOPLE[LANGS[lang].teacher].name;
  const streak = runStreak(prefs.practiced);
  const voices = listenPool(phrases, lang).length;
  const mine = PEOPLE[me].learns;
  const challenges = (shared.challenges || []).filter((x) => x.from === me || x.to === me);
  const todo = challenges.filter((x) => challengeStatus(x, me) === 'todo');
  const recent = challenges.filter((x) => challengeStatus(x, me) !== 'todo').slice(0, 3);

  const modes = [
    { id: 'flash', icon: 'cards', title: 'Flashcards', sub: due ? `${due} due · spaced repetition` : 'Smart review that remembers what you forget' },
    { id: 'match', icon: 'grid', title: 'Match pairs', sub: `Race the clock${best ? ` · best ${best}s` : ''}` },
    { id: 'quiz', icon: 'quiz', title: 'Quick quiz', sub: '8 questions, both directions' },
    { id: 'build', icon: 'blocks', title: 'Build it', sub: 'Put the words in the right order' },
    { id: 'type', icon: 'edit', title: 'Type it', sub: 'From memory, no options. Any spelling counts' },
    { id: 'listen', icon: 'ear', title: 'Listen & guess', sub: voices >= MIN_POOL.listen ? `Tune your ear to ${teacher}'s voice` : `Unlocks when ${teacher} has recorded ${MIN_POOL.listen - voices} more` },
  ];
  if (partner && lang === mine) {
    modes.push({ id: 'flashch', icon: 'cards', title: 'Flashcard challenge', sub: `10 cards. Say each one out loud, flip, be honest. ${PEOPLE[partner].name} gets the same cards` });
    modes.push({ id: 'challenge', icon: 'spark', title: `Quiz challenge`, sub: `8 questions. ${PEOPLE[partner].name} gets the same ones in ${LANGS[PEOPLE[partner].learns].name}` });
    modes.push({ id: 'hard', icon: 'ear', title: 'Hard challenge 🔥', sub: `Voice only, and type it from memory. No multiple choice to lean on` });
  }

  const start = (id) => {
    if (id === 'listen' && voices < MIN_POOL.listen) {
      const left = MIN_POOL.listen - voices;
      return toast(`Listen & guess uses ${teacher}'s real voice. ${left} more ${LANGS[lang].name} recording${left === 1 ? '' : 's'} and it unlocks 🎙️`, { ms: 3600 });
    }
    if (id === 'challenge' || id === 'flashch') {
      if (challengePool(phrases).length < MIN_POOL.challenge) return toast('Challenges need a few phrases with both Bengali and Gujarati');
      return router.push({ pathname: '/play/[game]', params: { game: 'quiz', lang, challenge: 'new', style: id === 'flashch' ? 'flash' : 'quiz' } });
    }
    if (id === 'hard') {
      if (hardPool(phrases).length < MIN_POOL.hard) return toast('Hard challenges need a few phrases recorded in both languages');
      return router.push({ pathname: '/play/[game]', params: { game: 'quiz', lang, challenge: 'new', style: 'hard' } });
    }
    const have = id === 'build' ? buildPool(phrases, lang).length : total;
    if (have < MIN_POOL[id]) return toast(id === 'build' ? `Add a few longer ${LANGS[lang].name} phrases first` : `Add a few more ${LANGS[lang].name} phrases first`);
    router.push({ pathname: '/play/[game]', params: { game: id, lang } });
  };
  const play = (ch) => router.push({ pathname: '/play/[game]', params: { game: 'quiz', lang: mine, challenge: ch.id } });
  const line = (ch) => {
    const st = challengeStatus(ch, me);
    const them = ch.from === me ? ch.to : ch.from;
    const a = ch.scores?.[me]?.score, b = ch.scores?.[them]?.score, n = ch.spec.length;
    if (st === 'waiting') return `You scored ${a}/${n}. Waiting for ${PEOPLE[them].name}…`;
    if (st === 'won') return `You won ${a}–${b} 👑`;
    if (st === 'lost') return `${PEOPLE[them].name} won ${b}–${a}`;
    return `A tie at ${a} each 🤝`;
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
            {learned ? <T v="hero" color={c.strong}>{learned}</T> : <T style={{ fontSize: 44, lineHeight: 54 }}>🌱</T>}
          <T v="small" color={c.strong}>{learned ? `of ${total} known` : `${total} to learn`}</T>
        </View>
        <T v="title" style={{ textAlign: 'center', marginTop: 12 }}>
          {learned ? `${LANGS[lang].cheer} You know ${learned} ${LANGS[lang].name} phrase${learned > 1 ? 's' : ''}` : `Let's start your ${LANGS[lang].name}`}
        </T>
        <T v="small" style={{ textAlign: 'center', marginTop: 6 }}>
          {streak > 1 ? `🔥 ${streak} days in a row · ` : ''}{due ? `${due} ready to review` : 'A phrase counts as known after 3 good reviews'}
        </T>
      </Card>

      {todo.length || recent.length ? (
        <View style={{ gap: 10, marginTop: 18 }}>
          <T v="head">Challenges</T>
          {todo.map((ch) => (
            <Press key={ch.id} onPress={() => play(ch)} haptic="bump" style={[styles.mode, { backgroundColor: langColor(t, mine).soft, borderColor: langColor(t, mine).main }]}>
              <T style={{ fontSize: 30, lineHeight: 38 }}>🏆</T>
              <View style={{ flex: 1 }}>
                <T v="head">{PEOPLE[ch.from].name} sent you a {CHALLENGE_NAMES[ch.game] || 'challenge'}{ch.game === 'hard' ? ' 🔥' : ''}</T>
                <T v="small">Beat {ch.scores?.[ch.from]?.score}/{ch.spec.length} in {LANGS[mine].name}</T>
              </View>
              <Icon name="chevron" size={18} color={t.muted} />
            </Press>
          ))}
          {recent.map((ch) => (
            <View key={ch.id} style={[styles.mode, { backgroundColor: t.card, borderColor: t.line, paddingVertical: 10 }]}>
              <T v="small" style={{ flex: 1 }}>{ch.from === me ? `Your challenge: ` : `${PEOPLE[ch.from].name}'s challenge: `}{line(ch)}</T>
            </View>
          ))}
        </View>
      ) : null}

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
