// Bewertet die Analyse-Engine 2.0 an den eingebauten Songs (bekannte Notendaten = Ground Truth).
//   npx tsx tools/charts/engine-eval.ts [id ...]
// Kennzahlen je Ereignisklasse: Recall (Anteil echter Noten mit erkanntem Ereignis ≤ 30 ms),
// Precision (Anteil erkannter Ereignisse mit echter Note irgendeiner Spur ≤ 30 ms), mittlerer Zeitversatz.
import { decodeMono } from './decode';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { analyzeSong, EVENT_KINDS, type EventKind } from '../../src/analysis/engine';
import type { EventsFile } from '../music/render';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
const ROLE_KIND: Record<string, EventKind> = { kick: 'kick', snare: 'snare', clap: 'snare', hat: 'hat', bass: 'bass', lead: 'melody', vocal: 'melody', keys: 'melody', arp: 'melody', guitar: 'melody' };


async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const ids = readdirSync(join(here, 'events')).map(f => f.replace('.json', '')).filter(id => !args.length || args.includes(id));
  const summary: Record<string, unknown>[] = [];
  const agg: Record<string, { tp: number; n: number; dp: number; dn: number; off: number[] }> = {};
  for (const id of ids) {
    const ev = JSON.parse(readFileSync(join(here, 'events', `${id}.json`), 'utf8')) as EventsFile;
    const t0 = Date.now();
    const pcm = decodeMono(join(root, 'public/songs', id, 'audio.mp3'));
    const an = await analyzeSong(pcm, 44100);
    const ms = Date.now() - t0;
    const spb = 60 / ev.bpm;
    const gt: Record<EventKind, number[]> = { kick: [], snare: [], hat: [], bass: [], melody: [] };
    const all: number[] = [];
    for (const tr of ev.tracks) {
      if (tr.ghost) continue;
      const k = ROLE_KIND[tr.role];
      for (const n of tr.notes) {
        const t = ev.offsetSec + n[0] * spb;
        all.push(t);
        if (k && n[3] >= 0.5) gt[k].push(t);
      }
    }
    all.sort((a, b) => a - b);
    const near = (arr: number[], t: number, tol: number): number => {
      let lo = 0;
      let hi = arr.length - 1;
      while (lo < hi) {
        const m = (lo + hi) >> 1;
        if (arr[m] < t) lo = m + 1;
        else hi = m;
      }
      let best = Infinity;
      for (const j of [lo - 1, lo, lo + 1]) if (j >= 0 && j < arr.length && Math.abs(arr[j] - t) < Math.abs(best)) best = arr[j] - t;
      return Math.abs(best) <= tol ? best : NaN;
    };
    const row: Record<string, unknown> = { id, bpm: ev.bpm, detected: an.bpm, ms, perc: +an.percussiveRatio.toFixed(2), sections: an.sections.map(s => s.kind[0]).join('') };
    for (const k of EVENT_KINDS) {
      const det = an.events.filter(e => e.kind === k).map(e => e.t);
      const g = [...new Set(gt[k].map(t => Math.round(t * 1000) / 1000))].sort((a, b) => a - b);
      let tp = 0;
      const offs: number[] = [];
      for (const t of g) {
        const d = near(det, t, 0.03);
        if (Number.isFinite(d)) {
          tp++;
          offs.push(d * 1000);
        }
      }
      let dp = 0;
      for (const t of det) if (Number.isFinite(near(all, t, 0.03))) dp++;
      const a = (agg[k] ??= { tp: 0, n: 0, dp: 0, dn: 0, off: [] });
      a.tp += tp;
      a.n += g.length;
      a.dp += dp;
      a.dn += det.length;
      a.off.push(...offs);
      row[k] = g.length ? `R${Math.round((tp / g.length) * 100)} P${det.length ? Math.round((dp / det.length) * 100) : 0}` : `– P${det.length ? Math.round((dp / det.length) * 100) : 0}`;
    }
    summary.push(row);
    console.log(JSON.stringify(row));
  }
  const med = (a: number[]): number => (a.length ? [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)] : NaN);
  console.log('\nGesamt:');
  for (const k of EVENT_KINDS) {
    const a = agg[k];
    if (!a) continue;
    console.log(`  ${k.padEnd(7)} Recall ${((a.tp / Math.max(1, a.n)) * 100).toFixed(0)} %  Precision ${((a.dp / Math.max(1, a.dn)) * 100).toFixed(0)} %  Median-Versatz ${med(a.off).toFixed(1)} ms  (${a.dn} erkannt)`);
  }
  writeFileSync(join(here, 'engine-eval.json'), JSON.stringify({ summary, agg: Object.fromEntries(Object.entries(agg).map(([k, a]) => [k, { recall: a.tp / Math.max(1, a.n), precision: a.dp / Math.max(1, a.dn), medianOffsetMs: med(a.off) }])) }, null, 1));
}

main().catch(e => {
  console.error(e);
  process.exit(1);
});
