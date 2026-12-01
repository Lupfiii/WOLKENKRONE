// Brücke Analyse -> Beatmap: wandelt erkannte Audio-Ereignisse in Chart-Kandidaten mit musikalischer Gewichtung.
import type { GenCandidate, GenInput } from '../core/chartgen';
import { TempoMap } from '../core/tempo';
import type { SongSection, SongTiming } from '../core/types';
import { SECTION_LABEL, type EventKind, type SongAnalysis } from './engine';

export type Profile = 'drive' | 'vocal' | 'balanced';

/** Rollengewichte je Profil: treibende Genres folgen Kick/Bass, gesangsorientierte der Melodie/Stimme. */
export const PROFILE_WEIGHTS: Record<Profile, Record<EventKind, number>> = {
  drive: { kick: 0.95, bass: 0.9, snare: 0.8, melody: 0.8, hat: 0.25 },
  vocal: { melody: 1, snare: 0.72, kick: 0.6, bass: 0.55, hat: 0.2 },
  balanced: { melody: 0.92, kick: 0.85, snare: 0.8, bass: 0.7, hat: 0.22 },
};

const DRIVE_GENRES = /techno|hardstyle|hard|house|edm|trance|drum|dnb|bass|dubstep|electro|rave|club/i;
const VOCAL_GENRES = /pop|rock|indie|singer|soul|r&b|rnb|hip|rap|folk|ballad|schlager|country|jazz|lo-?fi|acoustic/i;

export function chooseProfile(an: Pick<SongAnalysis, 'percussiveRatio' | 'events'>, genre = ''): Profile {
  if (DRIVE_GENRES.test(genre)) return 'drive';
  if (VOCAL_GENRES.test(genre)) return 'vocal';
  const mel = an.events.filter(e => e.kind === 'melody').length;
  const kick = an.events.filter(e => e.kind === 'kick').length;
  if (an.percussiveRatio > 0.58 || kick > mel * 1.6) return 'drive';
  if (an.percussiveRatio < 0.45 || mel > kick * 1.4) return 'vocal';
  return 'balanced';
}

export function timingFromAnalysis(an: SongAnalysis, beatsPerBar = 4): SongTiming {
  return { offsetSec: Math.round(an.downbeat * 10000) / 10000, tempo: an.tempo.length ? an.tempo : [{ beat: 0, bpm: an.bpm }], beatsPerBar };
}

export function sectionsFromAnalysis(an: SongAnalysis, timing: SongTiming): SongSection[] {
  const tm = new TempoMap(timing);
  const out: SongSection[] = [];
  const counts: Record<string, number> = {};
  for (const s of an.sections) {
    const beat = Math.max(0, Math.round(tm.beat(Math.max(s.start, timing.offsetSec)) / timing.beatsPerBar) * timing.beatsPerBar);
    if (out.length && Math.abs(out[out.length - 1].beat - beat) < 1e-6) continue;
    counts[s.kind] = (counts[s.kind] ?? 0) + 1;
    const label = SECTION_LABEL[s.kind] + (counts[s.kind] > 1 && s.kind !== 'outro' && s.kind !== 'intro' ? ` ${counts[s.kind]}` : '');
    // Drops bekommen volle Energie (höchste Dichte), Breaks deutlich weniger
    const energy = s.kind === 'drop' ? Math.max(0.9, s.energy) : s.kind === 'break' ? Math.min(0.35, s.energy) : s.kind === 'build' ? Math.max(0.55, s.energy) : s.energy;
    out.push({ beat, name: label, energy: Math.round(energy * 100) / 100 });
  }
  if (!out.length || out[0].beat > 0) out.unshift({ beat: 0, name: 'Intro', energy: 0.4 });
  return out;
}

/**
 * Kandidaten aus Ereignissen: Stärke × Profilgewicht; gleichzeitige kräftige Ereignisse (z. B. Kick + Crash/Snare
 * + Einsatz der Melodie) und Drop-Anfänge werden zu Akzenten; Ereignisse in stillen Passagen entfallen.
 */
export function candidatesFromAnalysis(an: SongAnalysis, timing: SongTiming, profile: Profile): GenCandidate[] {
  const tm = new TempoMap(timing);
  const w = PROFILE_WEIGHTS[profile];
  const evs = an.events.filter(e => !an.silences.some(([a, b]) => e.t > a && e.t < b));
  // Akzente: gleichzeitig (≤ 25 ms) mehrere starke Klassen oder sehr starkes Einzelereignis
  const strongCut = [...evs.map(e => e.strength)].sort((a, b) => a - b)[Math.floor(evs.length * 0.92)] ?? 1;
  const dropStarts = an.sections.filter(s => s.kind === 'drop').map(s => s.start);
  const out: GenCandidate[] = [];
  for (let i = 0; i < evs.length; i++) {
    const e = evs[i];
    let together = 0;
    for (let j = i - 3; j <= i + 3; j++) if (j !== i && evs[j] && Math.abs(evs[j].t - e.t) < 0.025 && evs[j].strength > 0.45) together++;
    const atDrop = dropStarts.some(d => Math.abs(d - e.t) < 0.12);
    const accent = (e.strength >= strongCut && e.kind !== 'hat') || (together >= 2 && e.strength > 0.55) || (atDrop && (e.kind === 'kick' || e.kind === 'snare'));
    const beat = tm.beat(e.t);
    if (beat < -0.25) continue;
    out.push({
      beat,
      dur: e.dur > 0 ? e.dur / tm.secondsPerBeat(beat) : 0,
      pitch: e.pitch,
      strength: e.strength,
      source: e.kind,
      weight: w[e.kind],
      accent,
      role: e.kind === 'melody' ? 'vocal' : e.kind,
    });
  }
  return out.sort((a, b) => a.beat - b.beat);
}

export function genInputFromAnalysis(an: SongAnalysis, timing: SongTiming, sections: SongSection[], profile: Profile, seed: number): GenInput {
  const tm = new TempoMap(timing);
  return {
    candidates: candidatesFromAnalysis(an, timing, profile),
    sections: sections.map(s => ({ beat: s.beat, name: s.name, energy: s.energy })),
    beatsPerBar: timing.beatsPerBar,
    totalBeats: Math.floor(tm.beat(an.durationSec)),
    bpm: an.bpm,
    seed,
  };
}
