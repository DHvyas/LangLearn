import { useLocalSearchParams } from 'expo-router';
import { Flash, Match, Quiz, Build, Listen } from '../../components/Games';

const TypeIt = (props) => <Quiz {...props} solo="type" />;
const GAMES = { flash: Flash, match: Match, quiz: Quiz, build: Build, listen: Listen, type: TypeIt };

export default function Game() {
  const { game, lang, challenge, style } = useLocalSearchParams();
  const G = GAMES[game] || Flash;
  // Remount when a challenge starts from the end of a quiz, so the game starts fresh.
  return <G key={`${game}.${challenge || ''}`} lang={lang === 'gu' ? 'gu' : 'bn'} challenge={challenge || undefined} style={style || undefined} />;
}
