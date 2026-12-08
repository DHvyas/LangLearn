import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Dimensions, ScrollView, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme, F, S, langColor } from '../lib/theme';
import { useSession } from '../lib/session';
import { PEOPLE, LANGS } from '../core/model';
import { flashQueue, matchRound, quizRounds, buildRounds, scrambleWords, builtRight, listenRounds } from '../core/practice';
import { T, Press, Button, IconButton, PlayButton } from './ui';
import * as haptics from '../lib/haptics';

// ---------- frame ----------

function Shell({ title, lang, i, n, children }) {
  const t = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const c = langColor(t, lang);
  const w = useRef(new Animated.Value(0)).current;
  useEffect(() => { Animated.spring(w, { toValue: n ? i / n : 0, useNativeDriver: false, bounciness: 4 }).start(); }, [i, n, w]);
  return (
    <View style={{ flex: 1, backgroundColor: t.bg, paddingTop: insets.top + 6, paddingBottom: insets.bottom + 12 }}>
      <View style={styles.head}>
        <IconButton name="x" onPress={() => router.back()} label="Close" />
        <View style={{ flex: 1 }}>
          <T v="tiny" color={c.strong}>{title} · {LANGS[lang].name}</T>
          <View style={[styles.prog, { backgroundColor: t.line }]}>
            <Animated.View style={{ height: 6, borderRadius: 3, backgroundColor: c.main, width: w.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }} />
          </View>
        </View>
      </View>
      <View style={{ flex: 1, paddingHorizontal: S.gutter }}>{children}</View>
    </View>
  );
}

