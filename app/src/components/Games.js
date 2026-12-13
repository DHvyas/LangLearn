import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Dimensions, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme, F, S, langColor } from '../lib/theme';
import { useSession } from '../lib/session';
import { PEOPLE, LANGS } from '../core/model';
import { flashQueue, matchRound, quizRounds, buildRounds, buildPool, scrambleWords, builtRight, answerLength, listenRounds, challengeRounds, roundsFromSpec, hardRounds, typeRounds, typedRight, flashChallengeRounds, CHALLENGE_NAMES } from '../core/practice';
import { T, Press, Button, IconButton, PlayButton } from './ui';
import * as haptics from '../lib/haptics';

// ---------- frame ----------

function Shell({ title, lang, i, n, right, children }) {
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
        {right}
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

// The phrase in its own script, when it has one. Romanized spelling stays the main line.
function Script({ p, lang, style }) {
  const t = useTheme();
  const s = p?.[lang]?.script;
  return s ? <T v="title" color={t.muted} style={[{ textAlign: 'center', marginTop: 4 }, style]}>{s}</T> : null;
}

function Combo({ n, lang }) {
  const t = useTheme();
  const c = langColor(t, lang);
  const pop = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (n >= 2) { pop.setValue(1.35); Animated.spring(pop, { toValue: 1, useNativeDriver: true, friction: 4 }).start(); }
  }, [n, pop]);
  if (n < 2) return null;
  return (
    <Animated.View style={[styles.combo, { backgroundColor: c.soft, transform: [{ scale: pop }] }]}>
      <T v="tiny" color={c.strong}>🔥 {n} in a row</T>
    </Animated.View>
  );
}

function Clock({ from, best }) {
  const t = useTheme();
  const [, tick] = useState(0);
  useEffect(() => { const h = setInterval(() => tick((x) => x + 1), 250); return () => clearInterval(h); }, []);
  const secs = Math.floor((Date.now() - from) / 1000);
  const over = best && secs > best;
  return (
    <View style={{ alignItems: 'flex-end', minWidth: 54 }}>
      <T v="head" color={over ? t.bad : t.ink} style={{ fontVariant: ['tabular-nums'] }}>{secs}s</T>
      {best ? <T v="tiny" color={t.muted}>best {best}s</T> : null}
    </View>
  );
}

// Runs once when a game finishes and keeps what it returned (e.g. whether it was a new best).
function useFinish(finished, fn) {
  const [out, setOut] = useState(null);
  const ran = useRef(false);
  useEffect(() => {
    if (!finished) { ran.current = false; setOut(null); return; }
    if (ran.current) return;
    ran.current = true;
    Promise.resolve(fn()).then((v) => setOut(v ?? {}), () => setOut({}));
  }, [finished]); // eslint-disable-line react-hooks/exhaustive-deps
  return out;
}

const bestLine = (r, n) => (!r ? '' : r.best && r.prev != null ? `New best ever! (was ${r.prev}/${n})` : r.best ? '' : `Best ever: ${r.prev}/${n}`);

