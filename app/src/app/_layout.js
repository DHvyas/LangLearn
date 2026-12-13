import { useEffect } from 'react';
import { View } from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useFonts } from 'expo-font';
import { Fraunces_600SemiBold, Fraunces_700Bold, Fraunces_800ExtraBold } from '@expo-google-fonts/fraunces';
import {
  PlusJakartaSans_400Regular, PlusJakartaSans_500Medium, PlusJakartaSans_600SemiBold, PlusJakartaSans_700Bold, PlusJakartaSans_800ExtraBold,
} from '@expo-google-fonts/plus-jakarta-sans';

import { SessionProvider, useSession } from '../lib/session';
import { useTheme } from '../lib/theme';
import { WebKitHelper } from '../lib/webkit';
import { ToastHost } from '../components/ui';
import Onboarding from '../components/Onboarding';

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function Root() {
  const [fonts] = useFonts({
    Fraunces_600SemiBold, Fraunces_700Bold, Fraunces_800ExtraBold,
    PlusJakartaSans_400Regular, PlusJakartaSans_500Medium, PlusJakartaSans_600SemiBold, PlusJakartaSans_700Bold, PlusJakartaSans_800ExtraBold,
  });
  const router = useRouter();
  const t = useTheme();
  if (!fonts) return <View style={{ flex: 1, backgroundColor: t.bg }} />;
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: t.bg }}>
      <SafeAreaProvider>
        <SessionProvider onOpen={(id, params) => params?.route ? router.push(params.route) : router.push({ pathname: '/phrase/[id]', params: { id, ...(params?.play ? { play: params.play } : {}) } })}>
          <StatusBar style="auto" />
          <Gate />
          <WebKitHelper />
          <ToastHost />
        </SessionProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

function Gate() {
  const { phase } = useSession();
  const t = useTheme();
  useEffect(() => {
    if (phase !== 'loading') SplashScreen.hideAsync().catch(() => {});
  }, [phase]);
  if (phase === 'loading') return <View style={{ flex: 1, backgroundColor: t.bg }} />;
  if (phase !== 'ready') return <Onboarding />;
  const sheet = (detents) => ({
    presentation: 'formSheet',
    sheetAllowedDetents: detents,
    sheetGrabberVisible: true,
    sheetCornerRadius: 28,
    contentStyle: { backgroundColor: t.bg },
  });
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: t.bg } }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="phrase/[id]" options={sheet([0.75, 1])} />
      <Stack.Screen name="record" options={sheet([0.7])} />
      <Stack.Screen name="edit" options={{ presentation: 'modal' }} />
      <Stack.Screen name="settings" options={{ presentation: 'modal' }} />
      <Stack.Screen name="pack" options={{ presentation: 'modal' }} />
      <Stack.Screen name="play/[game]" options={{ presentation: 'fullScreenModal', gestureEnabled: false }} />
      <Stack.Screen name="photo" options={{ presentation: 'transparentModal', animation: 'fade' }} />
    </Stack>
  );
}