function Burst() {
  const items = useMemo(() => Array.from({ length: 22 }, (_, k) => ({
    k, e: ['🎉', '✨', '💛', '❤️', '🌼', '🪔'][k % 6], x: Math.random() * Dimensions.get('window').width, d: 900 + Math.random() * 900, r: Math.random() * 360,
  })), []);
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => { Animated.timing(v, { toValue: 1, duration: 1800, useNativeDriver: true }).start(); }, [v]);
  const h = Dimensions.get('window').height;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {items.map((it) => (
        <Animated.Text key={it.k} style={{
          position: 'absolute', left: it.x, top: -40, fontSize: 24,
          opacity: v.interpolate({ inputRange: [0, 0.8, 1], outputRange: [1, 1, 0] }),
          transform: [
            { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, h * (it.d / 1800)] }) },
            { rotate: v.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${it.r}deg`] }) },
          ],
        }}>{it.e}</Animated.Text>
      ))}
    </View>
  );
}

function Done({ lang, title, sub, again }) {
  const t = useTheme();
  const router = useRouter();
  const { markPracticed } = useSession();
  const c = langColor(t, lang);
  useEffect(() => { markPracticed(); haptics.yay(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <View style={styles.done}>
      <Burst />
      <T style={{ fontSize: 64, lineHeight: 74 }}>🎉</T>
      <T v="hero" color={c.strong} style={{ marginTop: 6 }}>{LANGS[lang].cheer}</T>
      <T v="small">{LANGS[lang].cheer} means "{LANGS[lang].cheerMeaning}"</T>
      <T v="title" style={{ marginTop: 22, textAlign: 'center' }}>{title}</T>
      <T v="body" color={t.muted} style={{ textAlign: 'center', marginTop: 4 }}>{sub}</T>
      <View style={{ flexDirection: 'row', gap: 10, marginTop: 28 }}>
        <Button kind="ghost" title="Done" onPress={() => router.back()} />
        <Button lang={lang} title="Play again" onPress={again} />
      </View>
    </View>
  );
}

const useRestart = () => {
  const [round, setRound] = useState(0);
  return [round, () => setRound((r) => r + 1)];
};

// ---------- flashcards ----------

export function Flash({ lang }) {
  const t = useTheme();
  const { phrases, prefs, grade, play } = useSession();
  const [round, restart] = useRestart();
  const start = useMemo(() => flashQueue(phrases, lang, prefs.srs[lang]), [round]); // eslint-disable-line react-hooks/exhaustive-deps
  const [queue, setQueue] = useState(start.queue);
  const [i, setI] = useState(0);
  const [known, setKnown] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const flip = useRef(new Animated.Value(0)).current;
  const c = langColor(t, lang);
  useEffect(() => { setQueue(start.queue); setI(0); setKnown(0); setFlipped(false); flip.setValue(0); }, [start]); // eslint-disable-line react-hooks/exhaustive-deps

  if (i >= queue.length) {
    return <Done lang={lang} title={`${known} of ${start.queue.length} remembered`} sub={start.extra ? 'Extra practice, nothing was due today.' : 'Your cards are scheduled. Come back tomorrow!'} again={restart} />;
  }
  const p = queue[i];
  const turn = () => {
    if (flipped) return;
    setFlipped(true);
    haptics.bump();
    Animated.spring(flip, { toValue: 1, useNativeDriver: true, friction: 8, tension: 60 }).start();
    play(p, lang);
  };
  const answer = (delta) => {
    grade(lang, p.id, delta);
    if (delta < 0) {
      haptics.nope();
      if (queue.indexOf(p, i + 1) === -1) setQueue((q) => [...q, p]);
    } else { haptics.yay(); setKnown((k) => k + 1); }
    flip.setValue(0);
    setFlipped(false);
    setI((x) => x + 1);
  };
  const front = flip.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '180deg'] });
  const back = flip.interpolate({ inputRange: [0, 1], outputRange: ['180deg', '360deg'] });
  return (
    <Shell title="Flashcards" lang={lang} i={i} n={queue.length}>
      <Press onPress={turn} haptic={null} scale={0.98} style={{ flex: 1, marginTop: 16 }}>
        <View style={{ flex: 1 }}>
          <Animated.View style={[styles.face, { backgroundColor: t.card, borderColor: t.line, transform: [{ perspective: 1000 }, { rotateY: front }] }]}>
            <T style={{ fontSize: 56, lineHeight: 66 }}>{p.emoji || '💬'}</T>
            <T v="display" style={{ textAlign: 'center', marginTop: 12 }}>{p.english}</T>
            <T v="small" style={{ marginTop: 16 }}>Say it in {LANGS[lang].name}, then tap</T>
          </Animated.View>
          <Animated.View style={[styles.face, { backgroundColor: c.soft, borderColor: c.main, transform: [{ perspective: 1000 }, { rotateY: back }] }]}>
            <T v="hero" color={c.strong} style={{ textAlign: 'center' }}>{p[lang].roman}</T>
            <T v="body" color={t.muted} style={{ marginTop: 6, textAlign: 'center' }}>{p.english}</T>
            <View style={{ marginTop: 18 }}><PlayButton p={p} lang={lang} /></View>
            {p.note ? <T v="small" style={{ textAlign: 'center', marginTop: 14 }}>{p.note}</T> : null}
          </Animated.View>
        </View>
      </Press>
      <View style={styles.row3}>
        {flipped ? (
          <>
            <Button kind="ghost" title="Forgot" onPress={() => answer(-1)} style={{ flex: 1 }} haptic={null} />
            <Button lang={lang} title="Got it" onPress={() => answer(1)} style={{ flex: 1 }} haptic={null} />
            <Button kind="soft" lang={lang} title="Easy!" onPress={() => answer(2)} style={{ flex: 1 }} haptic={null} />
          </>
        ) : <Button lang={lang} title="Show answer" onPress={turn} style={{ flex: 1 }} haptic={null} />}
      </View>
    </Shell>
  );
}

// ---------- match pairs ----------

export function Match({ lang }) {
  const t = useTheme();
  const { phrases, play, recordBest } = useSession();
  const [round, restart] = useRestart();
  const game = useMemo(() => matchRound(phrases, lang), [round]); // eslint-disable-line react-hooks/exhaustive-deps
  const [done, setDone] = useState(new Set());
  const [sel, setSel] = useState({ L: null, R: null });
  const [wrong, setWrong] = useState(false);
  const [misses, setMisses] = useState(0);
  const [result, setResult] = useState(null);
  const t0 = useRef(Date.now());
  const c = langColor(t, lang);
  useEffect(() => { setDone(new Set()); setSel({ L: null, R: null }); setMisses(0); setResult(null); t0.current = Date.now(); }, [game]);

  if (result) {
    return <Done lang={lang} title={`${result.secs} seconds${result.best ? ' · new best!' : ''}`} sub={misses ? `${misses} wrong guess${misses > 1 ? 'es' : ''} along the way` : 'Not a single mistake!'} again={restart} />;
  }

  const pick = (side, id) => {
    if (wrong || done.has(id)) return;
    haptics.tap();
    const next = { ...sel, [side]: id };
    setSel(next);
    if (!next.L || !next.R) return;
    if (next.L === next.R) {
      const d = new Set(done).add(next.L);
      setDone(d);
      setSel({ L: null, R: null });
      haptics.yay();
      play(game.items.find((p) => p.id === next.L), lang);
      if (d.size === game.items.length) {
        const secs = Math.round((Date.now() - t0.current) / 1000);
        const best = recordBest('match', lang, secs);
        setTimeout(() => setResult({ secs, best }), 600);
      }
    } else {
      setMisses((m) => m + 1);
      setWrong(true);
      haptics.nope();
      setTimeout(() => { setSel({ L: null, R: null }); setWrong(false); }, 550);
    }
  };

  const tile = (p, side) => {
    const on = sel[side] === p.id, ok = done.has(p.id);
    const bg = ok ? t.goodSoft : on ? (wrong ? t.bnSoft : c.soft) : t.card;
    const border = ok ? t.good : on ? (wrong ? t.bad : c.main) : t.line;
    return (
      <Press key={p.id} onPress={() => pick(side, p.id)} haptic={null} scale={0.95} disabled={ok}
        style={[styles.tile, { backgroundColor: bg, borderColor: border, opacity: ok ? 0.55 : 1 }]}>
        <T v={side === 'R' ? 'strong' : 'body'} color={side === 'R' ? c.strong : t.ink} style={{ textAlign: 'center', fontFamily: side === 'R' ? F.displayBold : F.medium }}>
          {side === 'L' ? p.english : p[lang].roman}
        </T>
      </Press>
    );
  };

  return (
    <Shell title="Match pairs" lang={lang} i={done.size} n={game.items.length}>
      <T v="small" style={{ textAlign: 'center', marginVertical: 14 }}>Tap an English phrase, then its {LANGS[lang].name} twin</T>
      <View style={{ flexDirection: 'row', gap: 10, flex: 1 }}>
        <View style={{ flex: 1, gap: 10 }}>{game.left.map((p) => tile(p, 'L'))}</View>
        <View style={{ flex: 1, gap: 10 }}>{game.right.map((p) => tile(p, 'R'))}</View>
      </View>
    </Shell>
  );
}

// ---------- quiz & listen share the multiple-choice layout ----------

function Choices({ options, answer, picked, label, onPick }) {
  const t = useTheme();
  return (
    <View style={{ gap: 10, marginTop: 20 }}>
      {options.map((o) => {
        const state = !picked ? null : o.id === answer ? 'right' : o.id === picked ? 'wrong' : 'dim';
        return (
          <Press key={o.id} onPress={() => { if (!picked) onPick(o.id); }} haptic={null} scale={picked ? 1 : 0.97}
            style={[styles.opt, {
              backgroundColor: state === 'right' ? t.goodSoft : state === 'wrong' ? t.bnSoft : t.card,
              borderColor: state === 'right' ? t.good : state === 'wrong' ? t.bad : t.line,
              opacity: state === 'dim' ? 0.45 : 1,
            }]}>
            <T v="strong" style={{ textAlign: 'center' }}>{label(o)}</T>
          </Press>
        );
      })}
    </View>
  );
}

export function Quiz({ lang }) {
  const t = useTheme();
  const { phrases, play } = useSession();
  const [round, restart] = useRestart();
  const qs = useMemo(() => quizRounds(phrases, lang), [round]); // eslint-disable-line react-hooks/exhaustive-deps
  const [i, setI] = useState(0);
  const [score, setScore] = useState(0);
  const [picked, setPicked] = useState(null);
  const c = langColor(t, lang);
  useEffect(() => { setI(0); setScore(0); setPicked(null); }, [qs]);
  if (i >= qs.length) return <Done lang={lang} title={`${score} / ${qs.length} correct`} sub={score === qs.length ? 'Perfect score!' : 'Every round makes it stick.'} again={restart} />;
  const { p, reverse, options } = qs[i];
  const pick = (id) => {
    setPicked(id);
    if (id === p.id) { setScore((s) => s + 1); haptics.yay(); } else haptics.nope();
    play(p, lang);
  };
  return (
    <Shell title="Quick quiz" lang={lang} i={i} n={qs.length}>
      <ScrollView contentContainerStyle={{ paddingTop: 24 }}>
        <T v="small" style={{ textAlign: 'center' }}>{reverse ? 'What does this mean?' : `How do you say it in ${LANGS[lang].name}?`}</T>
        <T v={reverse ? 'hero' : 'display'} color={reverse ? c.strong : t.ink} style={{ textAlign: 'center', marginTop: 8 }}>{reverse ? p[lang].roman : p.english}</T>
        {reverse ? <View style={{ alignSelf: 'center', marginTop: 12 }}><PlayButton p={p} lang={lang} /></View> : null}
        <Choices options={options} answer={p.id} picked={picked} label={(o) => (reverse ? o.english : o[lang].roman)} onPick={pick} />
      </ScrollView>
      {picked ? <Button lang={lang} title={i === qs.length - 1 ? 'See results' : 'Next'} onPress={() => { setI(i + 1); setPicked(null); }} wide /> : null}
    </Shell>
  );
}

export function Listen({ lang }) {
  const t = useTheme();
  const { phrases, play } = useSession();
  const [round, restart] = useRestart();
  const qs = useMemo(() => listenRounds(phrases, lang), [round]); // eslint-disable-line react-hooks/exhaustive-deps
  const [i, setI] = useState(0);
  const [score, setScore] = useState(0);
  const [picked, setPicked] = useState(null);
  const c = langColor(t, lang);
  useEffect(() => { setI(0); setScore(0); setPicked(null); }, [qs]);
  const q = qs[i];
  useEffect(() => { if (q) setTimeout(() => play(q.p, lang), 300); }, [q?.p.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!q) return <Done lang={lang} title={`${score} / ${qs.length} by ear`} sub="Your ear is getting sharper." again={restart} />;
  const { p, options } = q;
  const voice = p.audio?.[lang] ? PEOPLE[LANGS[lang].teacher].name : null;
  return (
    <Shell title="Listen & guess" lang={lang} i={i} n={qs.length}>
      <ScrollView contentContainerStyle={{ paddingTop: 24, alignItems: 'stretch' }}>
        <T v="small" style={{ textAlign: 'center' }}>{voice ? `What did ${voice} say?` : 'What did you hear?'}</T>
        <View style={{ alignSelf: 'center', marginTop: 16 }}><PlayButton p={p} lang={lang} big /></View>
        {picked ? <T v="display" color={c.strong} style={{ textAlign: 'center', marginTop: 14 }}>{p[lang].roman}</T> : null}
        <Choices options={options} answer={p.id} picked={picked} label={(o) => o.english} onPick={(id) => {
          setPicked(id);
          if (id === p.id) { setScore((s) => s + 1); haptics.yay(); } else haptics.nope();
        }} />
      </ScrollView>
      {picked ? <Button lang={lang} title={i === qs.length - 1 ? 'See results' : 'Next'} onPress={() => { setI(i + 1); setPicked(null); }} wide /> : null}
    </Shell>
  );
}

// ---------- build it ----------

export function Build({ lang }) {
  const t = useTheme();
  const { phrases, play } = useSession();
  const [round, restart] = useRestart();
  const rounds = useMemo(() => buildRounds(phrases, lang), [round]); // eslint-disable-line react-hooks/exhaustive-deps
  const [i, setI] = useState(0);
  const [tiles, setTiles] = useState([]);
  const [placed, setPlaced] = useState([]);
  const [state, setState] = useState('play');
  const [score, setScore] = useState(0);
  const [firstTry, setFirstTry] = useState(true);
  const c = langColor(t, lang);

  useEffect(() => { setI(0); setScore(0); }, [rounds]);
  useEffect(() => {
    if (rounds[i]) { setTiles(scrambleWords(rounds[i][lang].roman)); setPlaced([]); setState('play'); setFirstTry(true); }
  }, [rounds, i, lang]);

  if (i >= rounds.length) return <Done lang={lang} title={`${score} of ${rounds.length} on the first try`} sub="Word order is the secret sauce of fluency." again={restart} />;
  const p = rounds[i];

  const add = (tile) => {
    if (state !== 'play') return;
    haptics.tap();
    const next = [...placed, tile];
    setPlaced(next);
    if (next.length === tiles.length) {
      if (builtRight(next, p[lang].roman)) {
        setState('right');
        if (firstTry) setScore((s) => s + 1);
        haptics.yay();
        play(p, lang);
      } else {
        setState('wrong');
        setFirstTry(false);
        haptics.nope();
      }
    }
  };

  return (
    <Shell title="Build it" lang={lang} i={i} n={rounds.length}>
      <View style={{ paddingTop: 24 }}>
        <T v="small" style={{ textAlign: 'center' }}>Build this in {LANGS[lang].name}</T>
        <T v="display" style={{ textAlign: 'center', marginTop: 8 }}>{p.english}</T>
      </View>
      <View style={[styles.slots, { borderColor: state === 'right' ? t.good : state === 'wrong' ? t.bad : t.line, backgroundColor: state === 'right' ? t.goodSoft : state === 'wrong' ? t.bnSoft : t.card }]}>
        {placed.length ? placed.map((w) => (
          <Press key={w.k} onPress={() => state === 'play' && setPlaced(placed.filter((x) => x.k !== w.k))} style={[styles.word, { backgroundColor: c.soft, borderColor: c.main }]} scale={0.9}>
            <T v="strong" color={c.strong} style={{ fontFamily: F.displayBold }}>{w.w}</T>
          </Press>
        )) : <T v="small">Tap the words below</T>}
      </View>
      <View style={styles.bank}>
        {tiles.filter((w) => !placed.includes(w)).map((w) => (
          <Press key={w.k} onPress={() => add(w)} haptic={null} style={[styles.word, { backgroundColor: t.card, borderColor: t.line }]} scale={0.9}>
            <T v="strong" style={{ fontFamily: F.displayBold }}>{w.w}</T>
          </Press>
        ))}
      </View>
      <View style={{ flex: 1 }} />
      <View style={styles.row3}>
        {state === 'right' ? <Button lang={lang} title="Next" onPress={() => setI(i + 1)} style={{ flex: 1 }} /> : null}
        {state === 'wrong' ? (
          <>
            <Button kind="ghost" title="Try again" onPress={() => { setPlaced([]); setState('play'); }} style={{ flex: 1 }} />
            <Button kind="soft" lang={lang} title="Show me" onPress={() => { setPlaced([...tiles].sort((a, b) => a.k - b.k)); setState('right'); play(p, lang); }} style={{ flex: 1 }} />
          </>
        ) : null}
      </View>
    </Shell>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: S.gutter, paddingBottom: 6 },
  prog: { height: 6, borderRadius: 3, marginTop: 6, overflow: 'hidden' },
  face: { ...StyleSheet.absoluteFillObject, borderRadius: 28, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', padding: 28, backfaceVisibility: 'hidden' },
  row3: { flexDirection: 'row', gap: 8, marginTop: 16 },
  done: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28 },
  tile: { flex: 1, minHeight: 58, borderRadius: 16, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', padding: 10 },
  opt: { minHeight: 56, borderRadius: 16, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', padding: 14 },
  slots: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, minHeight: 90, borderRadius: 20, borderWidth: 1.5, borderStyle: 'dashed', padding: 12, marginTop: 24, alignItems: 'center', justifyContent: 'center' },
  bank: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center', marginTop: 20 },
  word: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 14, borderWidth: 1.5 },
});
