// Push notifications between your two phones, the evening reminder and the home-screen widget.
// Pushes go through Expo's free push service; their text is short and never includes the PIN.
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import { ExtensionStorage } from '@bacons/apple-targets';
import { APP_GROUP, REMINDER_HOUR } from './config';

const widgetStore = new ExtensionStorage(APP_GROUP);

export function setupNotifications() {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
  });
  // Long-press (or swipe down) a notification to see these buttons.
  Notifications.setNotificationCategoryAsync('try', [
    { identifier: 'shabash', buttonTitle: 'Shabash 👏', options: { opensAppToForeground: true } },
    { identifier: 'listen', buttonTitle: 'Listen 🎧', options: { opensAppToForeground: true } },
  ]).catch(() => {});
  Notifications.setNotificationCategoryAsync('voice', [
    { identifier: 'listen', buttonTitle: 'Listen 🎧', options: { opensAppToForeground: true } },
  ]).catch(() => {});
}

export async function pushToken({ ask = true } = {}) {
  if (!Device.isDevice) return null;
  const projectId = Constants.expoConfig?.extra?.eas?.projectId;
  if (!projectId) return null;
  let { status } = await Notifications.getPermissionsAsync();
  if (status !== 'granted' && ask) ({ status } = await Notifications.requestPermissionsAsync());
  if (status !== 'granted') return null;
  return (await Notifications.getExpoPushTokenAsync({ projectId })).data;
}

export async function sendPush(tokens, { title, body, data = {}, category }) {
  const to = (tokens || []).filter((t) => /^ExponentPushToken\[.+\]$/.test(t)).slice(0, 10);
  if (!to.length || !title) return;
  await fetch('https://exp.host/--/api/v2/push/send', {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify(to.map((t) => ({
      to: t,
      title: String(title).slice(0, 120),
      body: String(body || '').slice(0, 240),
      sound: 'default',
      data,
      ...(category ? { categoryId: category } : {}),
    }))),
  });
}

// Taps on notifications (and their buttons), including the one that launched the app.
export function onNotificationAction(handler) {
  const seen = new Set();
  const handle = (r) => {
    if (!r) return;
    const id = r.notification.request.identifier + ':' + r.actionIdentifier;
    if (seen.has(id)) return;
    seen.add(id);
    handler({ action: r.actionIdentifier === Notifications.DEFAULT_ACTION_IDENTIFIER ? 'open' : r.actionIdentifier, data: r.notification.request.content.data || {} });
  };
  Notifications.getLastNotificationResponseAsync().then(handle).catch(() => {});
  const sub = Notifications.addNotificationResponseReceivedListener(handle);
  return () => sub.remove();
}

// Reminders for the next week, skipping today once today's phrase exists. Re-planned on every change.
let lastPlan = '';
export async function planReminders(feed, { enabled = true, hour = REMINDER_HOUR } = {}) {
  const plan = JSON.stringify([feed.day, feed.hasToday, feed.reminder, enabled, hour]);
  if (plan === lastPlan) return;
  lastPlan = plan;
  const { status } = await Notifications.getPermissionsAsync();
  if (status !== 'granted') return;
  await Notifications.cancelAllScheduledNotificationsAsync();
  if (!enabled) return;
  const now = new Date();
  for (let d = 0; d < 7; d++) {
    const at = new Date(now.getFullYear(), now.getMonth(), now.getDate() + d, hour, 0, 0);
    if (at <= now || (d === 0 && feed.hasToday)) continue;
    const first = d === 0 || (d === 1 && feed.hasToday);
    await Notifications.scheduleNotificationAsync({
      content: { title: 'Kem cho? Kemon acho? 💌', body: first ? feed.reminder : "Today's phrase is waiting for you two.", sound: 'default', data: { kind: 'reminder' } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at },
    });
  }
}

let lastWidget = '';
export function updateWidget(feed) {
  const data = {
    english: String(feed.english || ''),
    roman: String(feed.roman || ''),
    lang: String(feed.langName || ''),
    teacher: String(feed.teacherName || ''),
    emoji: String(feed.emoji || '💬'),
    streak: Number(feed.streak || 0),
  };
  const s = JSON.stringify(data);
  if (s === lastWidget) return;
  lastWidget = s;
  try {
    widgetStore.set('today', data);
    ExtensionStorage.reloadWidget();
  } catch {}
}
