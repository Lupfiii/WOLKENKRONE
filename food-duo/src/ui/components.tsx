// UI-Bausteine von FOOD DUO.
import { ChevronLeft, X } from 'lucide-react';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { Member } from '../core/model';
import { formatScore, scoreTier } from '../core/scoring';
import { useImageUrl } from '../data/images';
import { goBack } from '../app/router';
import { getPrefs, haptic } from './feedback';

// ───────────── Logo ─────────────
export function Logo({ size = 72, animated = false }: { size?: number; animated?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" role="img" aria-label="FOOD DUO Logo" className={animated ? 'logo' : undefined}>
      <defs>
        <linearGradient id="fd-l" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#d9714b" />
          <stop offset="1" stopColor="#b9502f" />
        </linearGradient>
        <linearGradient id="fd-r" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f2a54f" />
          <stop offset="1" stopColor="#de7f2c" />
        </linearGradient>
        <clipPath id="fd-clip">
          <circle cx="46" cy="64" r="31" />
        </clipPath>
      </defs>
      {/* Dampf */}
      <g fill="none" stroke="#75844a" strokeWidth="5" strokeLinecap="round">
        <path d="M50 30c-5-6 5-9 0-16" />
        <path d="M70 30c-5-6 5-9 0-16" />
      </g>
      <circle cx="46" cy="64" r="31" fill="url(#fd-l)" />
      <circle cx="74" cy="64" r="31" fill="url(#fd-r)" />
      {/* Schnittmenge = das Duo */}
      <circle cx="74" cy="64" r="31" fill="#fff4e6" clipPath="url(#fd-clip)" />
      <path d="M60 56c2.2-4.6 9-3.4 9 1.6 0 4.6-6.4 8-9 10.6-2.6-2.6-9-6-9-10.6 0-5 6.8-6.2 9-1.6z" fill="#c65d3b" />
    </svg>
  );
}

export function Wordmark({ size = 22 }: { size?: number }) {
  return (
    <span className="display" style={{ fontSize: size, fontWeight: 700, letterSpacing: '0.08em' }}>
      FOOD <span style={{ color: 'var(--terracotta)' }}>DUO</span>
    </span>
  );
}

// ───────────── Overlays (per Portal, damit `position: fixed` unabhängig von Seitenanimationen ist) ─────────────
export function Portal({ children }: { children: ReactNode }) {
  return createPortal(children, document.body);
}

export function Sheet({ open, onClose, children, label }: { open: boolean; onClose: () => void; children: ReactNode; label?: string }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <Portal>
      <div className="scrim" onClick={onClose} />
      <div className="sheet" role="dialog" aria-modal="true" aria-label={label}>
        <div className="grabber" />
        {children}
      </div>
    </Portal>
  );
}

export function Modal({ open, onClose, children, label, dismissable = true }: { open: boolean; onClose: () => void; children: ReactNode; label?: string; dismissable?: boolean }) {
  useEffect(() => {
    if (!open) return;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = '';
    };
  }, [open]);
  if (!open) return null;
  return (
    <Portal>
      <div className="scrim" onClick={dismissable ? onClose : undefined} />
      <div className="modal" onClick={dismissable ? onClose : undefined}>
        <div className="modal-card" role="dialog" aria-modal="true" aria-label={label} onClick={e => e.stopPropagation()}>
          {dismissable && (
            <button className="icon-btn ghost" style={{ position: 'absolute', right: 12, top: 12 }} onClick={onClose} aria-label="Schließen">
              <X size={20} />
            </button>
          )}
          {children}
        </div>
      </div>
    </Portal>
  );
}

