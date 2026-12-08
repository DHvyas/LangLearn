import { Pressable, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Photo, IconButton } from '../components/ui';

export default function PhotoViewer() {
  const { path } = useLocalSearchParams();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  return (
    <Pressable style={styles.bg} onPress={() => router.back()}>
      <Photo path={path} style={styles.img} contentFit="contain" />
      <View style={[styles.close, { top: insets.top + 8 }]}>
        <IconButton name="x" onPress={() => router.back()} label="Close" />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bg: { flex: 1, backgroundColor: 'rgba(10,6,12,0.94)', justifyContent: 'center' },
  img: { width: '100%', height: '80%', backgroundColor: 'transparent' },
  close: { position: 'absolute', right: 16 },
});
