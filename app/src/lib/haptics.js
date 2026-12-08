import { Platform } from 'react-native';
import * as Haptics from 'expo-haptics';

const ok = Platform.OS === 'ios';
export const tap = () => ok && Haptics.selectionAsync().catch(() => {});
export const bump = () => ok && Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
export const thud = () => ok && Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
export const yay = () => ok && Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
export const nope = () => ok && Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
