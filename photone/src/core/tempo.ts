// Tempo-Map: Umrechnung Beat <-> Sekunde (Audio-Zeit) mit stückweise konstantem Tempo.
import type { SongTiming, TempoPoint } from './types';

interface Segment {
  beat: number;
  time: number;
  spb: number; // Sekunden pro Beat
}

export class TempoMap {
  private readonly segs: Segment[];
  readonly offsetSec: number;
  readonly beatsPerBar: number;

  constructor(timing: SongTiming) {
    this.offsetSec = timing.offsetSec;
    this.beatsPerBar = timing.beatsPerBar;
    const pts: TempoPoint[] = [...timing.tempo].sort((a, b) => a.beat - b.beat);
    if (!pts.length || pts[0].beat !== 0) pts.unshift({ beat: 0, bpm: pts[0]?.bpm ?? 120 });
    const segs: Segment[] = [];
    let time = timing.offsetSec;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      if (i > 0) {
        const prev = segs[i - 1];
        time = prev.time + (p.beat - prev.beat) * prev.spb;
      }
      segs.push({ beat: p.beat, time, spb: 60 / p.bpm });
    }
    this.segs = segs;
  }

  /** Beat -> Sekunden in der Audiodatei. Negative Beats nutzen das erste Tempo. */
  time(beat: number): number {
    const s = this.segFromBeat(beat);
    return s.time + (beat - s.beat) * s.spb;
  }

  /** Sekunden -> Beat. */
  beat(time: number): number {
    const s = this.segFromTime(time);
    return s.beat + (time - s.time) / s.spb;
  }

  bpmAt(beat: number): number {
    return 60 / this.segFromBeat(beat).spb;
  }

  secondsPerBeat(beat: number): number {
    return this.segFromBeat(beat).spb;
  }

  private segFromBeat(beat: number): Segment {
    const segs = this.segs;
    let lo = 0;
    let hi = segs.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (segs[mid].beat <= beat) lo = mid;
      else hi = mid - 1;
    }
    return segs[lo];
  }

  private segFromTime(time: number): Segment {
    const segs = this.segs;
    let lo = 0;
    let hi = segs.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (segs[mid].time <= time) lo = mid;
      else hi = mid - 1;
    }
    return segs[lo];
  }
}
