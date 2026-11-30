// .photone-Pakete (ZIP: song.json + Audiodatei + LIESMICH.txt) und Chart-JSON-Export (DOM-frei).
// Importierte Daten gelten als unvertrauenswürdig: Größenlimits vor dem Entpacken, strenge Validierung,
// Neuaufbau des Objekts nur aus bekannten Feldern.
import { strFromU8, strToU8, unzipSync, zipSync, type UnzipFileInfo } from 'fflate';
import { DIFFICULTIES, SONG_FORMAT, SONG_FORMAT_VERSION, SWIPE_DIRS, validateSongFile, type ChartDifficulty, type ChartNote, type CoverSpec, type SongFile, type SongSection, type SwipeDir } from '../core/types';
import { LICENSE_TEXT, MOTIFS, TEXT_LIMITS } from './draft';
import { SONG_ID_RE } from './slug';

export const PACKAGE_EXT = 'photone';
export const MAX_PACKAGE_BYTES = 80 * 1024 * 1024;
export const MAX_AUDIO_BYTES = 60 * 1024 * 1024;
export const MAX_SONG_JSON_BYTES = 4 * 1024 * 1024;
const MAX_ENTRIES = 16;

export const AUDIO_EXTS = ['mp3', 'm4a', 'aac', 'mp4', 'wav', 'ogg', 'oga', 'opus', 'flac', 'webm', 'caf', 'aif', 'aiff'] as const;
const EXT_MIME: Record<string, string> = {
  mp3: 'audio/mpeg',
  m4a: 'audio/mp4',
  mp4: 'audio/mp4',
  aac: 'audio/aac',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
  oga: 'audio/ogg',
  opus: 'audio/ogg',
  flac: 'audio/flac',
  webm: 'audio/webm',
  caf: 'audio/x-caf',
  aif: 'audio/aiff',
  aiff: 'audio/aiff',
};
const MIME_EXT: Record<string, string> = {
  'audio/mpeg': 'mp3',
  'audio/mp3': 'mp3',
  'audio/mp4': 'm4a',
  'audio/x-m4a': 'm4a',
  'audio/m4a': 'm4a',
  'audio/aac': 'aac',
  'audio/x-aac': 'aac',
  'audio/wav': 'wav',
  'audio/x-wav': 'wav',
  'audio/wave': 'wav',
  'audio/vnd.wave': 'wav',
  'audio/ogg': 'ogg',
  'audio/opus': 'opus',
  'audio/flac': 'flac',
  'audio/x-flac': 'flac',
  'audio/webm': 'webm',
  'audio/x-caf': 'caf',
  'audio/aiff': 'aiff',
  'audio/x-aiff': 'aiff',
};

export function extOf(name: string): string {
  const m = /\.([a-z0-9]{1,5})$/i.exec(String(name ?? ''));
  return m ? m[1].toLowerCase() : '';
}

export function mimeForExt(ext: string): string {
  return EXT_MIME[ext.toLowerCase()] ?? 'application/octet-stream';
}

/** Dateiendung für einen MIME-Typ (Fallback: Dateiname, sonst „bin“). */
export function extForAudio(mime: string, fileName = ''): string {
  const e = extOf(fileName);
  if ((AUDIO_EXTS as readonly string[]).includes(e)) return e;
  return MIME_EXT[(mime || '').toLowerCase().split(';')[0].trim()] ?? 'bin';
}

export function isAudioName(name: string): boolean {
  return (AUDIO_EXTS as readonly string[]).includes(extOf(name));
}

// ------------------------------------------------------------------ Bereinigung (Neuaufbau aus bekannten Feldern)

const str = (v: unknown, max: number, fallback = ''): string => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max) : fallback);
const num = (v: unknown, fallback: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);

function cleanNote(n: ChartNote): ChartNote {
  const out: ChartNote = { b: n.b, lane: n.lane, type: n.type };
  if (n.type === 'hold') out.len = n.len;
  if (n.dir !== undefined && SWIPE_DIRS.includes(n.dir)) out.dir = n.dir as SwipeDir;
  return out;
}

function cleanChart(c: ChartDifficulty): ChartDifficulty {
  const out: ChartDifficulty = { id: c.id, level: Math.round(c.level), lanes: c.lanes, notes: c.notes.map(cleanNote) };
  if (typeof c.author === 'string' && c.author.trim()) out.author = str(c.author, 80);
  return out;
}

/**
 * Baut aus bereits validierten Rohdaten eine saubere SongFile (nur bekannte Felder, gekürzte Texte).
 * Wirft, wenn die Validierung fehlschlägt.
 */
