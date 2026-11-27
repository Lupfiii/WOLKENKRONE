// Canvas-Partikel (2D) für Feiern: Konfetti in Teamfarben, Goldstaub, Funken. Läuft auch ohne WebGL.
import { useEffect, useRef } from 'react';

export interface ParticlesProps {
  kind: 'confetti' | 'gold' | 'embers';
  colors?: string[];
  density?: number;
  /** Einmaliger Ausbruch statt Dauerregen. */
  burst?: boolean;
  active?: boolean;
}

interface Particle { x: number; y: number; vx: number; vy: number; size: number; rotation: number; spin: number; color: string; life: number; max: number; shape: number }

export function Particles({ kind, colors = ['#ffc266', '#fff0c4', '#e6c98a'], density = 1, burst = false, active = true }: ParticlesProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const palette = colors.join('|');
  useEffect(() => {
    const element = canvas.current;
    const context = element?.getContext('2d');
    if (!element || !context || !active) return;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;
    const tint = palette.split('|');
    let width = 0, height = 0, frame = 0, last = performance.now();
    const resize = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
      width = element.clientWidth; height = element.clientHeight;
      element.width = width * ratio; element.height = height * ratio; context.setTransform(ratio, 0, 0, ratio, 0, 0);
    };
    resize();
    const observer = new ResizeObserver(resize); observer.observe(element);
    const particles: Particle[] = [];
    const spawn = (initial = false): Particle => {
      const color = tint[Math.floor(Math.random() * tint.length)];
      if (kind === 'confetti') return { x: burst ? width / 2 + (Math.random() - .5) * width * .2 : Math.random() * width, y: burst ? height * .55 : initial ? Math.random() * -height : -20,
        vx: burst ? (Math.random() - .5) * width * 1.1 : (Math.random() - .5) * 40, vy: burst ? -height * (0.9 + Math.random() * .7) : 60 + Math.random() * 90,
        size: 6 + Math.random() * 9, rotation: Math.random() * 6, spin: (Math.random() - .5) * 12, color, life: 0, max: 6 + Math.random() * 3, shape: Math.random() };
      if (kind === 'embers') return { x: Math.random() * width, y: height + Math.random() * (initial ? -height : 20), vx: (Math.random() - .5) * 20, vy: -(30 + Math.random() * 60),
        size: 1.2 + Math.random() * 2.6, rotation: 0, spin: 0, color, life: 0, max: 4 + Math.random() * 4, shape: 0 };
      return { x: Math.random() * width, y: initial ? Math.random() * height : -10, vx: (Math.random() - .5) * 14, vy: 14 + Math.random() * 30,
        size: 1 + Math.random() * 2.4, rotation: 0, spin: 0, color, life: 0, max: 8 + Math.random() * 6, shape: 0 };
    };
    const target = Math.round((kind === 'confetti' ? 160 : 90) * density);
    for (let i = 0; i < target; i++) particles.push(spawn(true));
    const draw = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05); last = now;
      context.clearRect(0, 0, width, height);
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.life += dt;
        if (kind === 'confetti') { p.vy += (burst ? height * 1.1 : 20) * dt; p.vx *= 0.99; p.vy = Math.min(p.vy, burst ? height * .5 : 160); }
        p.x += p.vx * dt + (kind === 'gold' ? Math.sin(now / 900 + i) * 6 * dt : 0);
        p.y += p.vy * dt; p.rotation += p.spin * dt;
        const fade = Math.min(1, p.life * 3, (p.max - p.life) * 1.5);
        if (p.life > p.max || p.y > height + 30 || p.y < -height * 1.5) {
          if (burst) { particles.splice(i, 1); continue; }
          particles[i] = spawn(); continue;
        }
        context.globalAlpha = Math.max(0, fade);
        context.fillStyle = p.color;
        if (kind === 'confetti') {
          context.save(); context.translate(p.x, p.y); context.rotate(p.rotation);
          const flip = Math.abs(Math.cos(p.rotation * 1.7));
          if (p.shape > .5) context.fillRect(-p.size / 2, -p.size * .3 * flip, p.size, p.size * .6 * flip);
          else { context.beginPath(); context.moveTo(0, -p.size / 2); context.lineTo(p.size / 2 * flip, 0); context.lineTo(0, p.size / 2); context.lineTo(-p.size / 2 * flip, 0); context.fill(); }
          context.restore();
        } else {
          context.shadowColor = p.color; context.shadowBlur = p.size * 4;
          context.beginPath(); context.arc(p.x, p.y, p.size, 0, Math.PI * 2); context.fill();
          context.shadowBlur = 0;
        }
      }
      context.globalAlpha = 1;
      if (particles.length) frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(frame); observer.disconnect(); };
  }, [kind, palette, density, burst, active]);
  return <canvas ref={canvas} className="particles" aria-hidden="true" />;
}
