// Analyse eines dekodierten Songs für den Editor (DOM-frei: arbeitet auf Kanaldaten).
// Ergebnis: Tempo-Vorschlag (BPM, Taktanfang, Sicherheit, Alternativen), Onsets und RMS für den Autochart.
import { downbeatOffset, estimateTempo, onsetEnvelope, pickOnsets, toMono } from '../analysis/audio';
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
  const oe = await onsetEnvelope(mono, sampleRate, {
    hop: 512,
    size: 2048,
    yieldEvery: o.yieldEvery ?? 160,
    onProgress: p => {
      if (o.isCancelled?.()) throw new AnalysisCancelled();
      o.onProgress?.(p * 0.9);
    },
  });
  if (o.isCancelled?.()) throw new AnalysisCancelled();
  const warnings: string[] = [];
  const est = estimateTempo(oe, { min: 70, max: 200 });
  o.onProgress?.(0.95);
  const bpm = Number.isFinite(est.bpm) && est.bpm >= 20 && est.bpm <= 400 ? est.bpm : 120;
  const down = downbeatOffset(oe, bpm, est.offsetSec, bpb);
  const onsets = pickOnsets(oe, { delta: 0.05, waitSec: 0.06 }).map(x => ({ ...x, t: x.t - shift }));
  if (onsets.length < 16) warnings.push('Kaum rhythmische Ereignisse erkannt – Tempo bitte von Hand prüfen.');
  if (est.confidence < 0.25) warnings.push('Tempo unsicher – Alternativen prüfen oder Tap-Tempo nutzen.');
  o.onProgress?.(1);
  const tempo: TempoSuggestion = {
    bpm: Math.round(bpm * 100) / 100,
    offsetSec: normalizeOffset(down - shift, bpm, bpb),
    confidence: Math.max(0, Math.min(1, est.confidence)),
    candidates: est.candidates
      .filter(c => Number.isFinite(c.bpm) && c.bpm >= 20 && c.bpm <= 400)
      .map(c => ({ bpm: Math.round(c.bpm * 100) / 100, score: c.score })),
  };
  return {
    // RMS-Frame i deckt [i·hop, i·hop + 2048) ab -> Fenstermitte als Zeitstempel.
    data: { onsets, rms: oe.rms, hopSec: oe.hopSec, rmsStart: 1024 / sampleRate - shift, durationSec },
    tempo,
    warnings,
  };
}