export function Confirm({ open, title, text, confirmLabel = 'Bestätigen', danger, onConfirm, onClose, children }: {
  open: boolean; title: string; text?: string; confirmLabel?: string; danger?: boolean; onConfirm: () => void; onClose: () => void; children?: ReactNode;
}) {
  return (
    <Modal open={open} onClose={onClose} label={title}>
      <div className="stack">
        <h2>{title}</h2>
        {text && <p className="muted">{text}</p>}
        {children}
        <div className="row mt-s">
          <button className="btn ghost grow" onClick={onClose}>Abbrechen</button>
          <button className={`btn grow ${danger ? 'danger' : 'primary'}`} onClick={() => { onConfirm(); onClose(); }}>{confirmLabel}</button>
        </div>
      </div>
    </Modal>
  );
}

// ───────────── Kopfzeile ─────────────
export function TopBar({ title, kicker, back, right, sticky }: { title?: ReactNode; kicker?: string; back?: string | (() => void); right?: ReactNode; sticky?: boolean }) {
  return (
    <header className={`topbar${sticky ? ' sticky' : ''}`}>
      {back !== undefined && (
        <button className="icon-btn" aria-label="Zurück" onClick={() => (typeof back === 'function' ? back() : goBack(back))}>
          <ChevronLeft size={22} />
        </button>
      )}
      <div className="title">
        {kicker && <div className="kicker">{kicker}</div>}
        {typeof title === 'string' ? <h1 className="ellipsis">{title}</h1> : title}
      </div>
      {right}
    </header>
  );
}

/** Wischgeste vom linken Rand = zurück (installierte iOS-PWAs haben keine System-Geste). */
export function useSwipeBack(onBack: () => void, enabled = true) {
  useEffect(() => {
    if (!enabled) return;
    let sx = 0;
    let sy = 0;
    let tracking = false;
    const start = (e: TouchEvent) => {
      const t = e.touches[0];
      if (!t || t.clientX > 28) return;
      tracking = true;
      sx = t.clientX;
      sy = t.clientY;
    };
    const end = (e: TouchEvent) => {
      if (!tracking) return;
      tracking = false;
      const t = e.changedTouches[0];
      if (!t) return;
      if (t.clientX - sx > 80 && Math.abs(t.clientY - sy) < 60) {
        haptic();
        onBack();
      }
    };
    document.addEventListener('touchstart', start, { passive: true });
    document.addEventListener('touchend', end, { passive: true });
    return () => {
      document.removeEventListener('touchstart', start);
      document.removeEventListener('touchend', end);
    };
  }, [onBack, enabled]);
}

// ───────────── Avatar ─────────────
export function Avatar({ member, size = 40, style }: { member: Pick<Member, 'displayName' | 'avatar' | 'accent'> | null | undefined; size?: number; style?: CSSProperties }) {
  const initial = (member?.displayName ?? '?').trim().charAt(0).toUpperCase();
  return (
    <span className="avatar" style={{ width: size, height: size, fontSize: size * 0.42, background: member?.accent ?? 'var(--surface-3)', ...style }} aria-label={member?.displayName}>
      {member?.avatar ? <img src={member.avatar} alt="" /> : initial}
    </span>
  );
}

