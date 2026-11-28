// Spielebibliothek „Eigenes Spiel“: eingebaute Vorlagen + eigene Spiele der Spielleitung (Firebase hosts/{uid}/games).
// Definitionen sind wiederverwendbar; Inseln erhalten beim Zuweisen eine Kopie (laufende Shows bleiben unberührt).
import { useEffect, useMemo, useState } from 'react';
import { onValue, ref, remove, serverTimestamp, set } from 'firebase/database';
import { GAME_FORMAT, GAME_VERSION, customGameSchema, gameFileSchema, type CustomGame } from '../../packages/contracts/index.js';
import { gameTemplates } from '../../packages/content/games/templates.js';
import { firebase } from '../../packages/net/firebase.js';

export interface LibraryEntry { game: CustomGame; origin: 'template' | 'own'; archived: boolean; updatedAt?: number }
const path = (uid: string, id?: string) => `hosts/${uid}/games${id ? `/${id}` : ''}`;
export const templateIds = new Set(gameTemplates.map(game => game.id));

export function useGameLibrary(uid: string) {
  const [own, setOwn] = useState<Record<string, { game: CustomGame; archived: boolean; updatedAt?: number }>>({});
  const [ready, setReady] = useState(false);
  useEffect(() => onValue(ref(firebase().db, path(uid)), snapshot => {
    const next: typeof own = {};
    snapshot.forEach(child => {
      try {
        const value = child.val() as { json: string; updatedAt?: number };
        const raw = JSON.parse(value.json) as { game?: unknown; archived?: boolean };
        const parsed = customGameSchema.safeParse(raw.game);
        if (parsed.success) next[parsed.data.id] = { game: parsed.data, archived: !!raw.archived, updatedAt: value.updatedAt };
      } catch { /* ungültiger Eintrag wird ignoriert */ }
    });
    setOwn(next); setReady(true);
  }, () => setReady(true)), [uid]);
  const entries = useMemo<LibraryEntry[]>(() => [
    ...Object.values(own).map(item => ({ ...item, origin: 'own' as const })),
    ...gameTemplates.filter(game => !own[game.id]).map(game => ({ game, origin: 'template' as const, archived: false })),
  ], [own]);
  const save = (game: CustomGame, archived = false) => set(ref(firebase().db, path(uid, game.id)), { json: JSON.stringify({ game: customGameSchema.parse(game), archived }), updatedAt: serverTimestamp() });
  const drop = (id: string) => remove(ref(firebase().db, path(uid, id)));
  return { entries, ready, save, drop };
}

/** Freie ID: aus dem Namen abgeleitet, eindeutig gegenüber vorhandenen. */
export function gameId(name: string, taken: Iterable<string>): string {
  const base = name.toLocaleLowerCase('de').replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'spiel';
  const set = new Set(taken);
  let id = base.length >= 3 ? base : `spiel-${base}`, n = 2;
  while (set.has(id)) id = `${base.slice(0, 40)}-${n++}`;
  return id;
}

export const exportGames = (games: CustomGame[]) => JSON.stringify({ format: GAME_FORMAT, version: GAME_VERSION, exportedAt: new Date().toISOString(), games }, null, 2);
/** Import: Bibliotheksdatei oder einzelnes Spiel; liefert gültige Spiele und lesbare Fehler. */
export function parseGames(text: string): { games: CustomGame[]; error?: string } {
  let json: unknown;
  try { json = JSON.parse(text); } catch { return { games: [], error: 'Keine gültige JSON-Datei.' }; }
  const file = gameFileSchema.safeParse(json);
  if (file.success) return { games: file.data.games };
  const single = customGameSchema.safeParse(json);
  if (single.success) return { games: [single.data] };
  const issue = (file.error.issues.find(item => item.path[0] === 'games') ?? single.error.issues[0]);
  return { games: [], error: `Ungültig: ${issue?.path.join('.')} – ${issue?.message}` };
}