export function sanitizeSong(raw: unknown): SongFile {
  const errs = validateSongFile(raw);
  if (errs.length) throw new Error(`Songdatei ungültig: ${errs.slice(0, 4).join('; ')}${errs.length > 4 ? ' …' : ''}`);
  const s = raw as SongFile;
  const m = s.meta;
  const cover = (m.cover && typeof m.cover === 'object' ? m.cover : {}) as Partial<CoverSpec>;
  const motif = MOTIFS.includes(cover.motif as CoverSpec['motif']) ? (cover.motif as CoverSpec['motif']) : 'prism';
  const seen = new Set<string>();
  const charts: ChartDifficulty[] = [];
  for (const c of s.charts) {
    if (seen.has(c.id)) throw new Error(`Schwierigkeit doppelt: ${c.id}`);
    seen.add(c.id);
    charts.push(cleanChart(c));
  }
  charts.sort((a, b) => DIFFICULTIES.indexOf(a.id) - DIFFICULTIES.indexOf(b.id));
  const sections: SongSection[] = Array.isArray(s.sections)
    ? s.sections
        .filter(x => x && typeof x === 'object' && Number.isFinite(x.beat) && x.beat >= 0)
        .slice(0, 256)
        .map(x => ({ beat: x.beat, name: str(x.name, 40, 'Teil'), energy: Math.max(0, Math.min(1, num(x.energy, 0.7))) }))
        .sort((a, b) => a.beat - b.beat)
    : [];
  const meta: SongFile['meta'] = {
    id: m.id,
    title: str(m.title, TEXT_LIMITS.title, 'Ohne Titel') || 'Ohne Titel',
    artist: str(m.artist, TEXT_LIMITS.artist, 'Unbekannt') || 'Unbekannt',
    genre: str(m.genre, TEXT_LIMITS.genre, 'Eigene') || 'Eigene',
    bpm: m.bpm,
    durationSec: m.durationSec,
    audio: `audio:${m.id}`,
    previewStartSec: Math.max(0, Math.min(m.durationSec, num(m.previewStartSec, 0))),
    palette: [m.palette[0], m.palette[1], m.palette[2]],
    cover: { motif, seed: Math.abs(Math.round(num(cover.seed, 1))) % 1_000_000 },
    license: str(m.license, TEXT_LIMITS.license) || LICENSE_TEXT,
    credits: str(m.credits, TEXT_LIMITS.credits) || 'Importiertes Paket',
    custom: true,
  };
  const blurb = str(m.blurb, TEXT_LIMITS.blurb);
  if (blurb) meta.blurb = blurb;
  const out: SongFile = {
    format: SONG_FORMAT,
    version: SONG_FORMAT_VERSION,
    meta,
    timing: {
      offsetSec: s.timing.offsetSec,
      tempo: s.timing.tempo.map(p => ({ beat: p.beat, bpm: p.bpm })),
      beatsPerBar: s.timing.beatsPerBar,
    },
    charts,
  };
  if (sections.length) out.sections = sections;
  return out;
}

// ------------------------------------------------------------------ Export

export interface PackageAudio {
  bytes: Uint8Array;
  /** Dateiendung ohne Punkt (mp3, m4a …). */
  ext: string;
}

function readme(song: SongFile, audioName: string): string {
  const m = song.meta;
  return [
    'PHOTONE – Songpaket',
    '',
    `Titel:  ${m.title}`,
    `Artist: ${m.artist}`,
    `Genre:  ${m.genre}`,
    `Tempo:  ${m.bpm} BPM`,
    `Charts: ${song.charts.map(c => `${c.id} (Lv ${c.level}, ${c.notes.length} Noten)`).join(', ')}`,
    '',
    'Inhalt:',
    `  song.json   – Beatmaps und Metadaten (Format ${SONG_FORMAT} v${song.version})`,
    `  ${audioName.padEnd(11)} – Audiodatei`,
    '',
    'Import: PHOTONE → Song-Editor → „Paket importieren“.',
    `Rechte: ${m.license}. Die Audiodatei stammt vom Nutzer – Weitergabe nur mit den nötigen Rechten.`,
    '',
  ].join('\n');
}

