// Native shell for the Kem Cho site. The site stays the single source of UI and data;
// this app adds what a Home Screen web app can't do on iPhone: a microphone permission
// that sticks, push notifications, a daily reminder, Face ID unlock and a widget.

import { useCallback, useEffect, useRef, useState } from 'react';
import { Linking, StyleSheet, useColorScheme, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { WebView } from 'react-native-webview';
import * as Notifications from 'expo-notifications';
import * as SecureStore from 'expo-secure-store';
import * as SplashScreen from 'expo-splash-screen';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import { ExtensionStorage } from '@bacons/apple-targets';

const SITE = 'https://dhvyas.github.io/LangLearn/';
const APP_GROUP = 'group.com.dhvyas.kemcho';
const REMINDER_HOUR = 20; // 8pm local time
const widgetStore = new ExtensionStorage(APP_GROUP);

SplashScreen.preventAutoHideAsync().catch(() => {});

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

// Small values the site keeps in the Keychain so a WebView storage purge can't log you out.
// The vault key itself is stored separately behind Face ID.
const SECURE_NAMES = ['token', 'me'];
const KEY_ITEM = 'vaultKey';
const HAS_KEY_ITEM = 'hasVaultKey';

async function readBoot() {
  const secure = {};
  for (const name of SECURE_NAMES) {
    try { secure[name] = await SecureStore.getItemAsync(name); } catch {}
  }
  let savedKey = null;
  if (await SecureStore.getItemAsync(HAS_KEY_ITEM).catch(() => null)) {
    try {
      savedKey = await SecureStore.getItemAsync(KEY_ITEM, { requireAuthentication: true, authenticationPrompt: 'Unlock Kem Cho' });
    } catch {
      // Face ID cancelled or unavailable: the site falls back to the PIN pad.
    }
  }
  return { app: 1, secure, savedKey, pushToken: null };
}

async function getPushToken() {
  if (!Device.isDevice) return null;
  const projectId = Constants.expoConfig?.extra?.eas?.projectId;
  if (!projectId) return null;
  let { status } = await Notifications.getPermissionsAsync();
  if (status !== 'granted') ({ status } = await Notifications.requestPermissionsAsync());
  if (status !== 'granted') return null;
  return (await Notifications.getExpoPushTokenAsync({ projectId })).data;
}

async function sendPush({ tokens, title, body }) {
  const to = (tokens || []).filter((t) => /^ExponentPushToken\[.+\]$/.test(t)).slice(0, 10);
  if (!to.length || !title) return;
  await fetch('https://exp.host/--/api/v2/push/send', {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify(to.map((t) => ({ to: t, title: String(title).slice(0, 120), body: String(body || '').slice(0, 240), sound: 'default' }))),
  });
}

// Reminders for the next week at 8pm, skipping today when today's phrase already exists.
// Re-planned every time the site reports today's state, so they stay in step.
async function planReminders({ hasToday, reminder }) {
  const { status } = await Notifications.getPermissionsAsync();
  if (status !== 'granted') return;
  await Notifications.cancelAllScheduledNotificationsAsync();
  const now = new Date();
  for (let d = 0; d < 7; d++) {
    const at = new Date(now.getFullYear(), now.getMonth(), now.getDate() + d, REMINDER_HOUR, 0, 0);
    if (at <= now || (d === 0 && hasToday)) continue;
    const first = d === 0 || (d === 1 && hasToday);
    await Notifications.scheduleNotificationAsync({
      content: {
        title: 'Kem cho? Kemon acho? 💌',
        body: first && reminder ? reminder : "Today's phrase is waiting for you two.",
        sound: 'default',
      },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at },
    });
  }
}

function updateWidget(m) {
  widgetStore.set('today', {
    english: String(m.english || ''),
    roman: String(m.roman || ''),
    lang: String(m.langName || ''),
    teacher: String(m.teacherName || ''),
    emoji: String(m.emoji || '💬'),
    streak: Number(m.streak || 0),
  });
  ExtensionStorage.reloadWidget();
}

export default function App() {
  const [boot, setBoot] = useState(null);
  const web = useRef(null);
  const bg = { backgroundColor: useColorScheme() === 'dark' ? '#160F19' : '#FBF5EC' };

  useEffect(() => {
    readBoot().then(setBoot).finally(() => SplashScreen.hideAsync().catch(() => {}));
  }, []);

  // Reloads re-inject `boot`, so it must follow what the site asks to keep or forget.
  const patchBoot = useCallback((patch) => setBoot((b) => ({ ...b, ...patch })), []);

  const tellSite = useCallback((patch) => {
    patchBoot(patch);
    web.current?.injectJavaScript(
      `window.__kcNative = Object.assign(window.__kcNative || {}, ${JSON.stringify(patch)}); window.dispatchEvent(new Event('kc-native')); true;`,
    );
  }, [patchBoot]);

  const onMessage = useCallback(async (e) => {
    if (!e.nativeEvent.url?.startsWith(SITE)) return;
    let m;
    try { m = JSON.parse(e.nativeEvent.data); } catch { return; }
    try {
      switch (m.type) {
        case 'ready': {
          // Asked only after unlock, so the permission prompt has context.
          const pushToken = await getPushToken().catch(() => null);
          if (pushToken) tellSite({ pushToken });
          break;
        }
        case 'save-key':
          await SecureStore.setItemAsync(KEY_ITEM, m.key, { requireAuthentication: true, authenticationPrompt: 'Unlock Kem Cho' });
          await SecureStore.setItemAsync(HAS_KEY_ITEM, '1');
          patchBoot({ savedKey: m.key });
          break;
        case 'forget-key':
          await SecureStore.deleteItemAsync(KEY_ITEM).catch(() => {});
          await SecureStore.deleteItemAsync(HAS_KEY_ITEM).catch(() => {});
          patchBoot({ savedKey: null });
          break;
        case 'secure-set':
          if (!SECURE_NAMES.includes(m.name)) break;
          if (m.value == null) await SecureStore.deleteItemAsync(m.name);
          else await SecureStore.setItemAsync(m.name, String(m.value));
          setBoot((b) => ({ ...b, secure: { ...b.secure, [m.name]: m.value ?? null } }));
          break;
        case 'push':
          await sendPush(m);
          break;
        case 'today':
          updateWidget(m);
          await planReminders(m);
          break;
      }
    } catch (err) {
      console.warn('bridge message failed', m.type, err);
    }
  }, [tellSite, patchBoot]);

  const onNavigate = useCallback((req) => {
    if (req.url.startsWith(SITE) || req.url.startsWith('about:') || req.url.startsWith('blob:')) return true;
    Linking.openURL(req.url).catch(() => {});
    return false;
  }, []);

  if (!boot) return <View style={[styles.root, bg]} />;

  return (
    <View style={[styles.root, bg]}>
      <StatusBar style="auto" />
      <WebView
        ref={web}
        source={{ uri: SITE }}
        style={[styles.root, bg]}
        injectedJavaScriptBeforeContentLoaded={`window.__kcNative = ${JSON.stringify(boot)}; true;`}
        onMessage={onMessage}
        onShouldStartLoadWithRequest={onNavigate}
        setSupportMultipleWindows={false}
        mediaCapturePermissionGrantType="grant"
        allowsInlineMediaPlayback
        mediaPlaybackRequiresUserAction={false}
        contentInsetAdjustmentBehavior="never"
        automaticallyAdjustContentInsets={false}
        allowsBackForwardNavigationGestures={false}
        bounces={false}
        textInteractionEnabled
        originWhitelist={['https://*', 'about:*', 'blob:*']}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
});
