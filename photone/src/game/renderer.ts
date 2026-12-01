// Gameplay-Renderer (Canvas 2D): perspektivische Lichtbahn, Noten, Holds, Swipes, Partikel, HUD.
import type { RuntimeNote } from '../core/chart';
import type { GameSession, SessionEvent } from '../core/session';
import type { TempoMap } from '../core/tempo';
import type { SwipeDir } from '../core/types';
import { COLORS, PRISM, glowSprite, noteSprite, ringSprite, roundRect, shardSprite, textSprite, type NoteSprite, type Sprite, type TextSprite } from './sprites';

export interface RenderOptions {
  lanes: number;
  quality: 'high' | 'balanced' | 'low';
  reduceMotion: boolean;
  palette: [string, string, string];
  hitLinePosition: number;
  showEarlyLate: boolean;
  showFps: boolean;
}

export interface FrameInfo {
  /** Darstellungszeit (Songzeit in s). */
  t: number;
  dt: number;
  approach: number;
  session: GameSession;
  tempo: TempoMap;
  energy: number;
  progress: number;
  /** Einblenden der Bahn (Intro) 0..1 */
  reveal: number;
  fps: number;
  paused: boolean;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  rot: number;
  vr: number;
  img: Sprite;
  grav: number;
  fade: number;
}

interface Popup {
  sprite: TextSprite;
  born: number;
  x: number;
  y: number;
  scale: number;
  sub?: TextSprite;
  life: number;
}

const DIR_ANGLE: Record<SwipeDir, number> = { up: -Math.PI / 2, down: Math.PI / 2, left: Math.PI, right: 0 };

export class GameRenderer {
  readonly canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private o: RenderOptions;
  W = 0;
  H = 0;
  private dpr = 1;
  // Geometrie
  cx = 0;
  hitY = 0;
  farY = 0;
  boardW = 0;
  laneW = 0;
  private farScale = 0.3;
  private k = 1 / 0.3 - 1;
  topInset = 0;
  bottomInset = 0;
  // Sprites
  private sp: Record<string, NoteSprite> = {};
  private glow: Record<string, Sprite> = {};
  private shards: Sprite[] = [];
  private ring!: Sprite;
  private ringGold!: Sprite;
  private judgeText: Record<string, TextSprite> = {};
  private earlyText!: TextSprite;
  private lateText!: TextSprite;
  // Effekte
  private particles: Particle[] = [];
  private pool: Particle[] = [];
  private popups: Popup[] = [];
  private bigPopups: Popup[] = [];
  private lanePress: number[] = [];
  private laneFlash: number[] = [];
  private laneFlashColor: string[] = [];
  private shake = 0;
  private missVignette = 0;
  private comboPulse = 0;
  private multPulse = 0;
  private lifePulse = 0;
  private rushFlash = 0;
  /** Bass-Puls 0..1 (Echtzeit-Frequenzanalyse). */
  private bass = 0;
  /** Drop-Inszenierung 0..1. */
  private drop = 0;
  private dropWave = -1;
  private clock = 0;
  private maxParticles = 420;
  private noteIdx = 0;
  scoreShown = 0;

