import { useEffect, useState } from 'react';
import { Alert, Platform, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme, F, S } from '../lib/theme';
import { useSession } from '../lib/session';
import { describeVoices } from '../lib/audio';
import { canUseFaceID } from '../lib/keychain';
import { PEOPLE, LANGS } from '../core/model';
import { T, Press, Button, Avatar, Card } from '../components/ui';
import * as haptics from '../lib/haptics';
import WeddingSheet from '../components/WeddingSheet';
import Icon from '../components/Icon';

export default function Settings() {
  const t = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { me, status, prefs, setSetting, lock, forgetPhone, importAgain, importing, sync, demo, shared } = useSession();
  const [dateOpen, setDateOpen] = useState(false);
  const [voices, setVoices] = useState(null);
  const [faceId, setFaceId] = useState(false);

  useEffect(() => {
    describeVoices().then(setVoices).catch(() => {});
    canUseFaceID().then(setFaceId);
  }, []);

  const confirm = (title, body, action, label) => {
    if (Platform.OS === 'web') return action();
    Alert.alert(title, body, [{ text: 'Cancel', style: 'cancel' }, { text: label, style: 'destructive', onPress: action }]);
  };

  const synced = status.syncedAt ? new Date(status.syncedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : null;

  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      <View style={[styles.bar, { paddingTop: Platform.OS === 'ios' ? 14 : insets.top + 8, borderBottomColor: t.line }]}>
        <View style={{ width: 60 }} />
        <T v="head">Settings</T>
        <Press onPress={() => router.back()} haptic={null} style={{ width: 60, alignItems: 'flex-end', paddingRight: 12 }}>
          <T v="strong" color={t.plum} style={{ fontFamily: F.heavy }}>Done</T>
        </Press>
      </View>
      <WeddingSheet open={dateOpen} onClose={() => setDateOpen(false)} />
      <ScrollView contentContainerStyle={{ padding: S.gutter, paddingBottom: insets.bottom + 40, gap: 14 }}>
        <Card style={styles.row}>
          <Avatar person={me} size={52} />
          <View style={{ flex: 1 }}>
            <T v="head">You're {PEOPLE[me].name} on this phone</T>
            <T v="small">Learning {LANGS[PEOPLE[me].learns].name} · teaching {LANGS[PEOPLE[me].native].name}</T>
          </View>
        </Card>

        <Card>
          <T v="tiny">Sync</T>
          <T v="strong" style={{ marginTop: 6 }}>
            {!status.online ? 'Offline. Your changes are saved on this phone.' : status.pending ? `Sending ${status.pending} change${status.pending > 1 ? 's' : ''}…` : 'Up to date ✓'}
          </T>
          <T v="small">{synced ? `Last synced at ${synced}. ` : ''}Changes from {PEOPLE[me === 'dhruv' ? 'sohini' : 'dhruv'].name} appear instantly while the app is open.</T>
          <Button small kind="ghost" title="Sync now" onPress={sync} style={{ alignSelf: 'flex-start', marginTop: 10 }} />
        </Card>

        <Press onPress={() => setDateOpen(true)} scale={0.98}>
          <Card style={styles.row}>
            <T style={{ fontSize: 26 }}>💍</T>
            <View style={{ flex: 1 }}>
              <T v="strong">Wedding date</T>
              <T v="small">{shared.weddingDate ? new Date(shared.weddingDate + 'T12:00').toLocaleDateString('en-US', { weekday: 'short', month: 'long', day: 'numeric', year: 'numeric' }) : 'Not set. Add it for a countdown on both phones.'}</T>
            </View>
            <Icon name="chevron" size={18} color={t.muted} />
          </Card>
        </Press>

        <Card style={{ gap: 14 }}>
          {faceId ? (
            <Toggle title="Face ID to open" sub="Your PIN key stays in this phone's Keychain either way" value={prefs.faceId} onChange={(v) => setSetting('faceId', v)} />
          ) : null}
          <Toggle title="Evening reminder" sub="8pm, if today's phrase isn't picked yet" value={prefs.reminders} onChange={(v) => setSetting('reminders', v)} />
        </Card>

        <Card>
          <T v="tiny">The phone's voice</T>
          {voices ? (
            <>
              <T v="body" style={{ marginTop: 6 }}><T v="strong">Gujarati:</T> {voices.gu}</T>
              <T v="body"><T v="strong">Bengali:</T> {voices.bn}</T>
            </>
          ) : <T v="small">Checking…</T>}
          <T v="small" style={{ marginTop: 6 }}>Your own recordings always play first. They're the real teachers.</T>
        </Card>

        {!demo ? (
          <Card>
            <T v="tiny">The old website</T>
            <T v="small" style={{ marginTop: 6 }}>Still there as a read-only backup. Added something there by mistake? Bring it over again; nothing is duplicated.</T>
            <Button small kind="ghost" icon="download" title={importing ? `${importing.step} ${importing.total > 1 ? `${importing.done}/${importing.total}` : ''}` : 'Import again'} onPress={importAgain} disabled={!!importing} style={{ alignSelf: 'flex-start', marginTop: 10 }} />
          </Card>
        ) : null}

        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button kind="ghost" icon="lock" title="Lock" style={{ flex: 1 }}
            onPress={() => confirm('Lock Mishti Vaat?', 'You\'ll need the PIN to open it again on this phone.', async () => { router.back(); await lock(); }, 'Lock')} />
          <Button kind="ghost" title="Forget phone" color={t.bad} style={{ flex: 1 }}
            onPress={() => confirm('Forget this phone?', 'Signs out and removes everything from this phone. Nothing is deleted for the two of you.', async () => { router.back(); await forgetPhone(); }, 'Forget')} />
        </View>

        <T v="small" style={{ textAlign: 'center', marginTop: 6, paddingHorizontal: 10 }}>
          Phrases, voices and photos are encrypted with AES-256 using your PIN before they leave this phone. The server only ever holds scrambled data.
        </T>
      </ScrollView>
    </View>
  );
}

function Toggle({ title, sub, value, onChange }) {
  const t = useTheme();
  return (
    <View style={styles.row}>
      <View style={{ flex: 1 }}>
        <T v="strong">{title}</T>
        <T v="small">{sub}</T>
      </View>
      <Switch value={value} onValueChange={(v) => { haptics.tap(); onChange(v); }} trackColor={{ true: t.plum }} />
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingBottom: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
});
