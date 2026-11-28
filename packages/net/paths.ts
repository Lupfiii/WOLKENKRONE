// Zentrale Pfade der Realtime Database (eine Stelle statt verstreuter Strings).
import { ROOM_CODE_ALPHABET, ROOM_CODE_PATTERN } from '../contracts/index.js';

export const paths = {
  admin: (uid: string) => `admins/${uid}`,
  hostProjects: (uid: string) => `hosts/${uid}/projects`,
  hostRooms: (uid: string) => `hosts/${uid}/rooms`,
  room: (code: string) => `rooms/${code}`,
  meta: (code: string) => `rooms/${code}/meta`,
  public: (code: string) => `rooms/${code}/public`,
  hostState: (code: string) => `rooms/${code}/host/state`,
  hostProject: (code: string) => `rooms/${code}/host/project`,
  history: (code: string, rev: number) => `rooms/${code}/host/history/${rev}`,
  log: (code: string) => `rooms/${code}/log`,
  live: (code: string) => `rooms/${code}/live`,
  players: (code: string) => `rooms/${code}/players`,
  player: (code: string, uid: string) => `rooms/${code}/players/${uid}`,
  presence: (code: string, uid?: string) => uid ? `rooms/${code}/presence/${uid}` : `rooms/${code}/presence`,
  answers: (code: string, qkey: string, uid?: string) => uid ? `rooms/${code}/answers/${qkey}/${uid}` : `rooms/${code}/answers/${qkey}`,
  buzz: (code: string, bkey: string) => `rooms/${code}/buzz/${bkey}`,
  teamIcons: (code: string, teamId?: string) => teamId ? `rooms/${code}/teamIcons/${teamId}` : `rooms/${code}/teamIcons`,
  settings: (code: string) => `rooms/${code}/settings`,
  jokerRequests: (code: string, id?: string) => id ? `rooms/${code}/jokerRequests/${id}` : `rooms/${code}/jokerRequests`,
};

export function newRoomCode(random: (max: number) => number = max => crypto.getRandomValues(new Uint32Array(1))[0] % max): string {
  let code = '';
  for (let i = 0; i < 6; i++) code += ROOM_CODE_ALPHABET[random(ROOM_CODE_ALPHABET.length)];
  return code;
}

/** Normalisiert Benutzereingaben (Groß-/Kleinschreibung, Leerzeichen, Bindestriche). */
export function normalizeRoomCode(input: string): string {
  return input.toUpperCase().replace(/[\s-]/g, '').slice(0, 6);
}
export const isRoomCode = (code: string) => ROOM_CODE_PATTERN.test(code);

export const newId = () => crypto.randomUUID();
