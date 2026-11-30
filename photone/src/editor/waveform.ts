// Wellenform-Spitzen für die Zeitleiste (DOM-frei). Ein Wert je Zeitschritt: max |Sample| über alle Kanäle.

export interface Peaks {
  data: Float32Array;
  /** Werte pro Sekunde (Pufferzeit). */
  perSec: number;
  /** Normierungsfaktor wurde angewandt (lautester Wert = 1). */
  max: number;
}

export function computePeaks(channels: Float32Array[], sampleRate: number, perSec = 120): Peaks {
  const len = channels[0]?.length ?? 0;
  const step = Math.max(1, Math.round(sampleRate / perSec));
  const n = Math.ceil(len / step);
  const data = new Float32Array(n);
  let max = 0;
  for (const ch of channels) {
    for (let i = 0; i < n; i++) {
      const a = i * step;
      const b = Math.min(len, a + step);
      let m = data[i];
      for (let k = a; k < b; k += 2) {
        const v = ch[k] < 0 ? -ch[k] : ch[k];
        if (v > m) m = v;
      }
      data[i] = m;
      if (m > max) max = m;
    }
  }
  if (max > 0) {
    // leicht komprimieren, damit leise Passagen sichtbar bleiben
    for (let i = 0; i < n; i++) data[i] = Math.sqrt(data[i] / max);
  }
  return { data, perSec: sampleRate / step, max };
}

/** Größter Spitzenwert im Zeitbereich [t0, t1) (s). */
export function peakIn(p: Peaks, t0: number, t1: number): number {
  let i0 = Math.floor(Math.min(t0, t1) * p.perSec);
  let i1 = Math.ceil(Math.max(t0, t1) * p.perSec);
  if (i1 <= 0 || i0 >= p.data.length) return 0;
  i0 = Math.max(0, i0);
  i1 = Math.min(p.data.length, Math.max(i1, i0 + 1));
  let m = 0;
  for (let i = i0; i < i1; i++) if (p.data[i] > m) m = p.data[i];
  return m;
}
