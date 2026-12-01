// Zusatz-Ebenen der Zeitleiste: Farben für Ereignisse/Abschnitte und das Spektrogramm als vorgerenderte Kacheln.
// Das Spektrogramm wird einmal pro Analyse in Offscreen-Canvas-Kacheln gezeichnet; pro Frame nur drawImage.
import type { EventKind, SongAnalysis } from '../analysis/engine';

export const EVENT_COLORS: Record<EventKind, string> = {
  kick: '#ff5f7a',
  snare: '#ffcf5a',
  hat: '#9fd8ff',
  bass: '#8b6bff',
  melody: '#7dffb0',
};

export const EVENT_LABEL: Record<EventKind, string> = {
  kick: 'Kick',
  snare: 'Snare',
  hat: 'Hi-Hat',
  bass: 'Bass',
  melody: 'Melodie',
};

/** Mindestdauer (s), ab der ein Ereignis als Hold-tauglich gilt. */
export const HOLD_WORTHY_SEC = 0.3;

const SECTION_COLORS: Array<[RegExp, string]> = [
  [/^intro/i, '#9fd8ff'],
  [/^(strophe|verse)/i, '#7dffb0'],
  [/^build/i, '#ffcf5a'],
  [/^drop/i, '#ff5fd2'],
  [/^break/i, '#8b6bff'],
  [/^outro/i, '#a9b4ff'],
];

/** Farbe eines Abschnitts anhand seines Namens (Drop, Break 2 …); unbekannte Namen: Fallback. */
export function sectionColor(name: string, fallback = '#5ff3ff'): string {
  for (const [re, c] of SECTION_COLORS) if (re.test(name.trim())) return c;
  return fallback;
}

/** Farbverlauf (dunkel -> violett -> magenta -> gelb) als 256er-Tabelle [r,g,b]. */
export function spectroLut(): Uint8ClampedArray {
  const stops: Array<[number, number, number, number]> = [
    [0, 7, 6, 27],
    [0.35, 70, 30, 140],
    [0.6, 190, 60, 180],
    [0.8, 255, 110, 120],
    [1, 255, 230, 140],
  ];
  const lut = new Uint8ClampedArray(256 * 3);
  for (let i = 0; i < 256; i++) {
    const x = i / 255;
    let k = 0;
    while (k < stops.length - 2 && x > stops[k + 1][0]) k++;
    const [x0, r0, g0, b0] = stops[k];
    const [x1, r1, g1, b1] = stops[k + 1];
    const f = Math.max(0, Math.min(1, (x - x0) / (x1 - x0)));
    lut[i * 3] = r0 + (r1 - r0) * f;
    lut[i * 3 + 1] = g0 + (g1 - g0) * f;
    lut[i * 3 + 2] = b0 + (b1 - b0) * f;
  }
  return lut;
}

export interface SpectroTiles {
  source: SongAnalysis['spectro'];
  frames: number;
  bands: number;
  hopSec: number;
  /** Kachelhöhe in Frames. */
  rows: number;
  /** Zeilen jeder Kachel sind zeitlich absteigend gespeichert (oben = spät), passend zur Zeitleiste. */
  tiles: HTMLCanvasElement[];
}

const TILE_ROWS = 2048;

/** Rendert das Spektrogramm (frames × bands) in Kacheln. Höchstens einmal pro Analyse aufrufen. */
export function buildSpectroTiles(sp: SongAnalysis['spectro']): SpectroTiles | null {
  const bands = sp.bands;
  if (!bands || !sp.data.length || !(sp.hopSec > 0)) return null;
  const frames = Math.floor(sp.data.length / bands);
  const lut = spectroLut();
  const tiles: HTMLCanvasElement[] = [];
  for (let start = 0; start < frames; start += TILE_ROWS) {
    const n = Math.min(TILE_ROWS, frames - start);
    const c = document.createElement('canvas');
    c.width = bands;
    c.height = TILE_ROWS;
    const ctx = c.getContext('2d');
    if (!ctx) return null;
    const img = ctx.createImageData(bands, TILE_ROWS);
    const px = img.data;
    for (let j = 0; j < TILE_ROWS; j++) {
      // Zeile j = Frame start + (TILE_ROWS - 1 - j)
      const f = start + (TILE_ROWS - 1 - j);
      const inside = f < start + n;
      for (let b = 0; b < bands; b++) {
        const v = inside ? sp.data[f * bands + b] : 0;
        const o = (j * bands + b) * 4;
        px[o] = lut[v * 3];
        px[o + 1] = lut[v * 3 + 1];
        px[o + 2] = lut[v * 3 + 2];
        px[o + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    tiles.push(c);
  }
  return { source: sp, frames, bands, hopSec: sp.hopSec, rows: TILE_ROWS, tiles };
}

/**
 * Zeichnet den Zeitbereich [tLo, tHi] (Pufferzeit) in das Rechteck x,w; `yOf(t)` bildet Zeit auf y ab
 * (spätere Zeit = kleineres y).
 */
export function drawSpectro(ctx: CanvasRenderingContext2D, s: SpectroTiles, x: number, w: number, tLo: number, tHi: number, yOf: (t: number) => number): void {
  const f0 = Math.max(0, Math.floor(tLo / s.hopSec));
  const f1 = Math.min(s.frames, Math.ceil(tHi / s.hopSec));
  if (f1 <= f0) return;
  for (let k = Math.floor(f0 / s.rows); k <= Math.floor((f1 - 1) / s.rows) && k < s.tiles.length; k++) {
    const a = Math.max(f0, k * s.rows);
    const b = Math.min(f1, (k + 1) * s.rows);
    // Frames a..b-1 liegen in Kachelzeilen (rows-1-(b-1-k*rows)) .. (rows-1-(a-k*rows))
    const sy = s.rows - (b - k * s.rows);
    const sh = b - a;
    const yTop = yOf(b * s.hopSec);
    const yBot = yOf(a * s.hopSec);
    ctx.drawImage(s.tiles[k], 0, sy, s.bands, sh, x, yTop, w, yBot - yTop);
  }
}
