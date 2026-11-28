// Wiederherstellung eines Spielstands aus einer JSON-Sicherung („Spielstand sichern“ der Regie).
// Rein und testbar: prüft die Datei mit den Schemas und bereitet einen sicheren Neustartpunkt vor –
// Raumcode des aktuellen Raums, Show angehalten (Timer eingefroren), alte Effekte verworfen, Undo-Grenze neu.
import { z } from 'zod';
import { gameStateSchema, playerSchema, type GameState } from '../contracts/index.js';

export const backupSchema = z.object({
  exportedAt: z.string().optional(),
  roomCode: z.string().optional(),
  state: gameStateSchema,
  players: z.record(playerSchema).optional(),
});
export type Backup = z.infer<typeof backupSchema>;

export interface RestorePlan { state: GameState; summary: string; warnings: string[] }

export function parseBackup(text: string): { backup?: Backup; error?: string } {
  let json: unknown;
  try { json = JSON.parse(text); } catch { return { error: 'Keine gültige JSON-Datei.' }; }
  const parsed = backupSchema.safeParse(json);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return { error: `Keine gültige Spielstand-Sicherung (${issue?.path.join('.') || 'Datei'}: ${issue?.message}).` };
  }
  return { backup: parsed.data };
}

/** Baut den wiederherzustellenden Zustand für Raum `code` (aktuelle Revision `currentRev`, Zeitpunkt `now`). */
export function planRestore(backup: Backup, code: string, currentRev: number, now: number): RestorePlan {
  const warnings: string[] = [];
  const state: GameState = structuredClone(backup.state);
  if (backup.roomCode && backup.roomCode !== code) warnings.push(`Sicherung stammt aus Raum ${backup.roomCode} und wird in Raum ${code} eingespielt.`);
  state.roomCode = code;
  state.fx = [];
  state.pendingJokers = [];
  delete state.restoredFrom;
  delete state.cinema;
  state.epoch = currentRev + 1;
  // Laufende Zeit einfrieren: verbleibende Zeit zum Sicherungszeitpunkt, sonst volle Dauer.
  if (state.timer.status === 'running') {
    const savedAt = backup.exportedAt ? Date.parse(backup.exportedAt) : NaN;
    const remaining = state.timer.endsAt !== undefined && Number.isFinite(savedAt) ? Math.max(0, state.timer.endsAt - savedAt) : state.timer.durationMs;
    state.timer = { status: 'paused', remainingMs: Math.round(remaining), durationMs: state.timer.durationMs, frozen: true };
  }
  // Show angehalten übernehmen, damit die Regie bewusst fortsetzt (Lobby und Abspann brauchen keine Pause).
  if (state.phase !== 'LOBBY' && state.phase !== 'GAME_OVER' && !state.paused) { state.paused = true; state.pausedAt = now; }
  if (state.phase === 'LOBBY' && state.paused) { state.paused = false; delete state.pausedAt; }
  if (backup.players && Object.keys(backup.players).length) warnings.push('Spielerliste wird nicht überschrieben: Geräte treten mit demselben Browser automatisch wieder ihrem Team bei.');
  if (state.pendingJokers.length !== backup.state.pendingJokers.length) warnings.push('Offene Joker-Anfragen wurden verworfen.');
  const island = state.project.islands[state.islandIndex];
  const summary = `${state.project.name} · Phase ${state.phase}${island ? ` · ${island.name}` : ''} · Revision ${backup.state.rev}${backup.exportedAt ? ` · gesichert ${new Date(backup.exportedAt).toLocaleString('de-DE')}` : ''}`;
  return { state: gameStateSchema.parse(state), summary, warnings };
}
