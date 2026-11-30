import { describe, expect, it } from 'vitest';
import { estimateTempo, onsetEnvelope, pickOnsets } from '../src/analysis/audio';

const SR = 44100;

function clickTrack(bpm: number, seconds: number, phase = 0.2, accentEvery = 4): Float32Array {
  const out = new Float32Array(Math.round(seconds * SR));
  const period = 60 / bpm;
  let k = 0;
  for (let t = phase; t < seconds - 0.1; t += period, k++) {
    const s0 = Math.round(t * SR);
    const amp = k % accentEvery === 0 ? 0.9 : 0.5;
    for (let i = 0; i < 2000 && s0 + i < out.length; i++) {
      out[s0 + i] += Math.sin((2 * Math.PI * 1000 * i) / SR) * amp * Math.exp(-i / 300) + (Math.random() * 2 - 1) * 0.3 * amp * Math.exp(-i / 80);
    }
  }
  return out;
}

describe('Audioanalyse', () => {
  it.each([[256, 1024], [512, 2048]])('findet Onsets zeitgenau (hop %i, Fenster %i)', async (hop, size) => {
    const x = clickTrack(120, 8, 0.25);
    const oe = await onsetEnvelope(x, SR, { hop, size });
    const on = pickOnsets(oe, { delta: 0.03, waitSec: 0.03 });
    expect(on.length).toBeGreaterThanOrEqual(15);
    const errs = on.map(o => {
      const k = Math.round((o.t - 0.25) / 0.5);
      return o.t - (0.25 + k * 0.5);
    });
    const mean = errs.reduce((a, b) => a + b, 0) / errs.length;
    expect(Math.abs(mean)).toBeLessThan(0.006);
  });

  it.each([90, 124, 128, 150, 174])('erkennt %i BPM', async bpm => {
    const x = clickTrack(bpm, 20, 0.31);
    const oe = await onsetEnvelope(x, SR, { hop: 512, size: 2048 });
    const est = estimateTempo(oe, { min: 70, max: 200 });
    const ratio = est.bpm / bpm;
    expect([0.5, 1, 2].some(r => Math.abs(ratio - r) < 0.01)).toBe(true);
  });

  it('bestimmt die Beat-Phase', async () => {
    const x = clickTrack(120, 16, 0.31);
    const oe = await onsetEnvelope(x, SR, { hop: 256, size: 1024 });
    const est = estimateTempo(oe);
    const period = 60 / est.bpm;
    const d = (((est.offsetSec - 0.31) % period) + period) % period;
    expect(Math.min(d, period - d)).toBeLessThan(0.02);
  });
});
