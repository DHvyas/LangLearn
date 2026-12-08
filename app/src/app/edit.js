import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Switch, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme, F, S, langColor } from '../lib/theme';
import { useSession } from '../lib/session';
import { PEOPLE, LANGS, EMOJIS, today } from '../core/model';
import { T, Press, Avatar } from '../components/ui';
import { toast } from '../lib/toast';
import * as haptics from '../lib/haptics';

export default function Edit() {
  const t = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams();
  const { byId, me, partner, phrases, addPhrase, editPhrase } = useSession();
  const p = id ? byId(id) : null;
  const noToday = !phrases.some((x) => x.date === today());

  const [english, setEnglish] = useState(p?.english || '');
  const [emoji, setEmoji] = useState(p?.emoji || '💬');
  const [roman, setRoman] = useState({ gu: p?.gu?.roman || '', bn: p?.bn?.roman || '' });
  const [script, setScript] = useState({ gu: p?.gu?.script || '', bn: p?.bn?.script || '' });
  const [note, setNote] = useState(p?.note || '');
  const [isToday, setIsToday] = useState(!p && noToday);
  const [showScript, setShowScript] = useState(!!(p?.gu?.script || p?.bn?.script));
  const [saving, setSaving] = useState(false);

  const native = PEOPLE[me].native, learns = PEOPLE[me].learns;
  const canSave = english.trim() && (roman.gu.trim() || roman.bn.trim());

  const save = async () => {
    if (!english.trim()) return toast('What do you want to say, in English?');
    if (!roman.gu.trim() && !roman.bn.trim()) return toast('Add at least one language');
    setSaving(true);
    const entry = (lang) => (roman[lang].trim() ? { roman: roman[lang].trim(), ...(script[lang].trim() ? { script: script[lang].trim() } : {}) } : null);
    const fields = { english: english.trim(), emoji, note: note.trim(), gu: entry('gu'), bn: entry('bn') };
    try {
      if (p) {
        await editPhrase(p.id, fields);
        toast('Saved ✓');
        router.back();
      } else {
        const newId = await addPhrase(fields, { isToday });
        toast('Added! 💌');
        router.replace({ pathname: '/phrase/[id]', params: { id: newId } });
      }
    } catch (e) {
      setSaving(false);
      toast(`Couldn't save: ${e.message}`, { ms: 4000 });
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: t.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={[styles.bar, { paddingTop: Platform.OS === 'ios' ? 14 : insets.top + 8, borderBottomColor: t.line }]}>
        <Press onPress={() => router.back()} haptic={null} style={styles.barBtn}><T v="strong" color={t.muted}>Cancel</T></Press>
        <T v="head">{p ? 'Edit phrase' : noToday ? "Today's phrase" : 'New phrase'}</T>
        <Press onPress={save} disabled={!canSave || saving} haptic={null} style={styles.barBtn}>
          <T v="strong" color={t.plum} style={{ fontFamily: F.heavy }}>{p ? 'Save' : 'Add'}</T>
        </Press>
      </View>
      <ScrollView contentContainerStyle={{ padding: S.gutter, paddingBottom: insets.bottom + 40 }} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive">
        <View style={styles.field}>
          <T v="strong">In English</T>
          <TextInput
            value={english}
            onChangeText={setEnglish}
            placeholder="What do you want to say?"
            placeholderTextColor={t.muted}
            autoFocus={!p}
            style={[styles.input, styles.big, { color: t.ink, backgroundColor: t.card, borderColor: t.line }]}
          />
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingVertical: 4 }} keyboardShouldPersistTaps="handled">
          {EMOJIS.map((e) => (
            <Press key={e} onPress={() => setEmoji(e)} scale={0.85} style={[styles.emoji, { backgroundColor: e === emoji ? t.plumSoft : t.card, borderColor: e === emoji ? t.plum : t.line }]}>
              <T style={{ fontSize: 22 }}>{e}</T>
            </Press>
          ))}
        </ScrollView>

        <LangField lang={native} me={me} value={roman[native]} onChange={(v) => setRoman((r) => ({ ...r, [native]: v }))} />
        <LangField lang={learns} me={me} value={roman[learns]} onChange={(v) => setRoman((r) => ({ ...r, [learns]: v }))} />

        <View style={styles.field}>
          <View style={styles.labelRow}>
            <T v="strong">A little note</T>
            <T v="small">optional · usage, story, inside joke</T>
          </View>
          <TextInput
            value={note}
            onChangeText={setNote}
            placeholder="e.g. Ma says this every time I call"
            placeholderTextColor={t.muted}
            multiline
            style={[styles.input, { color: t.ink, backgroundColor: t.card, borderColor: t.line, minHeight: 70, paddingTop: 12 }]}
          />
        </View>

        <Press onPress={() => setShowScript((s) => !s)} haptic={null} style={{ marginTop: 18 }}>
          <T v="strong" color={t.plum}>{showScript ? '▾' : '▸'} Native script for the phone's voice</T>
          <T v="small">Optional. Helps the built-in voice pronounce it. Never shown on cards.</T>
        </Press>
        {showScript ? (
          <View>
            {['gu', 'bn'].map((lang) => (
              <View key={lang} style={styles.field}>
                <T v="small">{LANGS[lang].name} script</T>
                <TextInput
                  value={script[lang]}
                  onChangeText={(v) => setScript((s) => ({ ...s, [lang]: v }))}
                  placeholder={LANGS[lang].scriptExample}
                  placeholderTextColor={t.muted}
                  style={[styles.input, { color: t.ink, backgroundColor: t.card, borderColor: t.line }]}
                />
              </View>
            ))}
          </View>
        ) : null}

        {!p ? (
          <View style={[styles.toggle, { backgroundColor: t.card, borderColor: t.line }]}>
            <View style={{ flex: 1 }}>
              <T v="strong">Make this today's phrase</T>
              <T v="small">{PEOPLE[partner].name} gets a notification</T>
            </View>
            <Switch value={isToday} onValueChange={(v) => { haptics.tap(); setIsToday(v); }} trackColor={{ true: t.plum }} />
          </View>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function LangField({ lang, me, value, onChange }) {
  const t = useTheme();
  const teacher = LANGS[lang].teacher;
  const isMine = teacher === me;
  const c = langColor(t, lang);
  return (
    <View style={styles.field}>
      <View style={styles.labelRow}>
        <Avatar person={teacher} size={22} ring={false} />
        <T v="strong" color={c.strong}>{LANGS[lang].name}</T>
        <T v="small">{isMine ? 'your language' : `${PEOPLE[teacher].name}'s language`}</T>
      </View>
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={isMine ? `e.g. ${LANGS[lang].example}` : `Leave blank and ${PEOPLE[teacher].name} fills it in`}
        placeholderTextColor={t.muted}
        autoCapitalize="sentences"
        autoCorrect={false}
        style={[styles.input, styles.big, { color: c.strong, backgroundColor: c.soft, borderColor: c.main }]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 8, paddingBottom: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  barBtn: { paddingHorizontal: 12, paddingVertical: 6 },
  field: { marginTop: 18, gap: 8 },
  labelRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  input: { borderWidth: 1.5, borderRadius: 14, paddingHorizontal: 14, minHeight: 48, fontFamily: F.medium, fontSize: 16 },
  big: { fontFamily: F.displayBold, fontSize: 20, minHeight: 54 },
  emoji: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5 },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, marginTop: 22 },
});