function Done({ lang, title, sub, again, extra, children }) {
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
      {extra ? <T v="strong" color={c.strong} style={{ textAlign: 'center', marginTop: 10 }}>{extra}</T> : null}
      <View style={{ flexDirection: 'row', gap: 10, marginTop: 28 }}>
        <Button kind="ghost" title="Done" onPress={() => router.back()} />
        {again ? <Button lang={lang} title="Play again" onPress={again} /> : null}
      </View>
      {children}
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
  const router = useRouter();
  const { phrases, prefs, grade, play, partner } = useSession();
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
            <Script p={p} lang={lang} />
            <T v="body" color={t.muted} style={{ marginTop: 6, textAlign: 'center' }}>{p.english}</T>
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 18, flexWrap: 'wrap', justifyContent: 'center' }}>
              <PlayButton p={p} lang={lang} />
              {partner ? <Button kind="ghost" small icon="mic" title={`Say it to ${PEOPLE[partner].name}`} haptic="bump"
                onPress={() => router.push({ pathname: '/record', params: { id: p.id, lang, kind: 'attempt' } })} /> : null}
            </View>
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
  const { phrases, play, recordBest, nudge, prefs } = useSession();
  const [round, restart] = useRestart();
  const game = useMemo(() => matchRound(phrases, lang), [round]); // eslint-disable-line react-hooks/exhaustive-deps
  const [done, setDone] = useState(new Set());
  const [sel, setSel] = useState({ L: null, R: null });
  const [wrong, setWrong] = useState(false);
  const [misses, setMisses] = useState(0);
  const [result, setResult] = useState(null);
  const [t0, setT0] = useState(Date.now());
  const c = langColor(t, lang);
  useEffect(() => { setDone(new Set()); setSel({ L: null, R: null }); setMisses(0); setResult(null); setT0(Date.now()); }, [game]);
  const best = prefs.best[`match.${lang}`];

  if (result) {
    const extra = result.best && result.prev ? `New best! ${result.prev - result.secs}s faster than before` : !result.best ? `Best ever: ${result.prev}s` : '';
    return <Done lang={lang} title={`${result.secs} seconds`} sub={misses ? `${misses} wrong guess${misses > 1 ? 'es' : ''} along the way` : 'Not a single mistake!'} extra={extra} again={restart} />;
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
      nudge(lang, next.L, true);
      if (d.size === game.items.length) {
        const secs = Math.round((Date.now() - t0) / 1000);
        const r = recordBest('match', lang, secs);
        setTimeout(() => setResult({ secs, ...r }), 600);
      }
    } else {
      nudge(lang, next.L, false);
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
    <Shell title="Match pairs" lang={lang} i={done.size} n={game.items.length} right={<Clock from={t0} best={best} />}>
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

// A challenge is a quiz with fixed questions: 'new' makes one to send, an id answers one you were sent.
export function Quiz({ lang, challenge, style: newStyle = 'quiz', solo }) {
  const t = useTheme();
  const router = useRouter();
  const { me, partner, phrases, shared, play, nudge, recordBest, sendChallenge, answerChallenge } = useSession();
  const [round, restart] = useRestart();
  const incoming = challenge && challenge !== 'new' ? shared.challenges.find((x) => x.id === challenge) : null;
  const style = challenge === 'new' ? newStyle : incoming?.game || 'quiz';
  const MAKE = { quiz: challengeRounds, hard: hardRounds, flash: flashChallengeRounds };
  const spec = useMemo(() => (challenge === 'new' ? (MAKE[style] || challengeRounds)(phrases) : incoming?.spec || null), [round, challenge, incoming?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const qs = useMemo(() => (spec ? roundsFromSpec(phrases, spec, lang) : solo === 'type' ? typeRounds(phrases, lang) : quizRounds(phrases, lang)), [spec, round]); // eslint-disable-line react-hooks/exhaustive-deps
  const [i, setI] = useState(0);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [picked, setPicked] = useState(null);
  const c = langColor(t, lang);
  useEffect(() => { setI(0); setScore(0); setStreak(0); setPicked(null); }, [qs]);
  const finished = qs.length > 0 && i >= qs.length;
  const result = useFinish(finished, async () => {
    if (challenge === 'new') return { sent: await sendChallenge(spec, score, style) };
    if (incoming) { await answerChallenge(incoming.id, score, qs.length); return {}; }
    return recordBest(`${solo || 'quiz'}${qs.length}`, lang, score, true);
  });

  if (challenge && challenge !== 'new' && !incoming) {
    return <Done lang={lang} title="This challenge has gone" sub="It may still be syncing. Try again in a moment." />;
  }
  if (finished) {
    const n = qs.length;
    if (challenge === 'new') {
      return <Done lang={lang} title={`${score} / ${n}, sent to ${PEOPLE[partner].name}!`}
        sub={`${PEOPLE[partner].name} gets the same ${n} phrases in ${LANGS[PEOPLE[partner].learns].name}. We'll let you know how it goes.`} />;
    }
    if (incoming) {
      const theirs = incoming.scores?.[incoming.from]?.score ?? 0;
      const who = PEOPLE[incoming.from].name;
      const title = score > theirs ? `You win! ${score} vs ${theirs}` : score === theirs ? `A tie! ${score} each` : `${who} wins this one, ${theirs} vs ${score}`;
      return <Done lang={lang} title={title} sub={score > theirs ? `${who} has been told 😏` : 'Send one back to even the score.'}>
        <Button kind="soft" lang={lang} title={`Challenge ${who} back`} style={{ marginTop: 12 }} onPress={() => router.replace({ pathname: '/play/[game]', params: { game: 'quiz', lang, challenge: 'new', style } })} />
      </Done>;
    }
    return (
      <Done lang={lang} title={`${score} / ${n} correct`} sub={score === n ? 'Perfect score!' : solo === 'type' ? 'Typing it from memory is the real test.' : 'Every round makes it stick.'} extra={bestLine(result, n)} again={restart}>
        {partner ? <Button kind="soft" lang={lang} icon="spark" title={`Challenge ${PEOPLE[partner].name}`} style={{ marginTop: 12 }}
          onPress={() => router.replace({ pathname: '/play/[game]', params: { game: 'quiz', lang, challenge: 'new' } })} /> : null}
      </Done>
    );
  }
  if (!qs.length) return <Done lang={lang} title="Not enough phrases yet" sub="Add a few more phrases in both languages first." />;
  const { p, reverse, options, mode } = qs[i];
  const voice = PEOPLE[LANGS[lang].teacher].name;
  const pick = (id) => {
    setPicked(id);
    const ok = id === p.id;
    if (ok) { setScore((s) => s + 1); setStreak((s) => s + 1); haptics.yay(); } else { setStreak(0); haptics.nope(); }
    nudge(lang, p.id, ok);
    play(p, lang);
  };
  const typed = (res, quiet) => {
    setPicked(res);
    const ok = res !== 'wrong';
    if (ok) { setScore((s) => s + 1); setStreak((s) => s + 1); haptics.yay(); } else { setStreak(0); haptics.nope(); }
    nudge(lang, p.id, ok);
    if (!quiet) play(p, lang);
  };
  const name = CHALLENGE_NAMES[style] || 'challenge';
  const kind = name[0].toUpperCase() + name.slice(1);
  const title = challenge === 'new' ? `${kind} for ${PEOPLE[partner].name}` : incoming ? `${PEOPLE[incoming.from].name}'s ${kind.toLowerCase()}` : solo === 'type' ? 'Type it' : 'Quick quiz';
  const next = picked ? <Button lang={lang} title={i === qs.length - 1 ? 'See results' : 'Next'} onPress={() => { setI(i + 1); setPicked(null); }} wide /> : null;
  if (mode === 'flash') {
    return (
      <Shell title={title} lang={lang} i={i} n={qs.length} right={<Combo n={streak} lang={lang} />}>
        <FlashRound key={i} p={p} lang={lang} onMark={(ok) => { typed(ok ? 'right' : 'wrong', true); setI(i + 1); setPicked(null); }} />
      </Shell>
    );
  }
  if (mode === 'type') {
    return (
      <Shell title={title} lang={lang} i={i} n={qs.length} right={<Combo n={streak} lang={lang} />}>
        <TypeRound key={i} p={p} lang={lang} result={picked} onCheck={typed} />
        {next}
      </Shell>
    );
  }
  if (mode === 'ear') {
    return (
      <Shell title={title} lang={lang} i={i} n={qs.length} right={<Combo n={streak} lang={lang} />}>
        <ScrollView contentContainerStyle={{ paddingTop: 24 }}>
          <T v="small" style={{ textAlign: 'center' }}>Just {voice}'s voice. What does it mean?</T>
          <AutoPlay key={i} p={p} lang={lang} />
          {picked ? <T v="display" color={c.strong} style={{ textAlign: 'center', marginTop: 14 }}>{p[lang].roman}</T> : null}
          {picked ? <Script p={p} lang={lang} /> : null}
          <Choices options={options} answer={p.id} picked={picked} label={(o) => o.english} onPick={pick} />
        </ScrollView>
        {next}
      </Shell>
    );
  }
  return (
    <Shell title={title} lang={lang} i={i} n={qs.length} right={<Combo n={streak} lang={lang} />}>
      <ScrollView contentContainerStyle={{ paddingTop: 24 }}>
        <T v="small" style={{ textAlign: 'center' }}>{reverse ? 'What does this mean?' : `How do you say it in ${LANGS[lang].name}?`}</T>
        <T v={reverse ? 'hero' : 'display'} color={reverse ? c.strong : t.ink} style={{ textAlign: 'center', marginTop: 8 }}>{reverse ? p[lang].roman : p.english}</T>
        {reverse ? <Script p={p} lang={lang} /> : null}
        {reverse ? <View style={{ alignSelf: 'center', marginTop: 12 }}><PlayButton p={p} lang={lang} /></View> : null}
        <Choices options={options} answer={p.id} picked={picked} label={(o) => (reverse ? o.english : o[lang].roman)} onPick={pick} />
        {picked && !reverse ? <Script p={p} lang={lang} style={{ marginTop: 12 }} /> : null}
      </ScrollView>
      {picked ? <Button lang={lang} title={i === qs.length - 1 ? 'See results' : 'Next'} onPress={() => { setI(i + 1); setPicked(null); }} wide /> : null}
    </Shell>
  );
}

// One flashcard: say it out loud, flip, mark yourself honestly.
function FlashRound({ p, lang, onMark }) {
  const t = useTheme();
  const c = langColor(t, lang);
  const { play } = useSession();
  const [open, setOpen] = useState(false);
  const flip = () => { if (!open) { setOpen(true); haptics.bump(); play(p, lang); } };
  return (
    <View style={{ flex: 1 }}>
      <Press onPress={flip} haptic={null} scale={0.98} style={{ flex: 1, marginTop: 16 }}>
        <View style={[styles.face, { position: 'relative', flex: 1, backgroundColor: open ? c.soft : t.card, borderColor: open ? c.main : t.line }]}>
          <T style={{ fontSize: 56, lineHeight: 66 }}>{p.emoji || '💬'}</T>
          <T v="display" style={{ textAlign: 'center', marginTop: 12 }}>{p.english}</T>
          {open ? (
            <>
              <T v="hero" color={c.strong} style={{ textAlign: 'center', marginTop: 18 }}>{p[lang].roman}</T>
              <Script p={p} lang={lang} />
              <View style={{ marginTop: 14 }}><PlayButton p={p} lang={lang} /></View>
            </>
          ) : <T v="small" style={{ marginTop: 16 }}>Say it out loud in {LANGS[lang].name}, then tap</T>}
        </View>
      </Press>
      <View style={styles.row3}>
        {open ? (
          <>
            <Button kind="ghost" title="Missed it" onPress={() => onMark(false)} style={{ flex: 1 }} haptic={null} />
            <Button lang={lang} title="Got it" onPress={() => onMark(true)} style={{ flex: 1 }} haptic={null} />
          </>
        ) : <Button lang={lang} title="Show answer" onPress={flip} style={{ flex: 1 }} haptic={null} />}
      </View>
    </View>
  );
}

function AutoPlay({ p, lang }) {
  const { play } = useSession();
  useEffect(() => { const h = setTimeout(() => play(p, lang), 300); return () => clearTimeout(h); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return <View style={{ alignSelf: 'center', marginTop: 16 }}><PlayButton p={p} lang={lang} big /></View>;
}

// See the English, type it from memory. Spelling is forgiving (che/chhe, bau/bahu), so only real slips count.
function TypeRound({ p, lang, result, onCheck }) {
  const t = useTheme();
  const c = langColor(t, lang);
  const [text, setText] = useState('');
  const check = () => { if (text.trim() && !result) onCheck(typedRight(text, p[lang].roman)); };
  const msg = { right: ['🎯', 'Got it!'], close: ['🤏', 'So close, that counts!'], wrong: ['💭', 'Not quite. Here it is:'] }[result];
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ paddingTop: 24 }} keyboardShouldPersistTaps="handled">
        <T v="small" style={{ textAlign: 'center' }}>Type it in {LANGS[lang].name}. Spell it however you like</T>
        <T v="display" style={{ textAlign: 'center', marginTop: 8 }}>{p.emoji ? `${p.emoji} ` : ''}{p.english}</T>
        <TextInput value={text} onChangeText={setText} editable={!result} autoFocus autoCorrect={false} autoCapitalize="none" spellCheck={false}
          returnKeyType="done" onSubmitEditing={check} placeholder={`In ${LANGS[lang].name}…`} placeholderTextColor={t.muted}
          style={[styles.typeIn, { color: c.strong, backgroundColor: result === 'wrong' ? t.bnSoft : result ? t.goodSoft : c.soft, borderColor: result === 'wrong' ? t.bad : result ? t.good : c.main }]} />
        {result ? (
          <View style={{ alignItems: 'center', marginTop: 16 }}>
            <T v="head">{msg[0]} {msg[1]}</T>
            <T v="hero" color={c.strong} style={{ textAlign: 'center', marginTop: 6 }}>{p[lang].roman}</T>
            <Script p={p} lang={lang} />
            <View style={{ marginTop: 10 }}><PlayButton p={p} lang={lang} /></View>
          </View>
        ) : <Button lang={lang} title="Check" onPress={check} disabled={!text.trim()} style={{ marginTop: 16 }} wide />}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

export function Listen({ lang }) {
  const t = useTheme();
  const { phrases, play, nudge, recordBest } = useSession();
  const [round, restart] = useRestart();
  const qs = useMemo(() => listenRounds(phrases, lang), [round]); // eslint-disable-line react-hooks/exhaustive-deps
  const [i, setI] = useState(0);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [picked, setPicked] = useState(null);
  const c = langColor(t, lang);
  useEffect(() => { setI(0); setScore(0); setStreak(0); setPicked(null); }, [qs]);
  const q = qs[i];
  useEffect(() => { if (q) setTimeout(() => play(q.p, lang), 300); }, [q?.p.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const result = useFinish(qs.length > 0 && !q, () => recordBest(`listen${qs.length}`, lang, score, true));
  const voice = PEOPLE[LANGS[lang].teacher].name;
  if (!q) return <Done lang={lang} title={`${score} / ${qs.length} by ear`} sub={`You're getting used to ${voice}'s voice.`} extra={bestLine(result, qs.length)} again={restart} />;
  const { p, options } = q;
  return (
    <Shell title="Listen & guess" lang={lang} i={i} n={qs.length} right={<Combo n={streak} lang={lang} />}>
      <ScrollView contentContainerStyle={{ paddingTop: 24, alignItems: 'stretch' }}>
        <T v="small" style={{ textAlign: 'center' }}>What did {voice} say?</T>
        <View style={{ alignSelf: 'center', marginTop: 16 }}><PlayButton p={p} lang={lang} big /></View>
        {picked ? <T v="display" color={c.strong} style={{ textAlign: 'center', marginTop: 14 }}>{p[lang].roman}</T> : null}
        {picked ? <Script p={p} lang={lang} /> : null}
        <Choices options={options} answer={p.id} picked={picked} label={(o) => o.english} onPick={(id) => {
          setPicked(id);
          const ok = id === p.id;
          if (ok) { setScore((s) => s + 1); setStreak((s) => s + 1); haptics.yay(); } else { setStreak(0); haptics.nope(); }
          nudge(lang, p.id, ok);
        }} />
      </ScrollView>
      {picked ? <Button lang={lang} title={i === qs.length - 1 ? 'See results' : 'Next'} onPress={() => { setI(i + 1); setPicked(null); }} wide /> : null}
    </Shell>
  );
}

// ---------- build it ----------

export function Build({ lang }) {
  const t = useTheme();
  const { phrases, play, nudge, recordBest } = useSession();
  const [round, restart] = useRestart();
  const rounds = useMemo(() => buildRounds(phrases, lang), [round]); // eslint-disable-line react-hooks/exhaustive-deps
  const others = useMemo(() => buildPool(phrases, lang).map((x) => x[lang].roman), [phrases, lang]);
  const [i, setI] = useState(0);
  const [tiles, setTiles] = useState([]);
  const [placed, setPlaced] = useState([]);
  const [state, setState] = useState('play');
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [firstTry, setFirstTry] = useState(true);
  const c = langColor(t, lang);

  useEffect(() => { setI(0); setScore(0); setStreak(0); }, [rounds]);
  useEffect(() => {
    const p = rounds[i];
    if (p) { setTiles(scrambleWords(p[lang].roman, Math.random, others.filter((r) => r !== p[lang].roman))); setPlaced([]); setState('play'); setFirstTry(true); }
  }, [rounds, i, lang]); // eslint-disable-line react-hooks/exhaustive-deps
  const result = useFinish(rounds.length > 0 && i >= rounds.length, () => recordBest(`build${rounds.length}`, lang, score, true));

  if (i >= rounds.length) return <Done lang={lang} title={`${score} of ${rounds.length} on the first try`} sub="Word order is the secret sauce of fluency." extra={bestLine(result, rounds.length)} again={restart} />;
  const p = rounds[i];
  const need = answerLength(p[lang].roman);

  const add = (tile) => {
    if (state !== 'play') return;
    haptics.tap();
    const next = [...placed, tile];
    setPlaced(next);
    if (next.length === need) {
      if (builtRight(next, p[lang].roman)) {
        setState('right');
        if (firstTry) { setScore((s) => s + 1); setStreak((s) => s + 1); }
        nudge(lang, p.id, firstTry);
        haptics.yay();
        play(p, lang);
      } else {
        setState('wrong');
        setFirstTry(false);
        setStreak(0);
        haptics.nope();
      }
    }
  };

  return (
    <Shell title="Build it" lang={lang} i={i} n={rounds.length} right={<Combo n={streak} lang={lang} />}>
      <View style={{ paddingTop: 24 }}>
        <T v="small" style={{ textAlign: 'center' }}>Build this in {LANGS[lang].name} · {need} words</T>
        <T v="display" style={{ textAlign: 'center', marginTop: 8 }}>{p.english}</T>
      </View>
      <View style={[styles.slots, { borderColor: state === 'right' ? t.good : state === 'wrong' ? t.bad : t.line, backgroundColor: state === 'right' ? t.goodSoft : state === 'wrong' ? t.bnSoft : t.card }]}>
        {placed.length ? placed.map((w) => (
          <Press key={w.k} onPress={() => state === 'play' && setPlaced(placed.filter((x) => x.k !== w.k))} style={[styles.word, { backgroundColor: c.soft, borderColor: c.main }]} scale={0.9}>
            <T v="strong" color={c.strong} style={{ fontFamily: F.displayBold }}>{w.w}</T>
          </Press>
        )) : <T v="small">Tap the words below. Some don't belong!</T>}
      </View>
      {state === 'right' ? <Script p={p} lang={lang} style={{ marginTop: 12 }} /> : null}
      <View style={styles.bank}>
        {tiles.filter((w) => !placed.includes(w)).map((w) => (
          <Press key={w.k} onPress={() => add(w)} haptic={null} disabled={state !== 'play'} style={[styles.word, { backgroundColor: t.card, borderColor: t.line, opacity: state === 'play' ? 1 : 0.4 }]} scale={0.9}>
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
            <Button kind="soft" lang={lang} title="Show me" onPress={() => { setPlaced(tiles.filter((w) => w.k >= 0).sort((a, b) => a.k - b.k)); setState('right'); nudge(lang, p.id, false); play(p, lang); }} style={{ flex: 1 }} />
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
  combo: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  typeIn: { marginTop: 22, borderWidth: 1.5, borderRadius: 16, paddingHorizontal: 16, minHeight: 60, fontFamily: F.displayBold, fontSize: 22, textAlign: 'center' },
});
