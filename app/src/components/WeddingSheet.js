// "When's the big day?" A bottom sheet with a calendar. Either of you can set it; it syncs to both phones.
import { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../lib/theme';
import { useSession } from '../lib/session';
import { toast } from '../lib/toast';
import { T, Button } from './ui';
import DatePicker from './DatePicker';

export default function WeddingSheet({ open, onClose }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { shared, setWeddingDate } = useSession();
  const [date, setDate] = useState(shared.weddingDate || null);
  useEffect(() => { if (open) setDate(shared.weddingDate || null); }, [open, shared.weddingDate]);
  const save = async (d) => {
    await setWeddingDate(d);
    onClose();
    toast(d ? 'Saved. The countdown is on both phones 💍' : 'Wedding date cleared');
  };
  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.scrim} onPress={onClose} />
      <View style={[styles.sheet, { backgroundColor: t.card, paddingBottom: insets.bottom + 16 }]}>
        <View style={[styles.grabber, { backgroundColor: t.line }]} />
        <T v="title" style={{ textAlign: 'center' }}>When's the big day? 💍</T>
        <T v="small" style={{ textAlign: 'center', marginTop: 4 }}>The countdown shows on both your phones.</T>
        <View style={{ marginTop: 12, alignItems: 'center' }}>
          <DatePicker value={date} onChange={setDate} />
        </View>
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
          {shared.weddingDate ? <Button kind="ghost" title="Clear" onPress={() => save(null)} style={{ flex: 1 }} wide /> : null}
          <Button title="Save" onPress={() => save(date)} disabled={!date} style={{ flex: 2 }} wide haptic="thud" />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' },
  sheet: { borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 20, paddingTop: 10 },
  grabber: { width: 40, height: 5, borderRadius: 3, alignSelf: 'center', marginBottom: 14 },
});