/** Song (+ Audio) als .photone-ZIP. Die Audiodatei wird unkomprimiert abgelegt (bereits komprimiert). */
export function exportPackage(song: SongFile, audioFile: PackageAudio, opts: { readme?: boolean } = {}): Uint8Array {
  const ext = /^[a-z0-9]{1,5}$/.test(audioFile.ext) ? audioFile.ext : 'bin';
  const audioName = `audio.${ext}`;
  const forFile: SongFile = { ...song, meta: { ...song.meta, audio: audioName } };
  const files: Record<string, Uint8Array | [Uint8Array, { level: 0 | 6 }]> = {
    'song.json': [strToU8(JSON.stringify(forFile, null, 1)), { level: 6 }],
    [audioName]: [audioFile.bytes, { level: 0 }],
  };
  if (opts.readme !== false) files['LIESMICH.txt'] = [strToU8(readme(song, audioName)), { level: 6 }];
  return zipSync(files);
}

/** Nur die Beatmap (mit Metadaten) als JSON-Text. */
export function exportChartJson(song: SongFile): string {
  return JSON.stringify(song, null, 1);
}

export function packageFileName(song: SongFile, ext = PACKAGE_EXT): string {
  return `${song.meta.id}.${ext}`;
}

// ------------------------------------------------------------------ Import

export interface ImportedPackage {
  song: SongFile;
  audio: Uint8Array;
  ext: string;
  mime: string;
}

const isZip = (b: Uint8Array): boolean => b.length >= 4 && b[0] === 0x50 && b[1] === 0x4b && (b[2] === 0x03 || b[2] === 0x05) && (b[3] === 0x04 || b[3] === 0x06);

/** Liest und prüft ein .photone-Paket. Wirft verständliche Fehler (deutsch). */
export function importPackage(bytes: Uint8Array): ImportedPackage {
  if (!(bytes instanceof Uint8Array) || bytes.length === 0) throw new Error('Leere Datei.');
  if (bytes.length > MAX_PACKAGE_BYTES) throw new Error(`Paket zu groß (max. ${MAX_PACKAGE_BYTES / 1024 / 1024} MB).`);
  if (!isZip(bytes)) throw new Error('Keine gültige .photone-Datei (kein ZIP-Archiv).');
  let count = 0;
  let total = 0;
  let tooBig = '';
  const filter = (f: UnzipFileInfo): boolean => {
    count++;
    const name = f.name;
    if (name.endsWith('/') || name.includes('..') || name.startsWith('__MACOSX')) return false;
    const base = name.split('/').pop() ?? name;
    const wanted = base === 'song.json' || isAudioName(base);
    if (!wanted) return false;
    const limit = base === 'song.json' ? MAX_SONG_JSON_BYTES : MAX_AUDIO_BYTES;
    if (f.originalSize > limit) {
      tooBig = base;
      return false;
    }
    total += f.originalSize;
    return total <= MAX_AUDIO_BYTES + MAX_SONG_JSON_BYTES;
  };
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(bytes, { filter });
  } catch {
    throw new Error('Das Paket ist beschädigt und kann nicht entpackt werden.');
  }
  if (count > MAX_ENTRIES * 8) throw new Error('Das Paket enthält zu viele Dateien.');
  if (tooBig) throw new Error(`„${tooBig}“ ist zu groß.`);
  const names = Object.keys(files);
  const songName = names.find(n => (n.split('/').pop() ?? n) === 'song.json');
  if (!songName) throw new Error('song.json fehlt im Paket.');
  const jsonBytes = files[songName];
  if (jsonBytes.length > MAX_SONG_JSON_BYTES) throw new Error('song.json ist zu groß.');
  let raw: unknown;
  try {
    raw = JSON.parse(strFromU8(jsonBytes));
  } catch {
    throw new Error('song.json ist kein gültiges JSON.');
  }
  const audioRef = raw && typeof raw === 'object' && (raw as SongFile).meta && typeof (raw as SongFile).meta.audio === 'string' ? (raw as SongFile).meta.audio.split('/').pop() ?? '' : '';
  const audioName = names.find(n => (n.split('/').pop() ?? n) === audioRef && isAudioName(n)) ?? names.find(n => isAudioName(n));
  if (!audioName) throw new Error('Audiodatei fehlt im Paket.');
  const audio = files[audioName];
  if (!audio.length) throw new Error('Audiodatei im Paket ist leer.');
  if (audio.length > MAX_AUDIO_BYTES) throw new Error('Audiodatei im Paket ist zu groß.');
  const song = sanitizeSong(raw);
  const ext = extOf(audioName);
  return { song, audio, ext, mime: mimeForExt(ext) };
}

/** Andere ID vergeben (Kollision beim Import). */
export function withNewId(song: SongFile, id: string): SongFile {
  if (!SONG_ID_RE.test(id)) throw new Error('Ungültige Song-ID.');
  return { ...song, meta: { ...song.meta, id, audio: `audio:${id}` } };
}
