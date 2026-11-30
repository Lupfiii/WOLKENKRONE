// Baut aus den Kompositionsdaten (tools/charts/events/*.json) die Songdateien mit allen Schwierigkeitsgraden
// und den Katalog public/songs/index.json.   npm run charts [-- id ...]
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROLE_PITCH, generateAll, type GenCandidate, type GenInput } from '../../src/core/chartgen';
import { SONG_FORMAT, SONG_FORMAT_VERSION, validateSongFile, type SongFile } from '../../src/core/types';
import { chartStats } from '../../src/core/chart';
import { TempoMap } from '../../src/core/tempo';
import type { EventsFile } from '../music/render';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
const eventsDir = join(here, 'events');
const songsDir = join(root, 'public/songs');

const MELODIC = new Set(['lead', 'vocal', 'bass', 'arp', 'keys', 'guitar', 'chords', 'pad']);

export function candidatesFromEvents(ev: EventsFile): GenCandidate[] {
  const out: GenCandidate[] = [];
  for (const t of ev.tracks) {
    if (t.weight <= 0) continue;
    if (MELODIC.has(t.role)) {
      // Akkorde: höchste Stimme als Melodieton
      const byBeat = new Map<number, [number, number, number, number, number]>();
      for (const n of t.notes) {
        const k = Math.round(n[0] * 1000);
        const prev = byBeat.get(k);
        if (!prev || n[2] > prev[2]) byBeat.set(k, n);
      }
      for (const n of byBeat.values()) {
        out.push({ beat: n[0], dur: n[1], pitch: n[2], strength: n[3], source: t.id, weight: t.weight, accent: n[4] === 1, role: t.role });
      }
    } else {
      for (const n of t.notes) {
        const isRoll = false;
        out.push({
          beat: n[0],
          dur: 0,
          pitch: ROLE_PITCH[t.role] ?? 60,
          strength: n[3],
          source: t.id,
          weight: isRoll ? t.weight * 0.4 : t.weight,
          accent: n[4] === 1 || t.role === 'cymbal' || (t.role === 'fx' && n[1] <= 1),
          role: t.role,
        });
      }
    }
  }
  return out.sort((a, b) => a.beat - b.beat);
}

export function buildSong(ev: EventsFile): SongFile {
  const input: GenInput = {
    candidates: candidatesFromEvents(ev),
    sections: ev.sections.map(s => ({ beat: s.bar * ev.beatsPerBar, name: s.name, energy: s.energy })),
    beatsPerBar: ev.beatsPerBar,
    totalBeats: ev.bars * ev.beatsPerBar,
    bpm: ev.bpm,
    seed: ev.meta.cover.seed,
  };
  const charts = generateAll(input, ev.meta.levels);
  const spb = 60 / ev.bpm;
  return {
    format: SONG_FORMAT,
    version: SONG_FORMAT_VERSION,
    meta: {
      id: ev.id,
      title: ev.meta.title,
      artist: ev.meta.artist,
      genre: ev.meta.genre,
      bpm: ev.bpm,
      durationSec: Math.round(ev.durationSec * 100) / 100,
      audio: 'audio.mp3',
      preview: 'preview.mp3',
      previewStartSec: Math.round((ev.offsetSec + ev.meta.previewBar * ev.beatsPerBar * spb) * 1000) / 1000,
      palette: ev.meta.palette,
      cover: ev.meta.cover,
      blurb: ev.meta.blurb,
      license: 'CC0 1.0 – Eigenproduktion PHOTONE Studio',
      credits: `Komposition, Klangsynthese und Mix: PHOTONE Studio (Künstlername „${ev.meta.artist}“)`,
      unlockLevel: ev.meta.unlockLevel,
    },
    timing: { offsetSec: ev.offsetSec, tempo: [{ beat: 0, bpm: ev.bpm }], beatsPerBar: ev.beatsPerBar },
    sections: ev.sections.map(s => ({ beat: s.bar * ev.beatsPerBar, name: s.name, energy: s.energy })),
    charts,
  };
}

function main(): void {
  const args = process.argv.slice(2).filter(a => !a.startsWith('--'));
  const files = readdirSync(eventsDir).filter(f => f.endsWith('.json'));
  for (const f of files) {
    const id = f.replace(/\.json$/, '');
    if (args.length && !args.includes(id)) continue;
    const ev = JSON.parse(readFileSync(join(eventsDir, f), 'utf8')) as EventsFile;
    const song = buildSong(ev);
    const errs = validateSongFile(song);
    if (errs.length) throw new Error(`${id}: ${errs.slice(0, 5).join('; ')}`);
    mkdirSync(join(songsDir, id), { recursive: true });
    writeFileSync(join(songsDir, id, 'song.json'), JSON.stringify(song));
    const tm = new TempoMap(song.timing);
    const line = song.charts.map(c => {
      const st = chartStats(c, tm);
      return `${c.id[0].toUpperCase()}${c.level}: ${st.notes}n ${st.nps.toFixed(1)}nps (H${st.holds} S${st.swipes} C${st.chords})`;
    });
    console.log(`${id.padEnd(20)} ${line.join(' | ')}`);
  }
  // Katalog
  const entries = readdirSync(songsDir, { withFileTypes: true })
    .filter(d => d.isDirectory() && existsSync(join(songsDir, d.name, 'song.json')))
    .map(d => JSON.parse(readFileSync(join(songsDir, d.name, 'song.json'), 'utf8')) as SongFile)
    .sort((a, b) => (a.meta.unlockLevel ?? 0) - (b.meta.unlockLevel ?? 0) || a.meta.bpm - b.meta.bpm);
  const catalog = {
    format: 'photone.catalog',
    version: 1,
    songs: entries.map(s => ({
      id: s.meta.id,
      path: `songs/${s.meta.id}/song.json`,
      title: s.meta.title,
      artist: s.meta.artist,
      genre: s.meta.genre,
      bpm: s.meta.bpm,
      durationSec: s.meta.durationSec,
      palette: s.meta.palette,
      cover: s.meta.cover,
      blurb: s.meta.blurb,
      unlockLevel: s.meta.unlockLevel ?? 0,
      levels: Object.fromEntries(s.charts.map(c => [c.id, c.level])),
      preview: `songs/${s.meta.id}/${s.meta.preview}`,
      previewStartSec: s.meta.previewStartSec,
    })),
  };
  writeFileSync(join(songsDir, 'index.json'), JSON.stringify(catalog, null, 1));
  console.log(`Katalog: ${catalog.songs.length} Songs`);
}

main();
