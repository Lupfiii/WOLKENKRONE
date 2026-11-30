// PHOTONE Studio – Render-CLI.
//   npm run music                -> alle Songs rendern
//   npm run music -- neon-drift  -> einzelne Songs
//   npm run music -- --probe     -> Sync-Probe (Klick bei exakt 0,5 s) erzeugen
// Ausgabe: public/songs/<id>/audio.mp3 + preview.mp3, tools/charts/events/<id>.json
import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, writeFileSync, existsSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { SR, Stereo, encodeWav } from './dsp';
import { renderSong } from './mix';
import type { Song, SongDef } from './song';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
const outTmp = join(here, '.out');
const songsDir = join(here, 'songs');
const eventsDir = join(root, 'tools/charts/events');
const publicSongs = join(root, 'public/songs');

export interface EventsFile {
  id: string;
  bpm: number;
  beatsPerBar: number;
  bars: number;
  offsetSec: number;
  durationSec: number;
  meta: SongDef['meta'];
  sections: SongDef['sections'];
  tracks: Array<{ id: string; role: string; weight: number; ghost: boolean; notes: Array<[number, number, number, number, number]> }>;
  render: { lufs: number; peakDb: number };
}

function ffmpeg(args: string[]): void {
  execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: 'inherit' });
}

async function loadSong(file: string): Promise<SongDef> {
  const mod = (await import(pathToFileURL(join(songsDir, file)).href)) as { default: () => Song };
  return mod.default().def;
}

function writeProbe(): void {
  // 1,5 s: Stille, Klick (1 Sample + kurzer Abfall) bei exakt 0,5 s – misst Encoder-/Decoder-Versatz im Browser.
  const n = Math.round(1.5 * SR);
  const s = new Stereo(n);
  const at = Math.round(0.5 * SR);
  for (let i = 0; i < 40; i++) {
    const v = (i === 0 ? 0.95 : 0.95 * Math.exp(-i / 6)) * (i % 2 ? -1 : 1);
    s.L[at + i] = v;
    s.R[at + i] = v;
  }
  mkdirSync(outTmp, { recursive: true });
  const wav = join(outTmp, 'probe.wav');
  writeFileSync(wav, encodeWav(s));
  mkdirSync(join(root, 'public/audio'), { recursive: true });
  ffmpeg(['-i', wav, '-codec:a', 'libmp3lame', '-q:a', '2', join(root, 'public/audio/sync-probe.mp3')]);
  console.log('Sync-Probe geschrieben: public/audio/sync-probe.mp3');
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  if (args.includes('--probe')) {
    writeProbe();
    return;
  }
  const files = readdirSync(songsDir).filter(f => f.endsWith('.ts') && !f.startsWith('_')).sort();
  const wanted = args.filter(a => !a.startsWith('--'));
  const sel = wanted.length ? files.filter(f => wanted.includes(f.replace(/\.ts$/, ''))) : files;
  if (!sel.length) throw new Error(`Keine Songs gefunden für: ${wanted.join(', ')}`);
  mkdirSync(outTmp, { recursive: true });
  mkdirSync(eventsDir, { recursive: true });
  for (const f of sel) {
    const def = await loadSong(f);
    const id = def.meta.id;
    console.log(`\n▶ ${id} – ${def.meta.title} (${def.meta.genre}, ${def.bpm} BPM, ${def.bars} Takte)`);
    const { mix, report } = renderSong(def, s => console.log(s));
    const wav = join(outTmp, `${id}.wav`);
    writeFileSync(wav, encodeWav(mix));
    const dir = join(publicSongs, id);
    mkdirSync(dir, { recursive: true });
    ffmpeg(['-i', wav, '-codec:a', 'libmp3lame', '-q:a', '2', '-ar', '44100', join(dir, 'audio.mp3')]);
    const spb = 60 / def.bpm;
    const pStart = def.leadIn + def.meta.previewBar * def.beatsPerBar * spb;
    ffmpeg(['-ss', pStart.toFixed(3), '-t', '22', '-i', wav, '-af', 'afade=t=in:d=0.8,afade=t=out:st=19.5:d=2.5', '-codec:a', 'libmp3lame', '-q:a', '5', join(dir, 'preview.mp3')]);
    const ev: EventsFile = {
      id,
      bpm: def.bpm,
      beatsPerBar: def.beatsPerBar,
      bars: def.bars,
      offsetSec: def.leadIn,
      durationSec: report.durationSec,
      meta: def.meta,
      sections: def.sections,
      tracks: def.tracks.map(t => ({
        id: t.id,
        role: t.role,
        weight: t.chart.weight ?? defaultWeight(t.role),
        ghost: !!t.ghost,
        notes: [...t.notes].sort((a, b) => a.b - b.b).map(n => [round(n.b), round(n.d), n.p, round(n.v), n.accent || n.tag === 'accent' ? 1 : 0] as [number, number, number, number, number]),
      })),
      render: { lufs: report.lufs, peakDb: report.peakDb },
    };
    writeFileSync(join(eventsDir, `${id}.json`), JSON.stringify(ev));
    const kb = (p: string): number => Math.round(statSync(p).size / 1024);
    console.log(`  Bänder: ${Object.entries(report.bands).map(([k, v]) => `${k} ${v}`).join(' · ')}`);
    console.log(`  ✔ ${report.durationSec.toFixed(1)} s · ${report.lufs} LUFS · Peak ${report.peakDb} dBFS · ${(report.renderMs / 1000).toFixed(1)} s Renderzeit · MP3 ${kb(join(dir, 'audio.mp3'))} KB`);
  }
  if (!existsSync(join(root, 'public/audio/sync-probe.mp3'))) writeProbe();
}

function defaultWeight(role: string): number {
  switch (role) {
    case 'lead':
    case 'vocal':
      return 1;
    case 'kick':
    case 'snare':
    case 'clap':
      return 0.7;
    case 'bass':
    case 'arp':
    case 'guitar':
    case 'keys':
      return 0.6;
    case 'chords':
    case 'pad':
      return 0.4;
    default:
      return 0.2;
  }
}

const round = (x: number): number => Math.round(x * 10000) / 10000;

main().catch(e => {
  console.error(e);
  process.exit(1);
});
