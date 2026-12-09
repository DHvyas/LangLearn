// Web preview: the browser's date field.
import { createElement } from 'react';
import { useTheme, F } from '../lib/theme';

export default function DatePicker({ value, onChange }) {
  const t = useTheme();
  return createElement('input', {
    type: 'date',
    value: value || '',
    onChange: (e) => onChange(e.target.value || null),
    style: { fontFamily: F.semibold, fontSize: 18, padding: 12, borderRadius: 14, border: `1px solid ${t.line}`, background: t.bg, color: t.ink, colorScheme: t.dark ? 'dark' : 'light' },
  });
}
