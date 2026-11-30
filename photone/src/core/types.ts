// PHOTONE – gemeinsames, versioniertes Datenformat für Songs und Beatmaps.
// Dieses Modul ist DOM-frei und wird von Spiel, Editor, Tests und den Node-Werkzeugen geteilt.

export const SONG_FORMAT = 'photone.song';
export const SONG_FORMAT_VERSION = 1;

export type NoteType = 'tap' | 'hold' | 'swipe';
export type SwipeDir = 'up' | 'down' | 'left' | 'right';
export const SWIPE_DIRS: readonly SwipeDir[] = ['up', 'down', 'left', 'right'];

export type DifficultyId = 'easy' | 'normal' | 'hard' | 'extreme';
export const DIFFICULTIES: readonly DifficultyId[] = ['easy', 'normal', 'hard', 'extreme'];

/** Eine Note im Chart. Zeiten in Beats relativ zu Beat 0 (= timing.offsetSec im Audio). */
export interface ChartNote {
  /** Startzeit in Beats. */
  b: number;
  /** Spur 0..lanes-1 (0 = links). */
  lane: number;
  type: NoteType;
  /** Nur Hold: Länge in Beats (> 0). */
  len?: number;
  /** Swipe: Richtung. Hold: optionaler Abschluss-Swipe am Ende. */
  dir?: SwipeDir;
}

export interface ChartDifficulty {
  id: DifficultyId;
  /** Anzeige-Stufe 1..15. */
  level: number;
  lanes: number;
  notes: ChartNote[];
  /** Optional: Autor/Generator des Charts. */
  author?: string;
}

export interface TempoPoint {
  beat: number;
  bpm: number;
}

export interface SongTiming {
  /** Zeit (s) in der Audiodatei, an der Beat 0 liegt. */
  offsetSec: number;
  tempo: TempoPoint[];
  beatsPerBar: number;
}

export interface SongSection {
  beat: number;
  name: string;
  /** 0..1 – Energie für Visuals (Hintergrund, Partikel). */
  energy: number;
}

export interface CoverSpec {
  /** Generatives Motiv des animierten Covers. */
  motif: 'rings' | 'grid' | 'waves' | 'prism' | 'orbit' | 'shards' | 'bars' | 'sun' | 'pixels' | 'tunnel' | 'bloom' | 'helix';
  seed: number;
}

export interface SongMeta {
  id: string;
  title: string;
  artist: string;
  genre: string;
  bpm: number;
  durationSec: number;
  /** Audio-URL relativ zur Songdatei (eingebaute Songs) oder Blob-Schlüssel (eigene Songs). */
  audio: string;
  /** Kurzer Vorschau-Clip (optional). */
  preview?: string;
  previewStartSec: number;
  /** Drei Leitfarben (Hex): Primär, Sekundär, Akzent. */
  palette: [string, string, string];
  cover: CoverSpec;
  /** Kurzbeschreibung für die Bibliothek. */
  blurb?: string;
  license: string;
  credits: string;
  /** Freischaltung: benötigtes Spielerlevel (0 = sofort). */
  unlockLevel?: number;
  /** Eigener Song aus dem Editor. */
  custom?: boolean;
}

export interface SongFile {
  format: typeof SONG_FORMAT;
  version: number;
  meta: SongMeta;
  timing: SongTiming;
  sections?: SongSection[];
  charts: ChartDifficulty[];
}

/** Ergebnis einer Validierung: Liste lesbarer Fehler (leer = gültig). */
export type ValidationErrors = string[];

const isFiniteNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Strenge Laufzeitvalidierung (Daten aus Netz, Import oder IndexedDB gelten als unvertrauenswürdig). */
export function validateSongFile(raw: unknown): ValidationErrors {
  const errs: string[] = [];
  if (!raw || typeof raw !== 'object') return ['Keine Songdatei (kein Objekt).'];
  const s = raw as Partial<SongFile>;
  if (s.format !== SONG_FORMAT) errs.push(`Unbekanntes Format: ${String(s.format)}`);
  if (!isFiniteNum(s.version) || s.version < 1 || s.version > SONG_FORMAT_VERSION) errs.push(`Nicht unterstützte Version: ${String(s.version)}`);
  const m = s.meta as Partial<SongMeta> | undefined;
  if (!m || typeof m !== 'object') errs.push('meta fehlt');
  else {
    for (const k of ['id', 'title', 'artist', 'genre', 'audio'] as const) {
      if (typeof m[k] !== 'string' || !(m[k] as string).length) errs.push(`meta.${k} fehlt`);
    }
    if (typeof m.id === 'string' && !/^[a-z0-9][a-z0-9-]{0,63}$/.test(m.id)) errs.push('meta.id ungültig (a-z, 0-9, -)');
    if (!isFiniteNum(m.bpm) || m.bpm < 20 || m.bpm > 400) errs.push('meta.bpm ungültig');
    if (!isFiniteNum(m.durationSec) || m.durationSec <= 0 || m.durationSec > 60 * 20) errs.push('meta.durationSec ungültig');
    if (!Array.isArray(m.palette) || m.palette.length !== 3 || !m.palette.every(c => typeof c === 'string' && /^#[0-9a-fA-F]{6}$/.test(c))) errs.push('meta.palette ungültig');
  }
  const t = s.timing as Partial<SongTiming> | undefined;
  if (!t || typeof t !== 'object') errs.push('timing fehlt');
  else {
    if (!isFiniteNum(t.offsetSec) || Math.abs(t.offsetSec) > 60) errs.push('timing.offsetSec ungültig');
    if (!isFiniteNum(t.beatsPerBar) || t.beatsPerBar < 1 || t.beatsPerBar > 16) errs.push('timing.beatsPerBar ungültig');
    if (!Array.isArray(t.tempo) || t.tempo.length === 0) errs.push('timing.tempo leer');
    else {
      let last = -Infinity;
      t.tempo.forEach((p, i) => {
        if (!p || !isFiniteNum(p.beat) || !isFiniteNum(p.bpm) || p.bpm < 20 || p.bpm > 400) errs.push(`timing.tempo[${i}] ungültig`);
        else if (p.beat <= last) errs.push(`timing.tempo[${i}] nicht aufsteigend`);
        else last = p.beat;
      });
      if (t.tempo[0] && t.tempo[0].beat !== 0) errs.push('timing.tempo[0].beat muss 0 sein');
    }
  }
  if (!Array.isArray(s.charts) || s.charts.length === 0) errs.push('charts leer');
  else s.charts.forEach((c, ci) => errs.push(...validateChart(c, `charts[${ci}]`)));
  return errs;
}

export function validateChart(c: unknown, path = 'chart'): ValidationErrors {
  const errs: string[] = [];
  if (!c || typeof c !== 'object') return [`${path}: kein Objekt`];
  const ch = c as Partial<ChartDifficulty>;
  if (!DIFFICULTIES.includes(ch.id as DifficultyId)) errs.push(`${path}.id ungültig`);
  if (!isFiniteNum(ch.level) || ch.level < 1 || ch.level > 15) errs.push(`${path}.level ungültig`);
  if (!isFiniteNum(ch.lanes) || ch.lanes < 3 || ch.lanes > 5 || !Number.isInteger(ch.lanes)) errs.push(`${path}.lanes ungültig`);
  if (!Array.isArray(ch.notes)) errs.push(`${path}.notes fehlt`);
  else {
    if (ch.notes.length > 20000) errs.push(`${path}: zu viele Noten`);
    ch.notes.forEach((n, i) => {
      const p = `${path}.notes[${i}]`;
      if (!n || typeof n !== 'object') { errs.push(`${p} kein Objekt`); return; }
      if (!isFiniteNum(n.b) || n.b < -64) errs.push(`${p}.b ungültig`);
      if (!Number.isInteger(n.lane) || n.lane < 0 || (isFiniteNum(ch.lanes) && n.lane >= ch.lanes)) errs.push(`${p}.lane ungültig`);
      if (n.type !== 'tap' && n.type !== 'hold' && n.type !== 'swipe') errs.push(`${p}.type ungültig`);
      if (n.type === 'hold' && (!isFiniteNum(n.len) || n.len <= 0 || n.len > 256)) errs.push(`${p}.len ungültig`);
      if (n.type === 'swipe' && !SWIPE_DIRS.includes(n.dir as SwipeDir)) errs.push(`${p}.dir ungültig`);
      if (n.dir !== undefined && !SWIPE_DIRS.includes(n.dir)) errs.push(`${p}.dir ungültig`);
    });
  }
  return errs;
}

/** Sortiert Noten stabil nach Zeit, dann Spur. Entfernt exakte Duplikate (gleiche Zeit + Spur). */
export function normalizeNotes(notes: ChartNote[]): ChartNote[] {
  const sorted = [...notes].sort((a, b) => a.b - b.b || a.lane - b.lane);
  const out: ChartNote[] = [];
  for (const n of sorted) {
    const prev = out[out.length - 1];
    if (prev && Math.abs(prev.b - n.b) < 1e-6 && prev.lane === n.lane) continue;
    out.push(n);
  }
  return out;
}
