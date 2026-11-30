// Persistenz des Spielstands (localStorage) mit Versionierung, Backup-Kopie und Export/Import.
import { migrateProfile, newProfile, type Profile } from '../core/progression';
import { DEFAULT_SETTINGS, sanitizeSettings, type Settings } from '../core/settings';

const KEY = 'photone.save';
const BACKUP = 'photone.save.backup';
export const SAVE_FORMAT = 'photone.save';

export interface SaveData {
  format: typeof SAVE_FORMAT;
  version: number;
  savedAt: number;
  profile: Profile;
  settings: Settings;
}

function safeGet(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSet(key: string, value: string): boolean {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export function parseSave(text: string | null): SaveData | null {
  if (!text) return null;
  try {
    const raw = JSON.parse(text) as Partial<SaveData>;
    if (!raw || raw.format !== SAVE_FORMAT) return null;
    return { format: SAVE_FORMAT, version: 2, savedAt: typeof raw.savedAt === 'number' ? raw.savedAt : 0, profile: migrateProfile(raw.profile), settings: sanitizeSettings(raw.settings) };
  } catch {
    return null;
  }
}

export function loadSave(): SaveData {
  const main = parseSave(safeGet(KEY));
  if (main) return main;
  const backup = parseSave(safeGet(BACKUP));
  if (backup) return backup;
  return { format: SAVE_FORMAT, version: 2, savedAt: Date.now(), profile: newProfile(), settings: { ...DEFAULT_SETTINGS } };
}

let pending = 0;
let lastData: SaveData | null = null;

/** Speichert sofort (synchron). Vor dem Überschreiben wird der bisherige Stand als Backup gesichert. */
export function writeSave(data: SaveData): boolean {
  data.savedAt = Date.now();
  const text = JSON.stringify(data);
  const prev = safeGet(KEY);
  if (prev && prev !== text) safeSet(BACKUP, prev);
  return safeSet(KEY, text);
}

/** Entprelltes Speichern (Einstellungsregler etc.). */
export function scheduleSave(data: SaveData, ms = 400): void {
  lastData = data;
  if (pending) clearTimeout(pending);
  pending = window.setTimeout(() => {
    pending = 0;
    if (lastData) writeSave(lastData);
  }, ms);
}

export function flushSave(): void {
  if (pending && lastData) {
    clearTimeout(pending);
    pending = 0;
    writeSave(lastData);
  }
}

export function exportSave(data: SaveData): Blob {
  return new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' });
}

export async function requestPersistence(): Promise<boolean> {
  try {
    if (navigator.storage?.persist) return await navigator.storage.persist();
  } catch {
    /* nicht unterstützt */
  }
  return false;
}