// ───────────── Cover / Foto ─────────────
const CAT_EMOJI: Record<string, string> = {
  Hauptgericht: '🍝', Frühstück: '🥞', Snack: '🥨', Dessert: '🍰', Backen: '🥐', Streetfood: '🌮', Salat: '🥗', Suppe: '🍜', Getränk: '🧋', Fingerfood: '🍢',
};
export function categoryEmoji(cat: string): string {
  return CAT_EMOJI[cat] ?? '🍽️';
}
const ART = [
  ['#f3c9a5', '#e7905f'], ['#e9d8b4', '#b8a26a'], ['#f6d7b8', '#d8743f'], ['#dfe2c3', '#97a45d'], ['#f2d4c8', '#c96b55'], ['#f4e1c1', '#e2a54e'],
];
function hashStr(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

export function Cover({ duoId, photoId, title, category, variant = 'thumb', className, style, children }: {
  duoId: string | undefined; photoId: string | null | undefined; title: string; category?: string; variant?: 'thumb' | 'full'; className?: string; style?: CSSProperties; children?: ReactNode;
}) {
  const url = useImageUrl(duoId, photoId, variant);
  const [a, b] = ART[hashStr(title) % ART.length]!;
  return (
    <div className={`cover ${className ?? ''}`} style={style}>
      {url ? (
        <img src={url} alt={title} loading="lazy" decoding="async" />
      ) : (
        <div className="cover-art" style={{ background: `radial-gradient(circle at 30% 25%, ${a}, ${b})` }} aria-hidden>
          {photoId ? <span className="skeleton" style={{ position: 'absolute', inset: 0, borderRadius: 0, opacity: 0.4 }} /> : categoryEmoji(category ?? '')}
        </div>
      )}
      {children}
    </div>
  );
}

// ───────────── Zahlen & Ringe ─────────────
export function useCountUp(target: number, ms = 1200, start = true): number {
  const [v, setV] = useState(start ? 0 : target);
  useEffect(() => {
    if (!start) return;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduce) {
      setV(target);
      return;
    }
    let raf = 0;
    const t0 = performance.now();
    const step = (t: number) => {
      const p = Math.min(1, (t - t0) / ms);
      const eased = 1 - Math.pow(1 - p, 3);
      setV(target * eased);
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, ms, start]);
  return v;
}

export function AnimatedScore({ value, ms = 1400, className, style }: { value: number; ms?: number; className?: string; style?: CSSProperties }) {
  const v = useCountUp(value, ms);
  return <span className={className} style={style}>{formatScore(v)}</span>;
}

export function ScoreRing({ value, size = 120, stroke = 10, ms = 1400, label, color, children }: {
  value: number | null; size?: number; stroke?: number; ms?: number; label?: string; color?: string; children?: ReactNode;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const shown = useCountUp(value ?? 0, ms, value != null);
  const tier = value != null ? scoreTier(value) : null;
  const col = color ?? tier?.color ?? 'var(--line)';
  return (
    <div style={{ position: 'relative', width: size, height: size }}>
      <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }} aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--surface-3)" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={col} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - Math.min(1, shown / 10))} />
      </svg>
      <div className="ring-label">
        {children ?? (
          <div>
            <div className="big-num" style={{ fontSize: size * 0.3, lineHeight: 1 }}>{value != null ? formatScore(shown) : '–'}</div>
            {label && <div className="tiny muted" style={{ marginTop: 4, fontWeight: 700 }}>{label}</div>}
          </div>
        )}
      </div>
    </div>
  );
}

export function ScoreBadge({ value, onPhoto }: { value: number | null; onPhoto?: boolean }) {
  if (value == null) return null;
  const tier = scoreTier(value);
  return (
    <span className={`score-badge${onPhoto ? ' on-photo' : ''}`} title={tier.label}>
      <span style={{ color: tier.color }}>★</span> {formatScore(value)}
    </span>
  );
}

// ───────────── Eingaben ─────────────
export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className="switch">
      <input type="checkbox" role="switch" aria-label={label} checked={checked} onChange={e => { haptic(); onChange(e.target.checked); }} />
      <span className="track" />
      <span className="thumb" />
    </label>
  );
}

