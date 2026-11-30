// Vorgerenderte Sprites (Offscreen-Canvas): Noten, Glows, Partikel, Judgement-Schriftzüge.
// Teure Effekte (Blur/Gradienten) entstehen einmalig – pro Frame wird nur noch drawImage benutzt.

export type Sprite = HTMLCanvasElement;

export const COLORS = {
  tap: ['#e8fdff', '#5ff3ff', '#1aa9d6'],
  hold: ['#f2e9ff', '#b38bff', '#6a3df0'],
  swipe: ['#fff6dc', '#ffcf5a', '#f08a1c'],
  rush: ['#ffffff', '#ff7ae0', '#7a5cff'],
  miss: '#ff4d6d',
  good: '#7dffb0',
  perfect: '#7cf6ff',
} as const;

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

export function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.arcTo(x + w, y, x + w, y + rr, rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.arcTo(x + w, y + h, x + w - rr, y + h, rr);
  ctx.lineTo(x + rr, y + h);
  ctx.arcTo(x, y + h, x, y + h - rr, rr);
  ctx.lineTo(x, y + rr);
  ctx.arcTo(x, y, x + rr, y, rr);
  ctx.closePath();
}

export interface NoteSprite {
  img: Sprite;
  /** Größe des Notenkörpers (ohne Glow-Rand) in Sprite-Pixeln. */
  bodyW: number;
  bodyH: number;
  pad: number;
}

/** Leuchtende „Photon-Kapsel“. w/h in Gerätepixeln bei maximaler Skalierung. */
export function noteSprite(w: number, h: number, colors: readonly string[], kind: 'tap' | 'hold' | 'swipe' | 'rush'): NoteSprite {
  const pad = Math.ceil(h * 0.9);
  const [c, ctx] = canvas(w + pad * 2, h + pad * 2);
  const x = pad;
  const y = pad;
  const r = h * 0.5;
  // äußerer Glow
  ctx.save();
  ctx.shadowColor = colors[1];
  ctx.shadowBlur = h * 0.9;
  ctx.fillStyle = colors[1];
  ctx.globalAlpha = 0.75;
  roundRect(ctx, x + h * 0.08, y + h * 0.08, w - h * 0.16, h - h * 0.16, r);
  ctx.fill();
  ctx.restore();
  // Körper
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, colors[0]);
  g.addColorStop(0.45, colors[1]);
  g.addColorStop(1, colors[2]);
  ctx.fillStyle = g;
  roundRect(ctx, x, y, w, h, r);
  ctx.fill();
  // Rand
  ctx.lineWidth = Math.max(1, h * 0.06);
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  roundRect(ctx, x + ctx.lineWidth / 2, y + ctx.lineWidth / 2, w - ctx.lineWidth, h - ctx.lineWidth, r);
  ctx.stroke();
  // Glanzlicht
  const hl = ctx.createLinearGradient(0, y, 0, y + h * 0.5);
  hl.addColorStop(0, 'rgba(255,255,255,0.75)');
  hl.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = hl;
  roundRect(ctx, x + h * 0.25, y + h * 0.12, w - h * 0.5, h * 0.32, h * 0.16);
  ctx.fill();
  // Kern
  ctx.globalCompositeOperation = 'lighter';
  const core = ctx.createRadialGradient(x + w / 2, y + h / 2, 0, x + w / 2, y + h / 2, w * 0.42);
  core.addColorStop(0, kind === 'swipe' ? 'rgba(255,240,200,0.65)' : 'rgba(255,255,255,0.6)');
  core.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = core;
  ctx.fillRect(x, y, w, h);
  ctx.globalCompositeOperation = 'source-over';
  if (kind === 'tap' || kind === 'rush') {
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    roundRect(ctx, x + w * 0.32, y + h * 0.44, w * 0.36, h * 0.14, h * 0.07);
    ctx.fill();
  } else if (kind === 'hold') {
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    for (const k of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(x + w / 2 + k * w * 0.12, y + h / 2, h * 0.11, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  return { img: c, bodyW: w, bodyH: h, pad };
}

/** Weicher Leuchtpunkt (Partikel, Lichter). */
export function glowSprite(size: number, color: string, hard = 0.15): Sprite {
  const [c, ctx] = canvas(size, size);
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(hard, color);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return c;
}

/** Splitter (Rhombus) für PERFECT+-Explosionen. */
export function shardSprite(size: number, color: string): Sprite {
  const [c, ctx] = canvas(size, size);
  ctx.shadowColor = color;
  ctx.shadowBlur = size * 0.25;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(size / 2, size * 0.12);
  ctx.lineTo(size * 0.62, size / 2);
  ctx.lineTo(size / 2, size * 0.88);
  ctx.lineTo(size * 0.38, size / 2);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.beginPath();
  ctx.moveTo(size / 2, size * 0.25);
  ctx.lineTo(size * 0.55, size / 2);
  ctx.lineTo(size / 2, size * 0.75);
  ctx.lineTo(size * 0.45, size / 2);
  ctx.closePath();
  ctx.fill();
  return c;
}

/** Ring (Schockwelle). */
export function ringSprite(size: number, color: string): Sprite {
  const [c, ctx] = canvas(size, size);
  ctx.shadowColor = color;
  ctx.shadowBlur = size * 0.06;
  ctx.strokeStyle = color;
  ctx.lineWidth = size * 0.035;
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size * 0.42, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.8)';
  ctx.lineWidth = size * 0.012;
  ctx.stroke();
  return c;
}

export interface TextSprite {
  img: Sprite;
  w: number;
  h: number;
}

/** Judgement-Schriftzug mit Verlauf und Glow. */
export function textSprite(text: string, px: number, fill: string | string[], glow: string, font = 'Unbounded Variable, Unbounded, system-ui, sans-serif', weight = 800): TextSprite {
  const [m, mctx] = canvas(10, 10);
  void m;
  mctx.font = `${weight} ${px}px ${font}`;
  const tw = Math.ceil(mctx.measureText(text).width);
  const pad = Math.ceil(px * 0.6);
  const [c, ctx] = canvas(tw + pad * 2, px * 1.4 + pad * 2);
  ctx.font = `${weight} ${px}px ${font}`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  const cx = c.width / 2;
  const cy = c.height / 2;
  let style: string | CanvasGradient = typeof fill === 'string' ? fill : '#fff';
  if (Array.isArray(fill)) {
    const g = ctx.createLinearGradient(cx - tw / 2, 0, cx + tw / 2, 0);
    fill.forEach((col, i) => g.addColorStop(i / (fill.length - 1), col));
    style = g;
  }
  ctx.shadowColor = glow;
  ctx.shadowBlur = px * 0.45;
  ctx.fillStyle = style;
  ctx.fillText(text, cx, cy);
  ctx.shadowBlur = 0;
  ctx.lineWidth = Math.max(1, px * 0.04);
  ctx.strokeStyle = 'rgba(255,255,255,0.7)';
  ctx.strokeText(text, cx, cy);
  ctx.fillStyle = style;
  ctx.fillText(text, cx, cy);
  return { img: c, w: c.width, h: c.height };
}

export const PRISM = ['#5ff3ff', '#8b7bff', '#ff6bd6', '#ffcf5a', '#7dffb0'];
