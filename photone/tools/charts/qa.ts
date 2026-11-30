// Beatmap-QA: prüft jede Songdatei gegen das tatsächlich kodierte Audio (MP3 → PCM via ffmpeg).
//  1. Synchronität: Abstand jeder Note zum nächsten erkannten Onset (Spektralfluss).
//  2. Tempo-Erkennung: geschätztes BPM vs. Soll (validiert zugleich den Editor-Algorithmus).
//  3. Spielbarkeit: gleichzeitige Berührungen, Noten in gehaltenen Spuren, Mindestabstände, Dichte.
//   npm run qa [-- id ...]      (Exit-Code 1 bei harten Fehlern)
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { estimateTempo, onsetEnvelope, pickOnsets } from '../../src/analysis/audio';
import { makeRuntimeNotes } from '../../src/core/chart';
import { TempoMap } from '../../src/core/tempo';
import { validateSongFile, type SongFile } from '../../src/core/types';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
const songsDir = join(root, 'public/songs');
const SR = 44100;
/** Korrektur der Onset-Latenz des Spektralfluss-Detektors (empirisch, siehe tests/analysis.test.ts). */
export const ONSET_LATENCY_SEC = 0.0;

function decode(file: string): Float32Array {
  const buf = execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-i', file, '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-'], { maxBuffer: 1024 * 1024 * 400 });
  return new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4);
}

interface Report {
  id: string;
  bpm: number;
  detectedBpm: number;
  tempoOk: boolean;
  charts: Array<{ id: string; level: number; notes: number; within20: number; within35: number; medianMs: number; nps: number; peakNps: number; issues: string[] }>;
}

async function main(): Promise<void> {
  const args = process.argv.slice(2).filter(a => !a.startsWith('--'));
  const ids = readdirSync(songsDir).filter(d => existsSync(join(songsDir, d, 'song.json')) && (!args.length || args.includes(d)));
  const reports: Report[] = [];
  let hardFail = false;
  for (const id of ids) {
    const song = JSON.parse(readFileSync(join(songsDir, id, 'song.json'), 'utf8')) as SongFile;
    const errs = validateSongFile(song);
    if (errs.length) {
      console.error(`✖ ${id}: ungültig: ${errs.join('; ')}`);
      hardFail = true;
      continue;
    }
    const pcm = decode(join(songsDir, id, song.meta.audio));
    const oe = await onsetEnvelope(pcm, SR, { hop: 256, size: 1024 });
    const onsets = pickOnsets(oe, { delta: 0.03, waitSec: 0.03 }).map(o => o.t + ONSET_LATENCY_SEC);
    const tempo = estimateTempo(oe, { min: 70, max: 200 });
    const bpm = song.meta.bpm;
    const ratio = tempo.bpm / bpm;
    const tempoOk = Math.abs(ratio - 1) < 0.01;
    const tm = new TempoMap(song.timing);
    const rep: Report = { id, bpm, detectedBpm: tempo.bpm, tempoOk, charts: [] };
    for (const ch of song.charts) {
      const notes = makeRuntimeNotes(ch, tm);
      const offs: number[] = [];
      let j = 0;
      for (const n of notes) {
        while (j + 1 < onsets.length && onsets[j + 1] <= n.t) j++;
        const cands = [onsets[j], onsets[j + 1]].filter(x => x !== undefined);
        let best = Infinity;
        for (const c of cands) if (Math.abs(c - n.t) < Math.abs(best)) best = c - n.t;
        offs.push(best);
      }
      const abs = offs.map(Math.abs);
      const within20 = abs.filter(a => a <= 0.02).length / Math.max(1, abs.length);
      const within35 = abs.filter(a => a <= 0.035).length / Math.max(1, abs.length);
      const near = offs.filter(o => Math.abs(o) <= 0.035).sort((a, b) => a - b);
      const medianMs = near.length ? near[Math.floor(near.length / 2)] * 1000 : NaN;
      // Spielbarkeit
      const issues: string[] = [];
      let simul = 0, inHold = 0, tight = 0;
      for (let i = 0; i < notes.length; i++) {
        const n = notes[i];
        const active = notes.filter(o => o !== n && ((Math.abs(o.t - n.t) < 0.004) || (o.type === 'hold' && o.t < n.t + 0.004 && o.end > n.t - 0.004)));
        if (active.length >= 2) simul++;
        if (active.some(o => o.lane === n.lane && o.type === 'hold' && o.t < n.t - 0.004)) inHold++;
        const prevSame = notes.slice(0, i).reverse().find(o => o.lane === n.lane);
        if (prevSame && n.t - prevSame.end < 0.1) tight++;
      }
      if (simul) issues.push(`${simul}× mehr als 2 gleichzeitige Berührungen`);
      if (inHold) issues.push(`${inHold}× Note in gehaltener Spur`);
      if (tight) issues.push(`${tight}× Abstand < 100 ms in derselben Spur`);
      const times = notes.map(n => n.t);
      const len = Math.max(1, times[times.length - 1] - times[0]);
      let peak = 0;
      for (let a = 0, b = 0; b < times.length; b++) {
        while (times[b] - times[a] > 2) a++;
        peak = Math.max(peak, (b - a + 1) / 2);
      }
      if (simul || inHold) hardFail = true;
      rep.charts.push({ id: ch.id, level: ch.level, notes: notes.length, within20, within35, medianMs, nps: notes.length / len, peakNps: peak, issues });
    }
    reports.push(rep);
    console.log(`\n${tempoOk ? '✔' : '⚠'} ${id}  BPM soll ${bpm} · erkannt ${tempo.bpm.toFixed(2)} (Konfidenz ${tempo.confidence.toFixed(2)})`);
    for (const c of rep.charts) {
      console.log(`   ${c.id.padEnd(8)} L${String(c.level).padStart(2)}  ${String(c.notes).padStart(4)} Noten  ≤20 ms: ${(c.within20 * 100).toFixed(0)}%  ≤35 ms: ${(c.within35 * 100).toFixed(0)}%  Median ${c.medianMs.toFixed(1)} ms  ${c.nps.toFixed(2)} nps (Spitze ${c.peakNps.toFixed(1)})${c.issues.length ? '  ⚠ ' + c.issues.join(', ') : ''}`);
    }
  }
  // Bericht zusammenführen (Einzelläufe überschreiben nur ihre Songs)
  const reportPath = join(here, 'qa-report.json');
  let merged: Report[] = [];
  try {
    merged = JSON.parse(readFileSync(reportPath, 'utf8')) as Report[];
  } catch {
    merged = [];
  }
  const ran = new Set(reports.map(r => r.id));
  merged = [...merged.filter(r => !ran.has(r.id) && existsSync(join(songsDir, r.id, 'song.json'))), ...reports].sort((a, b) => a.id.localeCompare(b.id));
  writeFileSync(reportPath, JSON.stringify(merged, null, 1));
  if (hardFail) {
    console.error('\nQA: harte Fehler gefunden.');
    process.exit(1);
  }
  console.log('\nQA bestanden (Bericht: tools/charts/qa-report.json).');
}

main().catch(e => {
  console.error(e);
  process.exit(1);
});
