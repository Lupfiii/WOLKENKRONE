// Analyse eines dekodierten Songs für den Editor (DOM-frei: arbeitet auf Kanaldaten).
// Ergebnis: Tempo-Vorschlag (BPM, Taktanfang, Sicherheit, Alternativen), Onsets und RMS für den Autochart.
import { toMono } from '../analysis/audio';
import { analyzeSong, EngineCancelled, type SongAnalysis } from '../analysis/engine';
import type { AnalysisData } from './autochart';
import { normalizeOffset } from './autochart';

export interface TempoSuggestion {
  bpm: number;
  /** Zeit (s, Songzeit) des ersten Taktanfangs ≥ 0. */
  offsetSec: number;
  confidence: number;
  candidates: Array<{ bpm: number; score: number }>;
}

export interface AnalysisResult {
  data: AnalysisData;
  tempo: TempoSuggestion;
  /** Hinweise für die Oberfläche (z. B. „kaum Rhythmus erkannt“). */
  warnings: string[];
}

export class AnalysisCancelled extends Error {
  constructor() {
    super('Analyse abgebrochen');
  }
}

export interface AnalyzeOptions {
  onProgress?: (p: number) => void;
  /** Wird bei jedem Zwischenschritt geprüft; true bricht ab. */
  isCancelled?: () => boolean;
  /** Song-Zeit = Puffer-Zeit − shift (Decoder-Versatz). */
  shiftSec?: number;
  yieldEvery?: number;
  beatsPerBar?: number;
}

/** Größter Absolutwert (Stille-Erkennung). */
export function peakLevel(mono: Float32Array): number {
  let m = 0;
  for (let i = 0; i < mono.length; i += 7) {
    const v = Math.abs(mono[i]);
    if (v > m) m = v;
  }
  return m;
}

export async function analyzeChannels(channels: Float32Array[], sampleRate: number, o: AnalyzeOptions = {}): Promise<AnalysisResult> {
  if (!channels.length || !channels[0].length) throw new Error('Die Audiodatei enthält keine Samples.');
  const mono = toMono(channels);
  const durationSec = mono.length / sampleRate;
  if (durationSec < 5) throw new Error('Die Audiodatei ist zu kurz (mindestens 5 Sekunden).');
  if (peakLevel(mono) < 1e-4) throw new Error('Die Audiodatei scheint stumm zu sein.');
  const shift = o.shiftSec ?? 0;
  const bpb = o.beatsPerBar ?? 4;
  let an: SongAnalysis;
  try {
    an = await analyzeSong(mono, sampleRate, {
      beatsPerBar: bpb,
      yieldEvery: o.yieldEvery ?? 300,
      isCancelled: o.isCancelled,
      onProgress: p => o.onProgress?.(p),
    });
  } catch (e) {
    if (e instanceof EngineCancelled) throw new AnalysisCancelled();
    throw e;
  }
  const engine = shiftAnalysis(an, shift);
  const warnings: string[] = [];
  const bpm = Number.isFinite(engine.bpm) && engine.bpm >= 20 && engine.bpm <= 400 ? engine.bpm : 120;
  const onsets = engine.onsets.map(x => ({ t: x.t, strength: x.strength, centroid: 0 }));
  if (onsets.length < 16) warnings.push('Kaum rhythmische Ereignisse erkannt – Tempo bitte von Hand prüfen.');
  if (engine.tempoConfidence < 0.25) warnings.push('Tempo unsicher – Alternativen prüfen oder Tap-Tempo nutzen.');
  if (engine.tempo.length > 1) warnings.push(`Tempowechsel erkannt (${engine.tempo.map(t => t.bpm).join(' → ')} BPM).`);
  o.onProgress?.(1);
  const tempo: TempoSuggestion = {
    bpm: Math.round(bpm * 100) / 100,
    offsetSec: normalizeOffset(engine.downbeat, bpm, bpb),
    confidence: Math.max(0, Math.min(1, engine.tempoConfidence)),
    candidates: engine.tempoCandidates
      .filter(c => Number.isFinite(c.bpm) && c.bpm >= 20 && c.bpm <= 400)
      .map(c => ({ bpm: Math.round(c.bpm * 100) / 100, score: c.score })),
  };
  return {
    // Engine-Frames beginnen bei Pufferzeit 0 -> Songzeit = Pufferzeit − Decoder-Versatz.
    data: { onsets, rms: engine.energy, hopSec: engine.hopSec, rmsStart: -shift, durationSec, engine },
    tempo,
    warnings,
  };
}

/** Verschiebt alle Zeiten einer Analyse von Pufferzeit auf Songzeit (Decoder-Versatz). */
export function shiftAnalysis(an: SongAnalysis, shift: number): SongAnalysis {
  if (!shift) return an;
  return {
    ...an,
    downbeat: an.downbeat - shift,
    beats: an.beats.map(b => b - shift),
    events: an.events.map(e => ({ ...e, t: e.t - shift })),
    onsets: an.onsets.map(e => ({ ...e, t: e.t - shift })),
    sections: an.sections.map(x => ({ ...x, start: Math.max(0, x.start - shift), end: x.end - shift })),
    silences: an.silences.map(([a, b]) => [a - shift, b - shift] as [number, number]),
  };
}