  constructor(canvas: HTMLCanvasElement, o: RenderOptions) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: true, desynchronized: true } as CanvasRenderingContext2DSettings)!;
    this.o = o;
    this.lanePress = new Array(o.lanes).fill(0);
    this.laneFlash = new Array(o.lanes).fill(0);
    this.laneFlashColor = new Array(o.lanes).fill('#fff');
    this.maxParticles = o.quality === 'high' ? 420 : o.quality === 'balanced' ? 260 : 120;
    this.resize();
  }

  setOptions(o: Partial<RenderOptions>): void {
    this.o = { ...this.o, ...o };
    this.resize();
  }

  resize(): void {
    const W = Math.max(1, window.innerWidth);
    const H = Math.max(1, window.innerHeight);
    const cap = this.o.quality === 'high' ? 2.5 : this.o.quality === 'balanced' ? 2 : 1.5;
    const dpr = Math.min(cap, window.devicePixelRatio || 1);
    this.W = W;
    this.H = H;
    this.dpr = dpr;
    this.canvas.width = Math.round(W * dpr);
    this.canvas.height = Math.round(H * dpr);
    this.canvas.style.width = `${W}px`;
    this.canvas.style.height = `${H}px`;
    const insets = readSafeInsets();
    this.topInset = insets.top;
    this.bottomInset = insets.bottom;
    this.cx = W / 2;
    this.boardW = Math.min(W * 0.94, H * 0.58, 560);
    this.laneW = this.boardW / this.o.lanes;
    this.hitY = Math.min(H * this.o.hitLinePosition, H - this.bottomInset - this.laneW * 0.75);
    this.farY = this.topInset + H * 0.1;
    this.buildSprites();
  }

  private buildSprites(): void {
    const d = this.dpr;
    const nw = this.laneW * 0.84 * d;
    const nh = this.laneW * 0.27 * d;
    this.sp.tap = noteSprite(nw, nh, COLORS.tap, 'tap');
    this.sp.hold = noteSprite(nw, nh, COLORS.hold, 'hold');
    this.sp.swipe = noteSprite(nw, nh, COLORS.swipe, 'swipe');
    this.sp.rush = noteSprite(nw, nh, COLORS.rush, 'rush');
    this.sp.dead = noteSprite(nw, nh, ['#9a97b0', '#5a5770', '#2c2a3a'], 'tap');
    const gs = Math.round(64 * d);
    this.glow = {
      white: glowSprite(gs, 'rgba(255,255,255,0.6)'),
      cyan: glowSprite(gs, 'rgba(95,243,255,0.7)'),
      violet: glowSprite(gs, 'rgba(160,120,255,0.7)'),
      gold: glowSprite(gs, 'rgba(255,207,90,0.7)'),
      green: glowSprite(gs, 'rgba(125,255,176,0.7)'),
      red: glowSprite(gs, 'rgba(255,77,109,0.7)'),
      pink: glowSprite(gs, 'rgba(255,107,214,0.7)'),
    };
    this.shards = PRISM.map(c => shardSprite(Math.round(28 * d), c));
    this.ring = ringSprite(Math.round(220 * d), 'rgba(140,230,255,0.9)');
    this.ringGold = ringSprite(Math.round(220 * d), 'rgba(255,214,120,0.95)');
    const px = Math.round(Math.min(29, this.laneW * 0.235) * d);
    this.judgeText = {
      perfectPlus: textSprite('PERFECT+', px, ['#7cf6ff', '#b08bff', '#ff7ae0', '#ffd36e'], 'rgba(200,160,255,0.9)'),
      perfect: textSprite('PERFECT', px, ['#ffffff', '#7cf6ff'], 'rgba(95,243,255,0.9)'),
      good: textSprite('GOOD', px, ['#e6ffb0', '#7dffb0'], 'rgba(125,255,176,0.8)'),
      miss: textSprite('MISS', px, ['#ffb0c0', '#ff4d6d'], 'rgba(255,77,109,0.8)'),
    };
    const sx = Math.round(px * 0.42);
    this.earlyText = textSprite('FRÜH', sx, '#9fd8ff', 'rgba(80,160,255,0.6)', undefined, 700);
    this.lateText = textSprite('SPÄT', sx, '#ffc7a0', 'rgba(255,140,80,0.6)', undefined, 700);
  }

  // ------------------------------------------------------------------ Geometrie

  /** u = Zeit bis Treffer / Vorlauf (0 = Trefferlinie, 1 = Horizont). */
  scaleAt(u: number): number {
    const uu = Math.max(-0.3, u);
    return 1 / (1 + this.k * uu);
  }

  yAt(u: number): number {
    const s = this.scaleAt(u);
    const sFar = this.farScale;
    return this.hitY - (this.hitY - this.farY) * ((1 - s) / (1 - sFar));
  }

  laneX(lane: number, s: number): number {
    const x0 = this.cx - this.boardW / 2 + (lane + 0.5) * this.laneW;
    return this.cx + (x0 - this.cx) * s;
  }

  /** Spur aus einer x-Koordinate (CSS-px) – über die ganze Bildschirmhöhe gemessen an der Trefferlinie. */
  laneAtX(x: number): number {
    const left = this.cx - this.boardW / 2;
    const l = Math.floor((x - left) / this.laneW);
    return Math.max(0, Math.min(this.o.lanes - 1, l));
  }

  receptorX(lane: number): number {
    return this.laneX(lane, 1);
  }

  // ------------------------------------------------------------------ Ereignisse -> Effekte

  press(lane: number): void {
    if (lane >= 0 && lane < this.lanePress.length) this.lanePress[lane] = 1;
  }

  onEvent(ev: SessionEvent): void {
    const now = this.clock;
    switch (ev.type) {
      case 'judge': {
        const lane = ev.note.lane;
        const x = this.receptorX(lane);
        const y = this.hitY;
        const j = ev.judgment;
        if (j === 'miss') {
          this.laneFlash[lane] = 1;
          this.laneFlashColor[lane] = COLORS.miss;
          this.missVignette = 1;
          if (!this.o.reduceMotion) this.shake = Math.max(this.shake, 0.6);
          this.spawnPopup(this.judgeText.miss, x, y, now);
          break;
        }
        const color = j === 'perfectPlus' ? '#c9a6ff' : j === 'perfect' ? COLORS.perfect : COLORS.good;
        this.laneFlash[lane] = 1;
        this.laneFlashColor[lane] = color;
        this.burst(x, y, j, ev.note.type);
        if (ev.note.type === 'swipe' || ev.part === 'tail') this.swipeStreak(x, y, ev.note.dir ?? 'up');
        let sub: TextSprite | undefined;
        if (this.o.showEarlyLate && j !== 'perfectPlus' && Number.isFinite(ev.offset)) sub = ev.offset < 0 ? this.earlyText : this.lateText;
        this.spawnPopup(this.judgeText[j], x, y, now, sub);
        this.comboPulse = 1;
        break;
      }
      case 'holdComplete': {
        const x = this.receptorX(ev.note.lane);
        this.burst(x, this.hitY, 'perfect', 'hold');
        break;
      }
      case 'holdBroken': {
        this.laneFlash[ev.note.lane] = 1;
        this.laneFlashColor[ev.note.lane] = COLORS.miss;
        this.missVignette = 0.7;
        break;
      }
      case 'multiplier':
        if (ev.up) this.multPulse = 1;
        break;
      case 'rushStart':
        this.rushFlash = 1;
        this.bigBanner('PHOTON RUSH', ['#7cf6ff', '#b08bff', '#ff7ae0', '#ffd36e', '#7dffb0']);
        for (let i = 0; i < this.o.lanes; i++) this.burst(this.receptorX(i), this.hitY, 'perfectPlus', 'tap');
        break;
      case 'life':
        this.lifePulse = 1;
        break;
      default:
        break;
    }
  }

  /** Kräftiger Bassschlag: Bahnkanten und Trefferlinie pulsieren. */
  bassPulse(strength: number): void {
    this.bass = Math.max(this.bass, Math.min(1, strength));
  }

  /** Drop: Lichtwelle aus dem Fluchtpunkt, Funkenregen, kurzes Aufblenden. */
  dropHit(): void {
    this.drop = 1;
    this.dropWave = this.clock;
    if (this.o.quality !== 'low') {
      for (let l = 0; l < this.o.lanes; l++) {
        const x = this.laneX(l, this.scaleAt(0.95));
        this.emit(x, this.yAt(0.95), this.glow.pink, 6, this.laneW * 6, this.laneW * 0.35, 0.9, Math.PI * 0.8, Math.PI / 2, this.laneW * 4);
        this.emit(this.receptorX(l), this.hitY, this.shards[l % this.shards.length], 5, this.laneW * 9, this.laneW * 0.35, 0.7, Math.PI * 1.2, -Math.PI / 2, this.laneW * 12, true);
      }
    }
  }

  comboMilestone(combo: number): void {
    this.bigBanner(`${combo} COMBO`, ['#ffffff', '#7cf6ff', '#b08bff']);
    for (let i = 0; i < this.o.lanes; i++) this.burst(this.receptorX(i), this.hitY, 'perfect', 'tap');
  }

  bigBanner(text: string, colors: string[], life = 1.3): void {
    const px = Math.round(Math.min(46, this.W * 0.1) * this.dpr);
    this.bigPopups.push({ sprite: textSprite(text, px, colors, 'rgba(180,140,255,0.9)'), born: this.clock, x: this.cx, y: this.H * 0.42, scale: 1, life });
  }

  private spawnPopup(sprite: TextSprite, x: number, _y: number, now: number, sub?: TextSprite): void {
    // Ein zentrales Judgement über der Trefferlinie (leicht zur Spur versetzt), immer vollständig sichtbar.
    const half = sprite.w / this.dpr / 2;
    const cx = this.cx + (x - this.cx) * 0.35;
    const px = Math.max(half + 8, Math.min(this.W - half - 8, cx));
    this.popups.length = 0;
    this.popups.push({ sprite, sub, born: now, x: px, y: this.yAt(0.2), scale: 1, life: 0.5 });
  }

  private particle(): Particle {
    return this.pool.pop() ?? { x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 1, size: 1, rot: 0, vr: 0, img: this.glow.white, grav: 0, fade: 1 };
  }

  private emit(x: number, y: number, img: Sprite, n: number, speed: number, size: number, life: number, spread = Math.PI * 2, dir = -Math.PI / 2, grav = 0, spin = false): void {
    for (let i = 0; i < n; i++) {
      if (this.particles.length >= this.maxParticles) return;
      const p = this.particle();
      const a = dir + (Math.random() - 0.5) * spread;
      const sp = speed * (0.35 + Math.random() * 0.75);
      p.x = x + (Math.random() - 0.5) * this.laneW * 0.4;
      p.y = y;
      p.vx = Math.cos(a) * sp;
      p.vy = Math.sin(a) * sp;
      p.max = p.life = life * (0.6 + Math.random() * 0.6);
      p.size = size * (0.5 + Math.random() * 0.8);
      p.rot = Math.random() * Math.PI * 2;
      p.vr = spin ? (Math.random() - 0.5) * 12 : 0;
      p.img = img;
      p.grav = grav;
      p.fade = 1;
      this.particles.push(p);
    }
  }

  private burst(x: number, y: number, j: 'perfectPlus' | 'perfect' | 'good', type: string): void {
    const q = this.o.quality === 'low' ? 0.4 : this.o.quality === 'balanced' ? 0.7 : 1;
    const lw = this.laneW;
    if (j === 'perfectPlus') {
      this.emit(x, y, this.glow.white, Math.round(10 * q), lw * 9, lw * 0.32, 0.45, Math.PI * 1.1, -Math.PI / 2, lw * 10);
      for (const s of this.shards) this.emit(x, y, s, Math.round(3 * q), lw * 8, lw * 0.32, 0.6, Math.PI * 1.3, -Math.PI / 2, lw * 14, true);
      this.ringFx(x, y, this.ringGold, lw * 1.5);
    } else if (j === 'perfect') {
      this.emit(x, y, type === 'swipe' ? this.glow.gold : type === 'hold' ? this.glow.violet : this.glow.cyan, Math.round(12 * q), lw * 7.5, lw * 0.3, 0.42, Math.PI, -Math.PI / 2, lw * 10);
      this.ringFx(x, y, this.ring, lw * 1.2);
    } else {
      this.emit(x, y, this.glow.green, Math.round(6 * q), lw * 5, lw * 0.26, 0.35, Math.PI * 0.9, -Math.PI / 2, lw * 8);
    }
  }

  /** Richtungs-Streak für erfolgreiche Swipes. */
  private swipeStreak(x: number, y: number, dir: SwipeDir): void {
    const a = DIR_ANGLE[dir];
    const n = this.o.quality === 'low' ? 4 : 10;
    for (let i = 0; i < n && this.particles.length < this.maxParticles; i++) {
      const p = this.particle();
      const sp = this.laneW * (10 + Math.random() * 8);
      p.x = x + (Math.random() - 0.5) * this.laneW * 0.3;
      p.y = y + (Math.random() - 0.5) * this.laneW * 0.15;
      p.vx = Math.cos(a) * sp;
      p.vy = Math.sin(a) * sp;
      p.max = p.life = 0.25 + Math.random() * 0.15;
      p.size = this.laneW * (0.25 + Math.random() * 0.2);
      p.rot = 0;
      p.vr = 0;
      p.img = this.glow.gold;
      p.grav = 0;
      p.fade = 1;
      this.particles.push(p);
    }
  }

  private rings: Array<{ x: number; y: number; img: Sprite; size: number; born: number }> = [];

  private ringFx(x: number, y: number, img: Sprite, size: number): void {
    if (this.rings.length > 12) this.rings.shift();
    this.rings.push({ x, y, img, size, born: this.clock });
  }

  // ------------------------------------------------------------------ Zeichnen

  draw(f: FrameInfo): void {
    const ctx = this.ctx;
    const dt = Math.min(0.05, Math.max(0, f.dt));
    this.clock += f.paused ? 0 : dt;
    const W = this.W;
    const H = this.H;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    // Kamera-Wackeln
    let sx = 0, sy = 0;
    if (this.shake > 0.01) {
      sx = (Math.random() - 0.5) * this.shake * 6;
      sy = (Math.random() - 0.5) * this.shake * 6;
      this.shake *= Math.exp(-dt * 14);
    }
    const reveal = f.reveal;
    const s = f.session;
    const rush = s.rushActive ? 1 : 0;
    ctx.save();
    ctx.translate(sx, sy + (1 - easeOut(reveal)) * H * 0.35);
    ctx.globalAlpha = Math.min(1, reveal * 1.4);
    this.drawBoard(f, rush);
    this.drawBeatLines(f);
    this.drawLaneGlow(dt);
    this.drawHitLine(f, rush);
    this.drawNotes(f, rush);
    ctx.restore();
    this.drawEffects(dt);
    this.drawHud(f, dt);
    if (this.missVignette > 0.01) {
      const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75);
      g.addColorStop(0, 'rgba(255,40,80,0)');
      g.addColorStop(1, `rgba(255,40,80,${0.35 * this.missVignette})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      this.missVignette *= Math.exp(-dt * 6);
    }
    this.bass *= Math.exp(-dt * 9);
    if (this.drop > 0.01) {
      const age = this.clock - this.dropWave;
      if (age >= 0 && age < 0.9) {
        // Lichtwelle wandert vom Horizont zur Trefferlinie
        const u = Math.max(0, 1 - age / 0.6);
        const y = this.yAt(u);
        const hw = (this.boardW / 2) * this.scaleAt(u) * 1.25;
        const g = ctx.createLinearGradient(0, y - 30, 0, y + 30);
        g.addColorStop(0, 'rgba(255,255,255,0)');
        g.addColorStop(0.5, `rgba(255,220,255,${0.55 * (1 - age / 0.9)})`);
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = g;
        ctx.fillRect(this.cx - hw, y - 30, hw * 2, 60);
        ctx.restore();
      }
      ctx.fillStyle = `rgba(255,240,255,${0.18 * this.drop})`;
      ctx.fillRect(0, 0, W, H);
      this.drop *= Math.exp(-dt * 3);
    }
    if (this.rushFlash > 0.01) {
      ctx.fillStyle = `rgba(255,255,255,${0.35 * this.rushFlash})`;
      ctx.fillRect(0, 0, W, H);
      this.rushFlash *= Math.exp(-dt * 5);
    }
  }

  private drawBoard(f: FrameInfo, rush: number): void {
    const ctx = this.ctx;
    const uNear = -0.14;
    const uFar = 1.02;
    const yN = this.yAt(uNear);
    const yF = this.yAt(uFar);
    const sN = this.scaleAt(uNear);
    const sF = this.scaleAt(uFar);
    const hwN = (this.boardW / 2) * sN;
    const hwF = (this.boardW / 2) * sF;
    const g = ctx.createLinearGradient(0, yF, 0, yN);
    g.addColorStop(0, 'rgba(8,6,26,0.05)');
    g.addColorStop(0.3, 'rgba(10,8,32,0.62)');
    g.addColorStop(1, 'rgba(12,10,40,0.86)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(this.cx - hwF, yF);
    ctx.lineTo(this.cx + hwF, yF);
    ctx.lineTo(this.cx + hwN, yN);
    ctx.lineTo(this.cx - hwN, yN);
    ctx.closePath();
    ctx.fill();
    // Spurtrenner
    const lanes = this.o.lanes;
    ctx.lineWidth = 1.2;
    for (let i = 0; i <= lanes; i++) {
      const edge = i === 0 || i === lanes;
      const xN = this.cx - hwN + (i / lanes) * hwN * 2;
      const xF = this.cx - hwF + (i / lanes) * hwF * 2;
      const lg = ctx.createLinearGradient(0, yF, 0, yN);
      const col = edge ? (rush ? PRISM[Math.floor(this.clock * 8 + i) % PRISM.length] : this.o.palette[i === 0 ? 0 : 2]) : 'rgba(200,210,255,1)';
      lg.addColorStop(0, hexA(col, 0));
      lg.addColorStop(0.6, hexA(col, edge ? 0.55 + 0.35 * f.energy : 0.16));
      lg.addColorStop(1, hexA(col, edge ? 0.9 : 0.24));
      ctx.strokeStyle = lg;
      ctx.lineWidth = edge ? 2.2 : 1;
      ctx.beginPath();
      ctx.moveTo(xF, yF);
      ctx.lineTo(xN, yN);
      ctx.stroke();
    }
  }

  private drawBeatLines(f: FrameInfo): void {
    const ctx = this.ctx;
    const tm = f.tempo;
    const b0 = Math.ceil(tm.beat(f.t - f.approach * 0.12));
    const b1 = tm.beat(f.t + f.approach);
    const bpb = tm.beatsPerBar;
    for (let b = b0; b <= b1; b++) {
      const u = (tm.time(b) - f.t) / f.approach;
      if (u < -0.12 || u > 1) continue;
      const s = this.scaleAt(u);
      const y = this.yAt(u);
      const hw = (this.boardW / 2) * s;
      const bar = ((b % bpb) + bpb) % bpb === 0;
      const a = (bar ? 0.28 : 0.1) * Math.min(1, (1 - u) * 2.5);
      ctx.fillStyle = bar ? `rgba(190,170,255,${a})` : `rgba(160,170,255,${a})`;
      ctx.fillRect(this.cx - hw, y - (bar ? 1 : 0.5), hw * 2, bar ? 2 : 1);
    }
  }

  private drawLaneGlow(dt: number): void {
    const ctx = this.ctx;
    for (let l = 0; l < this.o.lanes; l++) {
      const p = this.lanePress[l];
      const fl = this.laneFlash[l];
      if (p > 0.01 || fl > 0.01) {
        const u1 = 0.5;
        const sN = 1;
        const sF = this.scaleAt(u1);
        const yN = this.hitY + this.laneW * 0.2;
        const yF = this.yAt(u1);
        const w = this.laneW * 0.5;
        const xN = this.laneX(l, sN);
        const xF = this.laneX(l, sF);
        const g = ctx.createLinearGradient(0, yF, 0, yN);
        const col = fl > p ? this.laneFlashColor[l] : '#9fe9ff';
        const a = Math.max(p * 0.45, fl * 0.55);
        g.addColorStop(0, hexA(col, 0));
        g.addColorStop(1, hexA(col, a));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(xF - w * sF, yF);
        ctx.lineTo(xF + w * sF, yF);
        ctx.lineTo(xN + w, yN);
        ctx.lineTo(xN - w, yN);
        ctx.closePath();
        ctx.fill();
      }
      this.lanePress[l] *= Math.exp(-dt * 7);
      this.laneFlash[l] *= Math.exp(-dt * 6);
    }
  }

  private drawHitLine(f: FrameInfo, rush: number): void {
    const ctx = this.ctx;
    const y = this.hitY;
    const hw = this.boardW / 2;
    const beat = f.tempo.beat(f.t);
    const ph = beat - Math.floor(beat);
    const pulse = Math.exp(-ph * 6) * (f.paused ? 0 : 1);
    // Prisma-Linie
    const g = ctx.createLinearGradient(this.cx - hw, 0, this.cx + hw, 0);
    const shift = (this.clock * (rush ? 0.8 : 0.15)) % 1;
    for (let i = 0; i <= 5; i++) g.addColorStop(i / 5, PRISM[(i + Math.floor(shift * 5)) % PRISM.length]);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = g;
    ctx.globalAlpha = 0.25 + 0.25 * pulse + 0.2 * f.energy;
    const bw = 7 + this.bass * 9;
    ctx.globalAlpha = Math.min(1, 0.25 + 0.25 * pulse + 0.2 * f.energy + this.bass * 0.35);
    ctx.fillRect(this.cx - hw, y - bw, hw * 2, bw * 2);
    ctx.globalAlpha = 0.95;
    ctx.fillRect(this.cx - hw, y - 1.5, hw * 2, 3);
    ctx.restore();
    // Rezeptoren
    const rw = this.laneW * 0.84;
    const rh = this.laneW * 0.27;
    for (let l = 0; l < this.o.lanes; l++) {
      const x = this.receptorX(l);
      const p = this.lanePress[l];
      ctx.lineWidth = 2;
      ctx.strokeStyle = `rgba(220,235,255,${0.35 + 0.35 * pulse + p * 0.3})`;
      roundRect(ctx, x - rw / 2, y - rh / 2, rw, rh, rh / 2);
      ctx.stroke();
      if (p > 0.02) {
        ctx.fillStyle = `rgba(160,230,255,${p * 0.25})`;
        ctx.fill();
      }
    }
  }

  private drawNotes(f: FrameInfo, rush: number): void {
    const ctx = this.ctx;
    const notes = f.session.notes;
    const t = f.t;
    const A = f.approach;
    // Startindex nachführen (Noten sind zeitlich sortiert)
    while (this.noteIdx < notes.length && notes[this.noteIdx].end < t - 1.0 && notes[this.noteIdx].state === 'done') this.noteIdx++;
    if (this.noteIdx > 0 && notes[this.noteIdx - 1] && notes[this.noteIdx - 1].end > t - 1.0) this.noteIdx = Math.max(0, this.noteIdx - 8);
    const visible: RuntimeNote[] = [];
    for (let i = this.noteIdx; i < notes.length; i++) {
      const n = notes[i];
      if (n.t > t + A * 1.02) break;
      visible.push(n);
    }
    // Hold-Körper zuerst
    for (const n of visible) if (n.type === 'hold') this.drawHoldBody(n, t, A, rush);
    // Akkord-Verbinder
    for (let i = 0; i < visible.length; i++) {
      const a = visible[i];
      if (!a.chord || a.state !== 'pending') continue;
      for (let j = i + 1; j < visible.length && Math.abs(visible[j].t - a.t) < 0.004; j++) {
        const b = visible[j];
        if (b.state !== 'pending') continue;
        const u = (a.t - t) / A;
        const s = this.scaleAt(u);
        const y = this.yAt(u);
        ctx.strokeStyle = `rgba(255,255,255,${0.5 * fadeIn(u)})`;
        ctx.lineWidth = 3 * s;
        ctx.beginPath();
        ctx.moveTo(this.laneX(a.lane, s), y);
        ctx.lineTo(this.laneX(b.lane, s), y);
        ctx.stroke();
      }
    }
    // Köpfe (fern -> nah)
    for (let i = visible.length - 1; i >= 0; i--) {
      const n = visible[i];
      if (n.state === 'done' && n.judgment !== 'miss') continue;
      if (n.state === 'tailPending') continue;
      let u = (n.t - t) / A;
      if (n.state === 'holding') u = 0;
      if (u < -0.25) continue;
      const missed = n.judgment === 'miss';
      const s = this.scaleAt(u);
      const y = this.yAt(u);
      const x = this.laneX(n.lane, s);
      const spr = missed ? this.sp.dead : rush && n.type === 'tap' ? this.sp.rush : this.sp[n.type];
      const alpha = (missed ? 0.4 * Math.max(0, 1 + u * 4) : 1) * fadeIn(u);
      this.drawSprite(spr, x, y, s, alpha);
      if (n.type === 'swipe' && n.dir && !missed) this.drawArrow(x, y, s, n.dir, alpha);
    }
  }

  private drawSprite(spr: NoteSprite, x: number, y: number, s: number, alpha: number): void {
    const ctx = this.ctx;
    const w = (spr.img.width / this.dpr) * s;
    const h = (spr.img.height / this.dpr) * s;
    ctx.globalAlpha = alpha;
    ctx.drawImage(spr.img, x - w / 2, y - h / 2, w, h);
    ctx.globalAlpha = 1;
  }

  private drawArrow(x: number, y: number, s: number, dir: SwipeDir, alpha: number): void {
    const ctx = this.ctx;
    const size = this.laneW * 0.13 * s;
    const ang = DIR_ANGLE[dir];
    const ph = (this.clock * 2.2) % 1;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ang);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let k = 0; k < 2; k++) {
      const off = (k - 0.5 + ph * 0.6) * size * 1.2;
      ctx.strokeStyle = `rgba(60,25,0,${0.85 * alpha * (1 - ph * 0.5)})`;
      ctx.lineWidth = size * 0.55;
      ctx.beginPath();
      ctx.moveTo(off - size * 0.5, -size * 0.8);
      ctx.lineTo(off + size * 0.4, 0);
      ctx.lineTo(off - size * 0.5, size * 0.8);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawHoldBody(n: RuntimeNote, t: number, A: number, rush: number): void {
    if (n.state === 'done' && n.tail === 'complete') return;
    const ctx = this.ctx;
    const holding = n.state === 'holding' || n.state === 'tailPending';
    const broken = n.tail === 'broken';
    const startT = holding ? Math.max(t, n.t) : broken && n.releasedAt > 0 ? Math.max(n.releasedAt, n.t) : n.t;
    let u1 = (startT - t) / A;
    const u2 = Math.min(1.02, (n.end - t) / A);
    if (holding) u1 = 0;
    if (u2 < -0.25 || u1 > 1.02 || u2 <= u1) return;
    u1 = Math.max(-0.25, u1);
    const s1 = this.scaleAt(u1);
    const s2 = this.scaleAt(u2);
    const y1 = this.yAt(u1);
    const y2 = this.yAt(u2);
    const x1 = this.laneX(n.lane, s1);
    const x2 = this.laneX(n.lane, s2);
    const w = this.laneW * 0.3;
    const g = ctx.createLinearGradient(0, y2, 0, y1);
    if (broken || n.judgment === 'miss') {
      g.addColorStop(0, 'rgba(120,115,150,0.05)');
      g.addColorStop(1, 'rgba(120,115,150,0.35)');
    } else {
      const a = holding ? 0.95 : 0.7;
      const c1 = rush ? PRISM[Math.floor(this.clock * 6) % PRISM.length] : '#ff6bd6';
      g.addColorStop(0, hexA(c1, 0.15));
      g.addColorStop(0.7, hexA('#a77bff', a * 0.75));
      g.addColorStop(1, hexA('#d8c4ff', a));
    }
    // Glow-Hülle
    if (!broken && this.o.quality !== 'low') {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = holding ? 0.5 : 0.25;
      ctx.fillStyle = g;
      trap(ctx, x1, y1, w * 1.7 * s1, x2, y2, w * 1.7 * s2);
      ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = g;
    trap(ctx, x1, y1, w * s1, x2, y2, w * s2);
    ctx.fill();
    // Energieströme
    if (holding && !broken) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let k = 0; k < 4; k++) {
        const ph = ((this.clock * 1.8 + k / 4) % 1);
        const u = u1 + (u2 - u1) * (1 - ph);
        const s = this.scaleAt(u);
        const yy = this.yAt(u);
        ctx.fillStyle = `rgba(255,255,255,${0.5 * (1 - ph)})`;
        ctx.fillRect(this.laneX(n.lane, s) - w * s, yy - 1.5 * s, w * 2 * s, 3 * s);
      }
      ctx.restore();
      if (Math.random() < 0.6) this.emit(this.receptorX(n.lane), this.hitY, this.glow.violet, 1, this.laneW * 4, this.laneW * 0.22, 0.35, Math.PI * 0.6, -Math.PI / 2, 0);
      this.lanePress[n.lane] = Math.max(this.lanePress[n.lane], 0.7);
    }
    // Schweif-Ende mit Swipe-Pfeil
    if (n.dir && !broken) {
      this.drawSprite(this.sp.swipe, x2, y2, s2 * 0.8, fadeIn(u2));
      this.drawArrow(x2, y2, s2 * 0.8, n.dir, fadeIn(u2));
    } else if (!broken) {
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath();
      ctx.ellipse(x2, y2, w * s2, this.laneW * 0.06 * s2, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawEffects(dt: number): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    // Ringe
    this.rings = this.rings.filter(r => {
      const age = this.clock - r.born;
      if (age > 0.4) return false;
      const k = age / 0.4;
      const size = r.size * (0.4 + easeOut(k) * 0.9);
      ctx.globalAlpha = (1 - k) * 0.9;
      ctx.drawImage(r.img, r.x - size / 2, r.y - size / 2, size, size);
      return true;
    });
    // Partikel
    const ps = this.particles;
    let w = 0;
    for (let i = 0; i < ps.length; i++) {
      const p = ps[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.pool.push(p);
        continue;
      }
      p.vy += p.grav * dt;
      p.vx *= Math.exp(-dt * 2.5);
      p.vy *= Math.exp(-dt * 1.5);
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
      const k = p.life / p.max;
      ctx.globalAlpha = Math.min(1, k * 1.6);
      const sz = p.size * (0.4 + 0.6 * k);
      if (p.vr !== 0) {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.drawImage(p.img, -sz / 2, -sz / 2, sz, sz);
        ctx.restore();
      } else ctx.drawImage(p.img, p.x - sz / 2, p.y - sz / 2, sz, sz);
      ps[w++] = p;
    }
    ps.length = w;
    ctx.restore();
    // Judgement-Popups
    ctx.globalAlpha = 1;
    this.popups = this.popups.filter(p => {
      const age = this.clock - p.born;
      if (age > p.life) return false;
      const pop = 1 + 0.35 * Math.exp(-age * 14);
      const a = (age < p.life - 0.2 ? 1 : (p.life - age) / 0.2) * 0.92;
      const sw = (p.sprite.w / this.dpr) * pop;
      const sh = (p.sprite.h / this.dpr) * pop;
      const yy = p.y - age * 18;
      ctx.globalAlpha = a;
      ctx.drawImage(p.sprite.img, p.x - sw / 2, yy - sh / 2, sw, sh);
      if (p.sub) {
        const w2 = p.sub.w / this.dpr;
        const h2 = p.sub.h / this.dpr;
        ctx.drawImage(p.sub.img, p.x - w2 / 2, yy - sh * 0.42 - h2 / 2, w2, h2);
      }
      return true;
    });
    this.bigPopups = this.bigPopups.filter(p => {
      const age = this.clock - p.born;
      if (age > p.life) return false;
      const k = age / p.life;
      const sc = 0.7 + 0.5 * easeOut(Math.min(1, age * 4)) + k * 0.1;
      const a = k < 0.75 ? 1 : (1 - k) / 0.25;
      const sw = (p.sprite.w / this.dpr) * sc;
      const sh = (p.sprite.h / this.dpr) * sc;
      ctx.globalAlpha = a;
      ctx.drawImage(p.sprite.img, p.x - sw / 2, p.y - sh / 2, sw, sh);
      return true;
    });
    ctx.globalAlpha = 1;
  }

  private drawHud(f: FrameInfo, dt: number): void {
    const ctx = this.ctx;
    const s = f.session;
    const W = this.W;
    const top = this.topInset + 10;
    const font = 'Unbounded Variable, Unbounded, system-ui, sans-serif';
    // Fortschritt
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(16, top, W - 32, 3);
    const pg = ctx.createLinearGradient(16, 0, W - 16, 0);
    pg.addColorStop(0, this.o.palette[0]);
    pg.addColorStop(1, this.o.palette[2]);
    ctx.fillStyle = pg;
    ctx.fillRect(16, top, (W - 32) * Math.max(0, Math.min(1, f.progress)), 3);
    // Punkte (hochzählend)
    this.scoreShown += (s.score - this.scoreShown) * Math.min(1, dt * 12);
    if (Math.abs(s.score - this.scoreShown) < 1) this.scoreShown = s.score;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 22px ${font}`;
    ctx.fillText(formatScore(Math.round(this.scoreShown)), W - 64, top + 14);
    ctx.font = `500 11px Outfit Variable, Outfit, system-ui, sans-serif`;
    ctx.fillStyle = 'rgba(220,215,255,0.7)';
    ctx.fillText(`${(s.accuracy * 100).toFixed(2)} %`, W - 64, top + 42);
    // Leben (Rauten)
    ctx.textAlign = 'left';
    const lp = this.lifePulse;
    this.lifePulse *= Math.exp(-dt * 6);
    for (let i = 0; i < s.maxLives; i++) {
      const x = 22 + i * 17;
      const y = top + 24;
      const on = i < s.lives;
      const sc = on && i === s.lives - 1 ? 1 + lp * 0.4 : 1;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.PI / 4);
      ctx.scale(sc, sc);
      ctx.fillStyle = on ? (s.lives <= 1 ? '#ff4d6d' : '#7cf6ff') : 'rgba(255,255,255,0.14)';
      if (on) {
        ctx.shadowColor = s.lives <= 1 ? '#ff4d6d' : '#5ff3ff';
        ctx.shadowBlur = 8;
      }
      ctx.fillRect(-5, -5, 10, 10);
      ctx.restore();
    }
    // Multiplikator
    const mp = this.multPulse;
    this.multPulse *= Math.exp(-dt * 5);
    const mx = 22;
    const my = top + 52;
    ctx.save();
    ctx.translate(mx + 22, my + 14);
    ctx.scale(1 + mp * 0.3, 1 + mp * 0.3);
    ctx.font = `800 18px ${font}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const mg = ctx.createLinearGradient(-20, 0, 20, 0);
    mg.addColorStop(0, '#7cf6ff');
    mg.addColorStop(1, '#ff7ae0');
    ctx.fillStyle = s.multiplier > 1 ? mg : 'rgba(255,255,255,0.5)';
    ctx.fillText(`×${s.multiplier}`, 0, 0);
    ctx.restore();
    // Fortschritt zum nächsten Multiplikator (kleiner Balken)
    const per = s.rules.streakPerLevel;
    const frac = s.multiplier >= s.rules.maxMultiplier ? 1 : (s.perfectStreak % per) / per;
    ctx.fillStyle = 'rgba(255,255,255,0.15)';
    ctx.fillRect(mx, my + 30, 44, 3);
    ctx.fillStyle = '#b08bff';
    ctx.fillRect(mx, my + 30, 44 * frac, 3);
    // Combo (groß, hinter den Noten sichtbar)
    if (s.combo >= 3) {
      const cp = this.comboPulse;
      this.comboPulse *= Math.exp(-dt * 9);
      const y = this.yAt(0.62);
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.globalAlpha = 0.42 + cp * 0.3;
      ctx.font = `800 ${Math.round(46 + cp * 6)}px ${font}`;
      ctx.fillStyle = s.rushActive ? PRISM[Math.floor(this.clock * 10) % PRISM.length] : '#ffffff';
      ctx.fillText(String(s.combo), this.cx, y);
      ctx.globalAlpha = 0.5;
      ctx.font = `600 11px ${font}`;
      ctx.fillStyle = '#cfc8ff';
      ctx.fillText('COMBO', this.cx, y + 34);
      ctx.restore();
    }
    // Prisma-Ladung unter der Trefferlinie
    const by = this.hitY + this.laneW * 0.4;
    const bw = this.boardW * 0.72;
    const bx = this.cx - bw / 2;
    ctx.fillStyle = 'rgba(255,255,255,0.1)';
    roundRect(ctx, bx, by, bw, 5, 2.5);
    ctx.fill();
    const charge = s.rushActive ? s.rushProgress : s.charge;
    if (charge > 0) {
      const cg = ctx.createLinearGradient(bx, 0, bx + bw, 0);
      PRISM.forEach((c, i) => cg.addColorStop(i / (PRISM.length - 1), c));
      ctx.fillStyle = cg;
      const cw = bw * charge;
      roundRect(ctx, this.cx - cw / 2, by, cw, 5, 2.5);
      ctx.fill();
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.font = `600 9px ${font}`;
    ctx.fillStyle = s.rushActive ? '#ffffff' : 'rgba(220,215,255,0.55)';
    ctx.fillText(s.rushActive ? 'PHOTON RUSH ×2' : s.charge >= 0.999 ? 'BEREIT' : 'PRISMA', this.cx, by + 9);
    if (this.o.showFps) {
      ctx.textAlign = 'left';
      ctx.font = '500 10px system-ui';
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      ctx.fillText(`${Math.round(f.fps)} fps`, 16, this.H - this.bottomInset - 18);
    }
  }

  reset(): void {
    this.particles.length = 0;
    this.popups.length = 0;
    this.bigPopups.length = 0;
    this.rings.length = 0;
    this.noteIdx = 0;
    this.scoreShown = 0;
  }
}

function trap(ctx: CanvasRenderingContext2D, x1: number, y1: number, w1: number, x2: number, y2: number, w2: number): void {
  ctx.beginPath();
  ctx.moveTo(x2 - w2, y2);
  ctx.lineTo(x2 + w2, y2);
  ctx.lineTo(x1 + w1, y1);
  ctx.lineTo(x1 - w1, y1);
  ctx.closePath();
}

const easeOut = (x: number): number => 1 - Math.pow(1 - Math.max(0, Math.min(1, x)), 3);
const fadeIn = (u: number): number => (u > 0.82 ? Math.max(0, (1.02 - u) / 0.2) : 1);

function hexA(color: string, a: number): string {
  if (color.startsWith('rgba')) return color.replace(/[\d.]+\)$/, `${a})`);
  if (color.startsWith('rgb(')) return color.replace('rgb(', 'rgba(').replace(')', `,${a})`);
  const n = parseInt(color.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

export function formatScore(n: number): string {
  return n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

function readSafeInsets(): { top: number; bottom: number } {
  const el = document.createElement('div');
  el.style.cssText = 'position:fixed;top:0;left:0;padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom);visibility:hidden;pointer-events:none';
  document.body.appendChild(el);
  const cs = getComputedStyle(el);
  const top = parseFloat(cs.paddingTop) || 0;
  const bottom = parseFloat(cs.paddingBottom) || 0;
  el.remove();
  return { top, bottom };
}