export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: ReactNode }[]; onChange: (v: T) => void }) {
  return (
    <div className="segmented" role="tablist">
      {options.map(o => (
        <button key={o.value} role="tab" aria-selected={o.value === value} className={o.value === value ? 'on' : ''} onClick={() => { haptic(); onChange(o.value); }}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Stepper({ value, min, max, onChange, label }: { value: number; min: number; max: number; onChange: (v: number) => void; label: string }) {
  return (
    <div className="stepper" aria-label={label}>
      <button type="button" aria-label={`${label} verringern`} onClick={() => { haptic(); onChange(Math.max(min, value - 1)); }}>−</button>
      <span aria-live="polite">{value}</span>
      <button type="button" aria-label={`${label} erhöhen`} onClick={() => { haptic(); onChange(Math.min(max, value + 1)); }}>+</button>
    </div>
  );
}

export function Empty({ art, title, text, action }: { art: string; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="empty">
      <div className="art" aria-hidden>{art}</div>
      <h3>{title}</h3>
      {text && <p className="muted small" style={{ maxWidth: 300 }}>{text}</p>}
      {action}
    </div>
  );
}

// ───────────── Konfetti ─────────────
export function fireConfetti(intensity: 1 | 2 | 3 = 1) {
  if (!getPrefs().confetti || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  const canvas = document.createElement('canvas');
  canvas.className = 'confetti';
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = innerWidth * dpr;
  canvas.height = innerHeight * dpr;
  document.body.appendChild(canvas);
  const ctx = canvas.getContext('2d')!;
  ctx.scale(dpr, dpr);
  const colors = ['#c65d3b', '#e8913a', '#75844a', '#d4a63a', '#f3d9b8', '#ffffff'];
  const n = 70 * intensity;
  const parts = Array.from({ length: n }, (_, i) => ({
    x: innerWidth / 2 + (Math.random() - 0.5) * 80,
    y: innerHeight * 0.42,
    vx: (Math.random() - 0.5) * 12 * (0.6 + intensity * 0.25),
    vy: -Math.random() * 13 - 5,
    r: Math.random() * Math.PI,
    vr: (Math.random() - 0.5) * 0.3,
    w: 6 + Math.random() * 6,
    h: 8 + Math.random() * 8,
    c: colors[i % colors.length]!,
    shape: Math.random() < 0.3 ? 1 : 0,
  }));
  const t0 = performance.now();
  const frame = (t: number) => {
    const age = t - t0;
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    for (const p of parts) {
      p.vy += 0.32;
      p.vx *= 0.99;
      p.x += p.vx;
      p.y += p.vy;
      p.r += p.vr;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - age / 2800);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.r);
      ctx.fillStyle = p.c;
      if (p.shape) {
        ctx.beginPath();
        ctx.arc(0, 0, p.w / 2, 0, Math.PI * 2);
        ctx.fill();
      } else ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.r * 2)) + 2);
      ctx.restore();
    }
    if (age < 2900) requestAnimationFrame(frame);
    else canvas.remove();
  };
  requestAnimationFrame(frame);
}

// ───────────── Swipe-Zeile (nach links wischen = Aktion) ─────────────
export function SwipeRow({ children, onSwipe, actionLabel = 'Löschen' }: { children: ReactNode; onSwipe: () => void; actionLabel?: string }) {
  const fg = useRef<HTMLDivElement>(null);
  const st = useRef({ x: 0, y: 0, dx: 0, active: false, locked: false });
  return (
    <div className="swipe-row">
      <div className="swipe-bg" aria-hidden>{actionLabel}</div>
      <div
        ref={fg}
        className="swipe-fg"
        onTouchStart={e => {
          const t = e.touches[0]!;
          st.current = { x: t.clientX, y: t.clientY, dx: 0, active: true, locked: false };
          if (fg.current) fg.current.style.transition = 'none';
        }}
        onTouchMove={e => {
          const s = st.current;
          if (!s.active) return;
          const t = e.touches[0]!;
          const dx = t.clientX - s.x;
          const dy = t.clientY - s.y;
          if (!s.locked) {
            if (Math.abs(dy) > Math.abs(dx)) { s.active = false; return; }
            if (Math.abs(dx) > 8) s.locked = true;
          }
          s.dx = Math.min(0, dx);
          if (fg.current) fg.current.style.transform = `translateX(${s.dx}px)`;
        }}
        onTouchEnd={() => {
          const s = st.current;
          s.active = false;
          if (!fg.current) return;
          fg.current.style.transition = '';
          if (s.dx < -110) {
            fg.current.style.transform = 'translateX(-100%)';
            haptic('medium');
            setTimeout(onSwipe, 200);
          } else fg.current.style.transform = '';
        }}
      >
        {children}
      </div>
    </div>
  );
}
