// Generative, animierte Song-Cover (Canvas). Jedes Motiv ist deterministisch aus Seed + Palette.
import type { CoverSpec } from '../core/types';

function rnd(seed: number): () => number {
  let s = seed * 9301 + 49297;
  return () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}

function hexA(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

export function drawCover(ctx: CanvasRenderingContext2D, size: number, spec: CoverSpec, palette: [string, string, string], t: number, energy = 0): void {
  const [a, b, c] = palette;
  const S = size;
  const r = rnd(spec.seed);
  ctx.save();
  // Grund
  const bg = ctx.createLinearGradient(0, 0, S, S);
  bg.addColorStop(0, '#0b0726');
  bg.addColorStop(1, '#170b3a');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, S, S);
  const glow = ctx.createRadialGradient(S * 0.5, S * 0.45, 0, S * 0.5, S * 0.45, S * 0.75);
  glow.addColorStop(0, hexA(b, 0.55));
  glow.addColorStop(1, hexA(b, 0));
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, S, S);
  ctx.globalCompositeOperation = 'lighter';
  const pulse = 1 + energy * 0.12;
  switch (spec.motif) {
    case 'rings': {
      for (let i = 0; i < 9; i++) {
        const rr = ((i / 9 + t * 0.08) % 1) * S * 0.62 * pulse;
        ctx.strokeStyle = hexA(i % 2 ? a : c, 0.9 * (1 - rr / (S * 0.62)));
        ctx.lineWidth = S * 0.012 + (i % 3) * S * 0.004;
        ctx.beginPath();
        ctx.arc(S * 0.5, S * 0.5, rr, 0, Math.PI * 2);
        ctx.stroke();
      }
      break;
    }
    case 'grid': {
      const hy = S * 0.48;
      ctx.strokeStyle = hexA(a, 0.75);
      ctx.lineWidth = S * 0.006;
      for (let i = -8; i <= 8; i++) {
        ctx.beginPath();
        ctx.moveTo(S / 2 + i * S * 0.02, hy);
        ctx.lineTo(S / 2 + i * S * 0.16, S);
        ctx.stroke();
      }
      for (let i = 0; i < 10; i++) {
        const z = ((i / 10 + t * 0.25) % 1);
        const y = hy + Math.pow(z, 2.2) * (S - hy);
        ctx.strokeStyle = hexA(c, 0.25 + z * 0.6);
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(S, y);
        ctx.stroke();
      }
      for (let i = 0; i < 5; i++) {
        const x = S * (0.2 + 0.15 * i);
        const h = S * (0.08 + 0.25 * Math.abs(Math.sin(t * 2 + i * 1.7)) * pulse);
        ctx.fillStyle = hexA(i % 2 ? a : c, 0.85);
        ctx.fillRect(x - S * 0.025, hy - h, S * 0.05, h);
      }
      break;
    }
    case 'waves': {
      for (let k = 0; k < 6; k++) {
        ctx.strokeStyle = hexA(k % 3 === 0 ? a : k % 3 === 1 ? b : c, 0.75);
        ctx.lineWidth = S * 0.014;
        ctx.beginPath();
        for (let x = 0; x <= S; x += S / 60) {
          const y = S * (0.3 + k * 0.08) + Math.sin(x / S * Math.PI * (2 + k * 0.4) + t * (1 + k * 0.2) + k) * S * 0.05 * pulse;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      break;
    }
    case 'prism': {
      const cx = S * 0.5, cy = S * 0.52, R = S * 0.26;
      for (let i = 0; i < 7; i++) {
        const ang = 0.15 + i * 0.07 + Math.sin(t * 0.6) * 0.05;
        const col = ['#ff4d6d', '#ffb347', '#ffe96b', '#7dffb0', '#5ff3ff', '#8b6bff', '#ff5fd2'][i];
        ctx.strokeStyle = hexA(col, 0.8);
        ctx.lineWidth = S * 0.02;
        ctx.beginPath();
        ctx.moveTo(cx + R * 0.3, cy);
        ctx.lineTo(S, cy - S * 0.1 + Math.tan(ang) * S * 0.6);
        ctx.stroke();
      }
      ctx.strokeStyle = hexA('#ffffff', 0.9);
      ctx.lineWidth = S * 0.012;
      ctx.beginPath();
      ctx.moveTo(0, cy + S * 0.05);
      ctx.lineTo(cx - R * 0.2, cy);
      ctx.stroke();
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = hexA(b, 0.35);
      ctx.strokeStyle = hexA('#ffffff', 0.85);
      ctx.beginPath();
      const rot = t * 0.3;
      for (let i = 0; i < 3; i++) {
        const an = rot + (i * Math.PI * 2) / 3 - Math.PI / 2;
        const x = cx + Math.cos(an) * R, y = cy + Math.sin(an) * R;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'orbit': {
      for (let i = 0; i < 4; i++) {
        ctx.strokeStyle = hexA(a, 0.25);
        ctx.lineWidth = S * 0.004;
        ctx.beginPath();
        ctx.ellipse(S / 2, S / 2, S * (0.14 + i * 0.09), S * (0.07 + i * 0.045), -0.4, 0, Math.PI * 2);
        ctx.stroke();
        const an = t * (1.4 - i * 0.25) + i * 2;
        const x = S / 2 + Math.cos(an) * S * (0.14 + i * 0.09) * Math.cos(-0.4) - Math.sin(an) * S * (0.07 + i * 0.045) * Math.sin(-0.4);
        const y = S / 2 + Math.cos(an) * S * (0.14 + i * 0.09) * Math.sin(-0.4) + Math.sin(an) * S * (0.07 + i * 0.045) * Math.cos(-0.4);
        const g = ctx.createRadialGradient(x, y, 0, x, y, S * 0.07);
        g.addColorStop(0, '#ffffff');
        g.addColorStop(0.3, [a, b, c, a][i]);
        g.addColorStop(1, hexA(c, 0));
        ctx.fillStyle = g;
        ctx.fillRect(x - S * 0.07, y - S * 0.07, S * 0.14, S * 0.14);
      }
      const g = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S * 0.12 * pulse);
      g.addColorStop(0, '#fff8e0');
      g.addColorStop(0.4, c);
      g.addColorStop(1, hexA(c, 0));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, S, S);
      break;
    }
    case 'shards': {
      for (let i = 0; i < 14; i++) {
        const an = r() * Math.PI * 2 + t * (r() - 0.5) * 0.8;
        const d = S * (0.1 + r() * 0.35);
        const x = S / 2 + Math.cos(an) * d, y = S / 2 + Math.sin(an) * d;
        const len = S * (0.08 + r() * 0.12) * pulse;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(an + t * 0.5);
        ctx.fillStyle = hexA([a, b, c][i % 3], 0.8);
        ctx.beginPath();
        ctx.moveTo(0, -len);
        ctx.lineTo(len * 0.25, 0);
        ctx.lineTo(0, len);
        ctx.lineTo(-len * 0.25, 0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      break;
    }
    case 'bars': {
      const n = 14;
      for (let i = 0; i < n; i++) {
        const h = S * (0.12 + 0.55 * Math.abs(Math.sin(t * 2.2 + i * 0.55) * Math.cos(t * 0.7 + i * 0.2))) * pulse;
        const g = ctx.createLinearGradient(0, S * 0.85 - h, 0, S * 0.85);
        g.addColorStop(0, c);
        g.addColorStop(1, a);
        ctx.fillStyle = g;
        ctx.fillRect(S * 0.08 + i * (S * 0.84 / n), S * 0.85 - h, S * 0.84 / n - S * 0.012, h);
      }
      break;
    }
    case 'sun': {
      const cx = S / 2, cy = S * 0.52, R = S * 0.27 * pulse;
      const g = ctx.createLinearGradient(0, cy - R, 0, cy + R);
      g.addColorStop(0, c);
      g.addColorStop(1, a);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalCompositeOperation = 'destination-out';
      for (let i = 0; i < 6; i++) {
        const y = cy + R * (0.1 + i * 0.16) + ((t * 8) % (R * 0.16));
        ctx.fillRect(cx - R, y, R * 2, R * (0.03 + i * 0.012));
      }
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = hexA(b, 0.7);
      ctx.lineWidth = S * 0.005;
      for (let i = 0; i < 8; i++) {
        const z = (i / 8 + t * 0.2) % 1;
        const y = S * 0.78 + Math.pow(z, 2) * S * 0.22;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(S, y);
        ctx.stroke();
      }
      break;
    }
    case 'pixels': {
      const n = 12;
      const cell = S / n;
      for (let y = 0; y < n; y++) {
        for (let x = 0; x < n; x++) {
          const v = Math.sin(x * 0.9 + t * 3 + Math.sin(y * 0.7 + t)) * Math.cos(y * 0.8 - t * 2);
          if (v < 0.25) continue;
          ctx.fillStyle = hexA([a, b, c][(x + y) % 3], Math.min(1, v));
          ctx.fillRect(x * cell + 1, y * cell + 1, cell - 2, cell - 2);
        }
      }
      break;
    }
    case 'tunnel': {
      for (let i = 0; i < 12; i++) {
        const z = ((i / 12 + t * 0.3) % 1);
        const s = Math.pow(z, 2.4) * S * 1.1;
        ctx.strokeStyle = hexA(i % 2 ? a : c, 0.2 + z * 0.8);
        ctx.lineWidth = S * 0.004 + z * S * 0.012;
        ctx.save();
        ctx.translate(S / 2, S / 2);
        ctx.rotate(z * 0.8 + t * 0.2);
        ctx.strokeRect(-s / 2, -s / 2, s, s);
        ctx.restore();
      }
      break;
    }
    case 'bloom': {
      const petals = 8;
      for (let k = 0; k < 3; k++) {
        for (let i = 0; i < petals; i++) {
          const an = (i / petals) * Math.PI * 2 + t * (0.25 + k * 0.1) * (k % 2 ? -1 : 1);
          ctx.save();
          ctx.translate(S / 2, S / 2);
          ctx.rotate(an);
          ctx.fillStyle = hexA([a, b, c][k], 0.35);
          ctx.beginPath();
          ctx.ellipse(S * (0.13 + k * 0.05) * pulse, 0, S * (0.12 + k * 0.03), S * 0.045, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }
      break;
    }
    case 'helix': {
      for (let i = 0; i < 26; i++) {
        const y = (i / 25) * S;
        const ph = i * 0.45 + t * 2;
        for (const k of [0, Math.PI]) {
          const x = S / 2 + Math.sin(ph + k) * S * 0.22;
          const depth = (Math.cos(ph + k) + 1) / 2;
          const rr = S * (0.012 + depth * 0.022) * pulse;
          ctx.fillStyle = hexA(k ? c : a, 0.3 + depth * 0.7);
          ctx.beginPath();
          ctx.arc(x, y, rr, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.strokeStyle = hexA(b, 0.25);
        ctx.lineWidth = S * 0.004;
        ctx.beginPath();
        ctx.moveTo(S / 2 + Math.sin(ph) * S * 0.22, y);
        ctx.lineTo(S / 2 + Math.sin(ph + Math.PI) * S * 0.22, y);
        ctx.stroke();
      }
      break;
    }
  }
  ctx.restore();
  // Körnung + Glanz
  const shine = ctx.createLinearGradient(0, 0, S, S);
  shine.addColorStop(0, 'rgba(255,255,255,0.12)');
  shine.addColorStop(0.5, 'rgba(255,255,255,0)');
  ctx.fillStyle = shine;
  ctx.fillRect(0, 0, S, S);
}

// ------------------------------------------------------------------ gemeinsamer Ticker

type Job = { draw: (t: number) => void; fps: number; last: number };
const jobs = new Set<Job>();
let rafId = 0;
let paused = false;

function tick(now: number): void {
  rafId = 0;
  if (paused || !jobs.size) return;
  const t = now / 1000;
  for (const j of jobs) {
    if (now - j.last >= 1000 / j.fps - 2) {
      j.last = now;
      j.draw(t);
    }
  }
  rafId = requestAnimationFrame(tick);
}

export function addCoverJob(draw: (t: number) => void, fps: number): () => void {
  const job: Job = { draw, fps, last: 0 };
  jobs.add(job);
  draw(performance.now() / 1000);
  if (!rafId && !paused) rafId = requestAnimationFrame(tick);
  return () => jobs.delete(job);
}

/** Während des Spiels pausieren (spart GPU/CPU). */
export function pauseCovers(p: boolean): void {
  paused = p;
  if (!p && !rafId && jobs.size) rafId = requestAnimationFrame(tick);
}
