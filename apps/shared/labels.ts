// Deutsche Bezeichnungen und Icon-Zuordnungen (UI-Schicht, nicht Teil der Spiellogik).
import type { JokerId, Phase, TrialKind } from '../../packages/contracts/index.js';
import type { IconName } from '../../packages/ui/index.js';

export const phaseLabel: Record<Phase, string> = {
  LOBBY: 'Lobby', INTRO: 'Intro', TEAM_INTRO: 'Teamvorstellung', WORLD_MAP: 'Weltkarte', ISLAND_INTRO: 'Inselintro',
  CHALLENGE_INTRO: 'Prüfungsvorstellung', CHALLENGE_ACTIVE: 'Prüfung läuft', CHALLENGE_RESULT: 'Prüfungsergebnis',
  TERRITORY_CAPTURE: 'Eroberung', REWARD: 'Belohnung', FINAL_UNLOCK: 'Finale freigeschaltet', TIEBREAK: 'Stechen',
  WINNER_REVEAL: 'Siegerehrung', GAME_OVER: 'Showende',
};

export const kindLabel: Record<TrialKind, string> = { quiz: 'Quiz', buzzer: 'Buzzer-Duell', estimate: 'Schätzfrage', challenge: 'Live-Challenge', vote: 'Mehrheitsfrage', custom: 'Eigenes Spiel' };
export const kindIcon: Record<TrialKind, IconName> = { quiz: 'scroll', buzzer: 'bolt', estimate: 'target', challenge: 'flag', vote: 'group', custom: 'star' };
export const kindHowTo: Record<TrialKind, string> = {
  quiz: 'Antwortet auf euren Smartphones. Die höhere Trefferquote gewinnt die Frage.',
  buzzer: 'Wer zuerst buzzert, antwortet. Bei falscher Antwort ist das andere Team dran.',
  estimate: 'Schätzt einzeln. Der Median eures Teams zählt – wer näher dran ist, gewinnt.',
  challenge: 'Live vor Ort. Die Spielleitung entscheidet über den Sieg.',
  vote: 'Stimmt geheim und ohne Absprache ab. Die Mehrheit im Raum gilt als richtig – das Team mit mehr Mehrheitsstimmen gewinnt die Frage.',
  custom: 'Ein eigenes Spiel – die Spielleitung erklärt die Regeln und wertet das Ergebnis.',
};

export const jokerIcon: Record<JokerId, IconName> = { time: 'hourglass', oracle: 'eye', second: 'refresh', double: 'crown' };
export const jokerRarity: Record<JokerId, 'rare' | 'epic' | 'uncommon' | 'legendary'> = { time: 'rare', oracle: 'epic', second: 'uncommon', double: 'legendary' };
export const jokerWhen: Record<JokerId, string> = {
  time: 'während einer laufenden Runde', oracle: 'während einer offenen Frage', second: 'direkt nach einer verlorenen Prüfung', double: 'vor Beginn einer Insel',
};

export const optionLetter = (index: number) => String.fromCharCode(65 + index);

export function formatNumber(value: number) {
  return value.toLocaleString('de-DE', { maximumFractionDigits: 2 });
}
export function pointsLabel(points: number) {
  return `${points} ${Math.abs(points) === 1 ? 'Inselpunkt' : 'Inselpunkte'}`;
}
