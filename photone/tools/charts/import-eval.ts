// Blindtest der Import-Pipeline: Jedes eingebaute MP3 wird wie ein fremder Song behandelt (nur Audio).
// Analyse -> Timing/Abschnitte -> Beatmaps mit Qualitätsschleife. Geprüft gegen die echten Kompositionsnoten.
//   npx tsx tools/charts/import-eval.ts [id ...]
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { analyzeSong } from '../../src/analysis/engine';
import { chooseProfile, genInputFromAnalysis, sectionsFromAnalysis, timingFromAnalysis } from '../../src/analysis/candidates';
import { generateWithQuality } from '../../src/core/chartquality';
import { makeRuntimeNotes } from '../../src/core/chart';
import { TempoMap } from '../../src/core/tempo';
import type { EventsFile } from '../music/render';
import { decodeMono } from './decode';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const ids = readdirSync(join(here, 'events')).map(f => f.replace('.json', '')).filter(id => !args.length || args.includes(id));
  const rows: unknown[] = [];
  for (const id of ids) {
    const ev = JSON.parse(readFileSync(join(here, 'events', `${id}.json`), 'utf8')) as EventsFile;
    const pcm = decodeMono(join(root, 'public/songs', id, 'audio.mp3'));
    const an = await analyzeSong(pcm, 44100);
    const timing = timingFromAnalysis(an);
    const sections = sectionsFromAnalysis(an, timing);
    const profile = chooseProfile(an, ev.meta.genre);
    const input = genInputFromAnalysis(an, timing, sections, profile, 7);
    const run = generateWithQuality(input, new TempoMap(timing), an.onsets, an.silences);
    // Ground Truth: echte Noten aller Spuren
    const spb = 60 / ev.bpm;
    const gt = ev.tracks.filter(t => !t.ghost && t.weight > 0).flatMap(t => t.notes.map(n => ev.offsetSec + n[0] * spb)).sort((a, b) => a - b);
    const near = (t: number): boolean => {
      let lo = 0;
      let hi = gt.length - 1;
      while (lo < hi) {
        const m = (lo + hi) >> 1;
        if (gt[m] < t) lo = m + 1;
        else hi = m;
      }
      return [lo - 1, lo].some(j => j >= 0 && j < gt.length && Math.abs(gt[j] - t) <= 0.03);
    };
    const tm = new TempoMap(timing);
    const perDiff = run.charts.map((c, i) => {
      const notes = makeRuntimeNotes(c, tm);
      const real = notes.filter(n => near(n.t)).length / Math.max(1, notes.length);
      const r = run.reports[i];
      return `${c.id[0]}:${notes.length}n real${(real * 100).toFixed(0)}% sync${(r.syncRate * 100).toFixed(0)}% S${r.score}`;
    });
    const downOk = Math.abs(((((an.downbeat - ev.offsetSec) / spb) % 4) + 4) % 4) < 0.15 || Math.abs(((((an.downbeat - ev.offsetSec) / spb) % 4) + 4) % 4 - 4) < 0.15;
    const row = { id, profile, bpm: `${ev.bpm}/${an.bpm}`, downbeat: downOk ? 'ok' : 'versetzt', sections: sections.map(s => s.name).join(','), charts: perDiff, attempts: run.attempts, issues: run.reports.flatMap(r => r.issues) };
    rows.push(row);
    console.log(`${id.padEnd(20)} ${profile.padEnd(8)} BPM ${row.bpm} Takt-1 ${row.downbeat}  ${perDiff.join('  ')}${row.issues.length ? '  ⚠ ' + row.issues.join('; ') : ''}`);
  }
  writeFileSync(join(here, 'import-eval.json'), JSON.stringify(rows, null, 1));
}

main().catch(e => {
  console.error(e);
  process.exit(1);
});
