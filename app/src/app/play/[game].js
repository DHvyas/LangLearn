import { useLocalSearchParams } from 'expo-router';
import { Flash, Match, Quiz, Build, Listen } from '../../components/Games';

const GAMES = { flash: Flash, match: Match, quiz: Quiz, build: Build, listen: Listen };

export default function Game() {
  const { game, lang, challenge } = useLocalSearchParams();
  const G = GAMES[game] || Flash;
  // Remount when a challenge starts from the end of a quiz, so the game starts fresh.
  return <G key={`${game}.${challenge || ''}`} lang={lang === 'gu' ? 'gu' : 'bn'} challenge={challenge || undefined} />;
}
