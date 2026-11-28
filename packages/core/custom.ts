// Engine-Logik „Eigenes Spiel“: Rundenende, Spielende, Gewinnerermittlung, Stechen-Regeln, Joker-Kompatibilität.
// Reine Funktionen über dem Spielzustand; aufgerufen aus engine.ts (ein gemeinsamer Reducer, keine zweite Engine).
import type { CustomGame, CustomRuntime, JokerId, TeamId, WinnerRule } from '../contracts/index.js';

type Values = Partial<Record<TeamId, number>>;

/** Eindeutiger Spitzenreiter oder null bei Gleichstand / keinen Werten. */
export function leader(values: Values, ids: TeamId[], lower = false): TeamId | null {
  let best: TeamId | null = null, bestValue = 0, shared = false;
  for (const id of ids) {
    const value = values[id];
    if (value === undefined || Number.isNaN(value)) continue;
    if (best === null || (lower ? value < bestValue : value > bestValue)) { best = id; bestValue = value; shared = false; }
    else if (value === bestValue) shared = true;
  }
  return shared ? null : best;
}

/** Wertet eine Gewinnerregel aus. `manual` liefert immer null (Regie entscheidet). */
export function ruleWinner(rule: WinnerRule, game: CustomGame, scores: Values, runtime: CustomRuntime, ids: TeamId[]): TeamId | null {
  const active = ids.filter(id => !runtime.eliminated.includes(id));
  switch (rule) {
    case 'highest': case 'slowest': case 'vote': return leader(scores, active);
    case 'lowest': case 'fastest': case 'fewestErrors': case 'placement': return leader(scores, active, true);
    case 'mostRounds': return leader(Object.fromEntries(active.map(id => [id, runtime.roundWins[id] ?? 0])), active);
    case 'target': {
      const reached = active.filter(id => (scores[id] ?? 0) >= (game.flow.target ?? Infinity));
      return reached.length === 1 ? reached[0] : reached.length > 1 ? leader(scores, reached) : null;
    }
    case 'manual': return null;
  }
}

/** Primärregel, bei Gleichstand optional Zweitkriterium. */
export function customWinner(game: CustomGame, scores: Values, runtime: CustomRuntime, ids: TeamId[]): TeamId | null {
  if (game.flow.model === 'elimination') {
    const left = ids.filter(id => !runtime.eliminated.includes(id));
    if (left.length === 1) return left[0];
  }
  const primary = ruleWinner(game.winner.rule, game, scores, runtime, ids);
  if (primary || !game.winner.secondary) return primary;
  return ruleWinner(game.winner.secondary, game, scores, runtime, ids);
}

/** Gespielte (abgeschlossene) Runden. */
export const roundsPlayed = (runtime: CustomRuntime, stage: string) => runtime.round - (stage === 'revealed' ? 0 : 1);

/** Ist das Spiel nach dem Ablaufmodell zu Ende? (Grundlage für „Nächste Runde“ vs. „Spiel auswerten“.) */
export function customComplete(game: CustomGame, scores: Values, runtime: CustomRuntime, stage: string, ids: TeamId[]): boolean {
  const played = roundsPlayed(runtime, stage);
  if (stage !== 'revealed') return false;
  if (runtime.extra) return true;
  const active = ids.filter(id => !runtime.eliminated.includes(id));
  switch (game.flow.model) {
    case 'single': return played >= 1;
    case 'rounds': case 'alternating': return played >= game.flow.rounds;
    case 'bestOf': {
      const needed = Math.floor(game.flow.rounds / 2) + 1;
      return played >= game.flow.rounds || active.some(id => (runtime.roundWins[id] ?? 0) >= needed);
    }
    case 'target': return active.some(id => (scores[id] ?? 0) >= (game.flow.target ?? Infinity));
    case 'elimination': return active.length <= 1;
    case 'simultaneous': return played >= game.flow.rounds;
    case 'event': case 'manual': return false;
  }
}

/** Gesamtzahl geplanter Runden für die Anzeige (null = offen). */
export function plannedRounds(game: CustomGame): number | null {
  switch (game.flow.model) {
    case 'single': return 1;
    case 'rounds': case 'bestOf': case 'alternating': case 'simultaneous': return game.flow.rounds;
    default: return null;
  }
}

/** Team am Zug bei abwechselnden Zügen (reihum ohne ausgeschiedene Teams). */
export function turnFor(game: CustomGame, runtime: CustomRuntime, ids: TeamId[]): TeamId | undefined {
  if (game.flow.model !== 'alternating' && game.timer.mode !== 'perTeam') return undefined;
  const active = ids.filter(id => !runtime.eliminated.includes(id));
  return active.length ? active[(runtime.round - 1) % active.length] : undefined;
}

/** Deterministischer Losentscheid aus der Befehls-ID. */
export function lots(candidates: TeamId[], seed: string): TeamId {
  const hash = [...seed].reduce((sum, char) => (Math.imul(sum, 31) + char.charCodeAt(0)) >>> 0, 17);
  return candidates[hash % candidates.length];
}

/** Teams mit dem besten Wert nach Primärregel (für Losentscheid / Regieentscheidung im Stechen). */
export function tiedLeaders(game: CustomGame, scores: Values, runtime: CustomRuntime, ids: TeamId[]): TeamId[] {
  const active = ids.filter(id => !runtime.eliminated.includes(id));
  const lower = ['lowest', 'fastest', 'fewestErrors', 'placement'].includes(game.winner.rule);
  const values = game.winner.rule === 'mostRounds' ? Object.fromEntries(active.map(id => [id, runtime.roundWins[id] ?? 0])) as Values : scores;
  const list = active.map(id => values[id] ?? 0);
  if (!list.length) return active;
  const best = lower ? Math.min(...list) : Math.max(...list);
  return active.filter(id => (values[id] ?? 0) === best);
}

/** Joker-Modus eines Spiels; „auto“ wird auf „manual“ herabgestuft, wenn die Automatik im Spiel nicht greifen kann. */
export function jokerMode(game: CustomGame, jokerId: JokerId): 'auto' | 'manual' | 'off' {
  const mode = game.jokers[jokerId];
  if (mode === 'auto' && jokerId === 'time' && (game.timer.mode === 'none' || game.timer.mode === 'stopwatch')) return 'manual';
  if (mode === 'auto' && jokerId === 'oracle') return 'manual';
  return mode;
}

/** Laufzeitzustand zu Spielbeginn. */
export function initialRuntime(game: CustomGame, ids: TeamId[]): CustomRuntime {
  const runtime: CustomRuntime = { round: 1, roundWins: {}, view: game.tv.view, eliminated: [], manual: [] };
  const turn = turnFor(game, runtime, ids);
  return turn ? { ...runtime, turn } : runtime;
}

export const STOPWATCH_MS = 99 * 60 * 1000;
