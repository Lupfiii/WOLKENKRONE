// Team-Icons in der Realtime Database: rooms/{code}/teamIcons/{teamId} = { data, by, at, v }.
// Eigener Knoten (nicht im Spielzustand) → keine Revisionssprünge, kleine Updates, Echtzeit auf allen Geräten.
// Schreibrechte setzen die Security Rules durch (Host immer; Teammitglieder nur fürs eigene Team gemäß Richtlinie).
import { onValue, ref, remove, serverTimestamp, set, type Unsubscribe } from 'firebase/database';
import { isValidIconData } from '../ui/teamIcon.js';
import { firebase } from './firebase.js';
import { paths } from './paths.js';

export type TeamIcons = Partial<Record<string, string>>;
/** Wer darf Team-Icons ändern: alle Teammitglieder · nur in der Lobby · nur die Spielleitung. */
export type IconPolicy = 'members' | 'lobby' | 'host';
export const ICON_POLICY_LABEL: Record<IconPolicy, string> = {
  members: 'Teammitglieder jederzeit', lobby: 'Teammitglieder nur in der Lobby', host: 'Nur die Spielleitung',
};
export const DEFAULT_ICON_POLICY: IconPolicy = 'lobby';

export function watchTeamIcons(code: string, callback: (icons: TeamIcons) => void): Unsubscribe {
  return onValue(ref(firebase().db, paths.teamIcons(code)), snapshot => {
    const icons: TeamIcons = {};
    snapshot.forEach(child => {
      const data = (child.val() as { data?: unknown } | null)?.data;
      if (child.key && isValidIconData(data)) icons[child.key] = data;
    });
    callback(icons);
  }, () => callback({}));
}

export async function saveTeamIcon(code: string, teamId: string, uid: string, data: string) {
  if (!isValidIconData(data)) throw new Error('Ungültiges Bild.');
  await set(ref(firebase().db, paths.teamIcons(code, teamId)), { data, by: uid, at: serverTimestamp(), v: Date.now() % 1_000_000 || 1 });
}
export const removeTeamIcon = (code: string, teamId: string) => remove(ref(firebase().db, paths.teamIcons(code, teamId)));

export function watchIconPolicy(code: string, callback: (policy: IconPolicy) => void): Unsubscribe {
  return onValue(ref(firebase().db, `${paths.settings(code)}/iconPolicy`), snapshot => {
    const value = snapshot.val();
    callback(value === 'members' || value === 'lobby' || value === 'host' ? value : DEFAULT_ICON_POLICY);
  }, () => callback(DEFAULT_ICON_POLICY));
}
export const setIconPolicy = (code: string, policy: IconPolicy) => set(ref(firebase().db, `${paths.settings(code)}/iconPolicy`), policy);
