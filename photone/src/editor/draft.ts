// Entwurfsmodell des Editors (DOM-frei): Voreinstellungen, Anlegen, Katalogeintrag, Speichervorbereitung.
import type { CatalogEntry } from '../data/catalog';
import { DIFFICULTIES, SONG_FORMAT, SONG_FORMAT_VERSION, normalizeNotes, validateSongFile, type ChartDifficulty, type CoverSpec, type DifficultyId, type SongFile } from '../core/types';
import { makeSongId } from './slug';

export interface PalettePreset {
  name: string;
  colors: [string, string, string];
}

/** Farbvorlagen (Primär, Sekundär, Akzent) – frei wählbar, keine Bindung an Genres. */
export const PALETTES: readonly PalettePreset[] = [
  { name: 'Prisma', colors: ['#5ff3ff', '#8b5cff', '#ff4fd8'] },
  { name: 'Abendrot', colors: ['#ffcf5a', '#ff7a59', '#ff3d7f'] },
  { name: 'Aurora', colors: ['#7dffb0', '#3ad6ff', '#7a5cff'] },
  { name: 'Tiefsee', colors: ['#5fd4ff', '#2f6bff', '#a0f0ff'] },
  { name: 'Glut', colors: ['#ff5f5f', '#ff9f43', '#ffe66d'] },
  { name: 'Neon', colors: ['#c8ff3d', '#00f0b5', '#ff2fd0'] },
  { name: 'Lavendel', colors: ['#d6b8ff', '#8b6bff', '#ff9fe0'] },
  { name: 'Eis', colors: ['#e8fdff', '#9fd8ff', '#6a8cff'] },
];

export type Motif = CoverSpec['motif'];
export const MOTIFS: readonly Motif[] = ['rings', 'grid', 'waves', 'prism', 'orbit', 'shards', 'bars', 'sun', 'pixels', 'tunnel', 'bloom', 'helix'];
export const MOTIF_LABEL: Record<Motif, string> = {
  rings: 'Ringe',
  grid: 'Gitter',
  waves: 'Wellen',
  prism: 'Prisma',
  orbit: 'Orbit',
  shards: 'Splitter',
  bars: 'Balken',
  sun: 'Sonne',
  pixels: 'Pixel',
  tunnel: 'Tunnel',
  bloom: 'Blüte',
  helix: 'Helix',
};

export const GENRE_SUGGESTIONS = ['Pop', 'Electronic', 'House', 'Techno', 'Drum & Bass', 'Synthwave', 'Hip-Hop', 'Rock', 'Indie', 'Ambient', 'Lo-Fi', 'Klassik'];

export const LICENSE_TEXT = 'Eigener Import – Rechte beim Nutzer';
export const DEFAULT_LEVELS: Record<DifficultyId, number> = { easy: 2, normal: 5, hard: 8, extreme: 11 };

/** Grenzen für Freitexte (Anzeige + Import). */
export const TEXT_LIMITS = { title: 80, artist: 80, genre: 40, blurb: 240, license: 300, credits: 300 } as const;

export function emptyChart(id: DifficultyId, lanes = 3): ChartDifficulty {
  return { id, level: DEFAULT_LEVELS[id], lanes, notes: [], author: 'PHOTONE-Editor' };
}

export interface DraftInit {
  title: string;
  artist?: string;
  genre?: string;
  durationSec: number;
  bpm: number;
  offsetSec: number;
  beatsPerBar?: number;
  suffix: string;
  seed: number;
  fileName?: string;
}

const round = (x: number, d = 3): number => Math.round(x * 10 ** d) / 10 ** d;

