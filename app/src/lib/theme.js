// Marigold for Gujarat (Dhruv), alta red for Bengal (Sohini), plum holding them together.
import { useColorScheme } from 'react-native';

const light = {
  dark: false,
  bg: '#FBF5EC',
  bg2: '#F3E8D8',
  card: '#FFFCF7',
  ink: '#2B1B2E',
  muted: '#7D6B74',
  line: '#EADCC8',
  gu: '#D98E0B',
  guStrong: '#B87405',
  guSoft: '#FCEBC4',
  bn: '#C8283D',
  bnStrong: '#A81B2F',
  bnSoft: '#FBDDE0',
  plum: '#5B2A63',
  plumSoft: '#EFE2F1',
  good: '#23885B',
  goodSoft: '#D8F1E4',
  bad: '#C8283D',
  onAccent: '#FFFFFF',
  shadow: 'rgba(91, 42, 99, 0.18)',
};

const dark = {
  dark: true,
  bg: '#160F19',
  bg2: '#20162A',
  card: '#241A2C',
  ink: '#F7EEE6',
  muted: '#B7A6B3',
  line: '#3A2C44',
  gu: '#F2B33D',
  guStrong: '#F7C766',
  guSoft: '#3B2B10',
  bn: '#F3586C',
  bnStrong: '#FF7C8D',
  bnSoft: '#3D1822',
  plum: '#D7A8E0',
  plumSoft: '#34233D',
  good: '#4CC48C',
  goodSoft: '#163527',
  bad: '#F3586C',
  onAccent: '#1A1019',
  shadow: 'rgba(0, 0, 0, 0.5)',
};

export function useTheme() {
  return useColorScheme() === 'dark' ? dark : light;
}

// Language colours: main, strong (for text), soft (backgrounds).
export const langColor = (t, lang) => ({ main: t[lang], strong: t[lang + 'Strong'], soft: t[lang + 'Soft'] });
export const personColor = (t, person) => langColor(t, person === 'dhruv' ? 'gu' : 'bn');

export const F = {
  display: 'Fraunces_600SemiBold',
  displayBold: 'Fraunces_700Bold',
  displayHeavy: 'Fraunces_800ExtraBold',
  body: 'PlusJakartaSans_400Regular',
  medium: 'PlusJakartaSans_500Medium',
  semibold: 'PlusJakartaSans_600SemiBold',
  bold: 'PlusJakartaSans_700Bold',
  heavy: 'PlusJakartaSans_800ExtraBold',
};

export const R = { card: 24, pill: 999, tile: 16 };
export const S = { gutter: 20 };
