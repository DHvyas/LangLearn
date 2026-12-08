import { useLocalSearchParams } from 'expo-router';
import { Flash, Match, Quiz, Build, Listen } from '../../components/Games';

const GAMES = { flash: Flash, match: Match, quiz: Quiz, build: Build, listen: Listen };

export default function Game() {
  const { game, lang } = useLocalSearchParams();
  const G = GAMES[game] || Flash;
  return <G lang={lang === 'gu' ? 'gu' : 'bn'} />;
}