/** Neuer Entwurf (noch ohne Noten) für eine importierte Audiodatei. */
export function createDraft(o: DraftInit): SongFile {
  const id = makeSongId(o.title, o.suffix);
  const pal = PALETTES[Math.abs(o.seed) % PALETTES.length].colors;
  return {
    format: SONG_FORMAT,
    version: SONG_FORMAT_VERSION,
    meta: {
      id,
      title: o.title.slice(0, TEXT_LIMITS.title) || 'Eigener Song',
      artist: (o.artist ?? '').slice(0, TEXT_LIMITS.artist) || 'Unbekannt',
      genre: (o.genre ?? '').slice(0, TEXT_LIMITS.genre) || 'Eigene',
      bpm: round(o.bpm, 2),
      durationSec: round(o.durationSec, 2),
      audio: `audio:${id}`,
      previewStartSec: 0,
      palette: [...pal] as [string, string, string],
      cover: { motif: MOTIFS[Math.abs(o.seed >> 3) % MOTIFS.length], seed: Math.abs(o.seed) % 100000 },
      license: LICENSE_TEXT,
      credits: o.fileName ? `Audio: „${o.fileName.slice(0, 120)}“ (vom Nutzer importiert) · Beatmap: PHOTONE-Editor` : 'Audio vom Nutzer importiert · Beatmap: PHOTONE-Editor',
      custom: true,
    },
    timing: { offsetSec: round(o.offsetSec, 4), tempo: [{ beat: 0, bpm: round(o.bpm, 2) }], beatsPerBar: o.beatsPerBar ?? 4 },
    sections: [{ beat: 0, name: 'Teil 1', energy: 0.7 }],
    charts: DIFFICULTIES.map(d => emptyChart(d)),
  };
}

/** Stellt sicher, dass alle vier Schwierigkeiten (in fester Reihenfolge) existieren. */
export function ensureAllCharts(song: SongFile): SongFile {
  const charts = DIFFICULTIES.map(d => song.charts.find(c => c.id === d) ?? emptyChart(d, song.charts[0]?.lanes ?? 3));
  return { ...song, charts };
}

/** Katalogeintrag für Testspiele eines (ungespeicherten) Entwurfs. */
export function draftEntry(song: SongFile): CatalogEntry {
  const m = song.meta;
  return {
    id: m.id,
    path: `custom:${m.id}`,
    title: m.title,
    artist: m.artist,
    genre: m.genre,
    bpm: m.bpm,
    durationSec: m.durationSec,
    palette: m.palette,
    cover: m.cover,
    blurb: m.blurb,
    unlockLevel: 0,
    levels: Object.fromEntries(song.charts.filter(c => c.notes.length).map(c => [c.id, c.level])),
    previewStartSec: m.previewStartSec,
    custom: true,
  };
}

export interface SaveCheck {
  song: SongFile;
  errors: string[];
  /** Schwierigkeiten ohne Noten (werden nicht gespeichert). */
  dropped: DifficultyId[];
}

/**
 * Bereitet einen Entwurf zum Speichern vor: Pflichtfelder, Lizenzhinweis, normalisierte Noten,
 * leere Schwierigkeiten entfernen, strenge Validierung.
 */
export function prepareForSave(draft: SongFile, durationSec: number): SaveCheck {
  const errors: string[] = [];
  const m = draft.meta;
  const title = m.title.trim().slice(0, TEXT_LIMITS.title);
  const artist = m.artist.trim().slice(0, TEXT_LIMITS.artist);
  const genre = m.genre.trim().slice(0, TEXT_LIMITS.genre);
  if (!title) errors.push('Titel fehlt.');
  if (!artist) errors.push('Artist fehlt (z. B. „Unbekannt“).');
  if (!genre) errors.push('Genre fehlt.');
  const dropped: DifficultyId[] = [];
  const charts: ChartDifficulty[] = [];
  for (const c of draft.charts) {
    if (!c.notes.length) {
      dropped.push(c.id);
      continue;
    }
    charts.push({ ...c, level: Math.max(1, Math.min(15, Math.round(c.level))), notes: normalizeNotes(c.notes) });
  }
  if (!charts.length) errors.push('Mindestens eine Schwierigkeit braucht Noten.');
  const bpm = draft.timing.tempo[0]?.bpm ?? m.bpm;
  const blurb = m.blurb?.trim().slice(0, TEXT_LIMITS.blurb);
  const song: SongFile = {
    ...draft,
    meta: {
      ...m,
      title,
      artist,
      genre,
      bpm: Math.round(bpm * 100) / 100,
      durationSec: Math.round(durationSec * 100) / 100,
      audio: `audio:${m.id}`,
      previewStartSec: Math.max(0, Math.min(Math.max(0, durationSec - 5), m.previewStartSec)),
      license: m.license?.trim() || LICENSE_TEXT,
      credits: m.credits?.trim() || 'Audio vom Nutzer importiert · Beatmap: PHOTONE-Editor',
      custom: true,
      blurb: blurb || undefined,
    },
    charts,
  };
  if (!song.meta.blurb) delete song.meta.blurb;
  delete song.meta.unlockLevel;
  delete song.meta.preview;
  if (!errors.length) errors.push(...validateSongFile(song));
  return { song, errors, dropped };
}
