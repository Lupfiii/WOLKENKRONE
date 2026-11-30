// Songkatalog: eingebaute Songs (public/songs) + eigene Songs (IndexedDB). Laden, Validieren, Audio-Cache.
import { validateSongFile, type CoverSpec, type DifficultyId, type SongFile } from '../core/types';
import { audio } from '../audio/engine';
import { idb } from './idb';

export interface CatalogEntry {
  id: string;
  path: string;
  title: string;
  artist: string;
  genre: string;
  bpm: number;
  durationSec: number;
  palette: [string, string, string];
  cover: CoverSpec;
  blurb?: string;
  unlockLevel: number;
  levels: Partial<Record<DifficultyId, number>>;
  preview?: string;
  previewStartSec: number;
  custom?: boolean;
}

const BASE = './';
let builtin: CatalogEntry[] | null = null;

export async function loadBuiltinCatalog(): Promise<CatalogEntry[]> {
  if (builtin) return builtin;
  const res = await fetch(`${BASE}songs/index.json`, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`Katalog nicht ladbar (${res.status})`);
  const data = (await res.json()) as { format: string; songs: CatalogEntry[] };
  if (data.format !== 'photone.catalog' || !Array.isArray(data.songs)) throw new Error('Katalog ungültig');
  builtin = data.songs.filter(s => typeof s.id === 'string' && typeof s.title === 'string');
  return builtin;
}

export async function loadCustomCatalog(): Promise<CatalogEntry[]> {
  try {
    const songs = await idb.all<SongFile>('songs');
    return songs
      .filter(s => validateSongFile(s).length === 0)
      .map(s => ({
        id: s.meta.id,
        path: `custom:${s.meta.id}`,
        title: s.meta.title,
        artist: s.meta.artist,
        genre: s.meta.genre,
        bpm: s.meta.bpm,
        durationSec: s.meta.durationSec,
        palette: s.meta.palette,
        cover: s.meta.cover,
        blurb: s.meta.blurb,
        unlockLevel: 0,
        levels: Object.fromEntries(s.charts.map(c => [c.id, c.level])),
        previewStartSec: s.meta.previewStartSec,
        custom: true,
      }));
  } catch {
    return [];
  }
}

const songCache = new Map<string, SongFile>();

export async function loadSong(entry: CatalogEntry): Promise<SongFile> {
  const cached = songCache.get(entry.path);
  if (cached) return cached;
  let song: SongFile | undefined;
  if (entry.custom) {
    song = await idb.get<SongFile>('songs', entry.id);
    if (!song) throw new Error('Eigener Song nicht gefunden');
  } else {
    const res = await fetch(`${BASE}${entry.path}`);
    if (!res.ok) throw new Error(`Song nicht ladbar (${res.status})`);
    song = (await res.json()) as SongFile;
  }
  const errs = validateSongFile(song);
  if (errs.length) throw new Error(`Songdatei ungültig: ${errs.slice(0, 3).join('; ')}`);
  songCache.set(entry.path, song);
  return song;
}

export function invalidateSong(entry: Pick<CatalogEntry, 'path'>): void {
  songCache.delete(entry.path);
}

/** Absolute URL einer Datei relativ zur Songdatei. */
export function songAssetUrl(entry: CatalogEntry, file: string): string {
  const dir = entry.path.slice(0, entry.path.lastIndexOf('/') + 1);
  return `${BASE}${dir}${file}`;
}

// ------------------------------------------------------------------ Audio-Cache (max. 1 kompletter Song)

let audioKey = '';
let audioBuf: AudioBuffer | null = null;
let audioLoading: Promise<AudioBuffer> | null = null;

export async function loadSongAudio(entry: CatalogEntry, song: SongFile, onProgress?: (p: number) => void): Promise<AudioBuffer> {
  const key = entry.path;
  if (audioKey === key && audioBuf) return audioBuf;
  if (audioKey === key && audioLoading) return audioLoading;
  audioKey = key;
  audioBuf = null; // vorherigen Song freigeben (Speicher!)
  audioLoading = (async () => {
    let data: ArrayBuffer;
    if (entry.custom) {
      const blob = await idb.get<Blob>('audio', song.meta.audio);
      if (!blob) throw new Error('Audio des eigenen Songs fehlt');
      data = await blob.arrayBuffer();
      onProgress?.(0.6);
    } else {
      data = await fetchWithProgress(songAssetUrl(entry, song.meta.audio), p => onProgress?.(p * 0.7));
    }
    const buf = await audio.decode(data);
    onProgress?.(1);
    if (audioKey === key) audioBuf = buf;
    return buf;
  })();
  try {
    return await audioLoading;
  } finally {
    audioLoading = null;
  }
}

export function releaseSongAudio(): void {
  audioKey = '';
  audioBuf = null;
}

async function fetchWithProgress(url: string, onProgress: (p: number) => void): Promise<ArrayBuffer> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Audio nicht ladbar (${res.status})`);
  const total = Number(res.headers.get('content-length') || 0);
  if (!res.body || !total) {
    const b = await res.arrayBuffer();
    onProgress(1);
    return b;
  }
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    got += value.length;
    onProgress(Math.min(1, got / total));
  }
  const out = new Uint8Array(got);
  let o = 0;
  for (const c of chunks) {
    out.set(c, o);
    o += c.length;
  }
  return out.buffer;
}

// ------------------------------------------------------------------ Vorschau-Cache (klein, LRU 4)

const previewCache = new Map<string, AudioBuffer>();

export async function loadPreview(entry: CatalogEntry): Promise<{ buffer: AudioBuffer; start: number } | null> {
  if (entry.custom) {
    // Eigene Songs: kompletter Puffer (falls gerade geladen) wird nicht dupliziert – Vorschau aus Blob dekodieren
    const key = `custom:${entry.id}`;
    let buf = previewCache.get(key);
    if (!buf) {
      const song = await loadSong(entry);
      const blob = await idb.get<Blob>('audio', song.meta.audio);
      if (!blob) return null;
      buf = await audio.decode(await blob.arrayBuffer());
      remember(key, buf);
    }
    return { buffer: buf, start: entry.previewStartSec };
  }
  if (!entry.preview) return null;
  let buf = previewCache.get(entry.preview);
  if (!buf) {
    const res = await fetch(`${BASE}${entry.preview}`);
    if (!res.ok) return null;
    buf = await audio.decode(await res.arrayBuffer());
    remember(entry.preview, buf);
  }
  return { buffer: buf, start: 0 };
}

function remember(key: string, buf: AudioBuffer): void {
  previewCache.delete(key);
  previewCache.set(key, buf);
  while (previewCache.size > 4) previewCache.delete(previewCache.keys().next().value!);
}
