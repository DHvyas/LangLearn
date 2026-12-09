// The iPhone's own calendar, inline. value/onChange use 'YYYY-MM-DD'.
import DateTimePicker from '@react-native-community/datetimepicker';
import { localDate } from '../core/model';
import { useTheme } from '../lib/theme';

export default function DatePicker({ value, onChange }) {
  const t = useTheme();
  return (
    <DateTimePicker
      value={value ? new Date(value + 'T12:00') : new Date()}
      mode="date"
      display="inline"
      accentColor={t.plum}
      themeVariant={t.dark ? 'dark' : 'light'}
      onChange={(_, d) => { if (d) onChange(localDate(d)); }}
    />
  );
}
