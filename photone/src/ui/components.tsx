// Wiederverwendbare UI-Bausteine.
import type { ComponentChildren, JSX } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import type { CoverSpec } from '../core/types';
import { addCoverJob, drawCover } from './cover';
import { Icon, STAR_PATH } from './icons';
import { nav, store, ui, useStore } from './store';
import { audio } from '../audio/engine';

export function CoverCanvas({ spec, palette, size = 160, fps = 30, energy = false, class: cls }: { spec: CoverSpec; palette: [string, string, string]; size?: number; fps?: number; energy?: boolean; class?: string }): JSX.Element {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const px = Math.round(size * dpr);
    c.width = px;
    c.height = px;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const e = { bass: 0, mid: 0, high: 0, level: 0 };
    let visible = true;
    const io = typeof IntersectionObserver !== 'undefined' ? new IntersectionObserver(es => (visible = es[0]?.isIntersecting ?? true)) : null;
    io?.observe(c);
    const stop = addCoverJob(t => {
      if (!visible) return;
      if (energy) audio.energy(e);
      drawCover(ctx, px, spec, palette, t, energy ? e.bass : 0);
    }, fps);
    return () => {
      stop();
      io?.disconnect();
    };
  }, [spec.motif, spec.seed, palette.join(), size, fps, energy]);
  return <canvas ref={ref} class={cls ?? 'cover-canvas'} />;
}

export function Stars({ n, max = 5, lg }: { n: number; max?: number; lg?: boolean }): JSX.Element {
  return (
    <span class={`stars${lg ? ' lg' : ''}`} aria-label={`${n} von ${max} Sternen`}>
      {Array.from({ length: max }, (_, i) => (
        <svg viewBox="0 0 24 24" key={i}>
          <path d={STAR_PATH} class={i < n ? 'on' : 'off'} />
        </svg>
      ))}
    </span>
  );
}

export function TopBar({ title, right, onBack }: { title: string; right?: ComponentChildren; onBack?: () => void }): JSX.Element {
  return (
    <div class="topbar">
      <button class="icon-btn" aria-label="Zurück" onClick={() => (onBack ? onBack() : nav.back())}>
        <Icon name="back" />
      </button>
      <h1>{title}</h1>
      {right}
    </div>
  );
}

export function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }): JSX.Element {
  return (
    <button
      class={`toggle${on ? ' on' : ''}`}
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => {
        ui('uiToggle');
        onChange(!on);
      }}
    />
  );
}

export function Segmented<T extends string | number>({ value, options, onChange }: { value: T; options: Array<{ v: T; label: string }>; onChange: (v: T) => void }): JSX.Element {
  return (
    <div class="seg" role="radiogroup">
      {options.map(o => (
        <button
          key={String(o.v)}
          role="radio"
          aria-checked={o.v === value}
          class={o.v === value ? 'on' : ''}
          onClick={() => {
            ui('uiToggle');
            onChange(o.v);
          }}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function SliderSetting({ label, hint, value, min, max, step, format, onInput }: { label: string; hint?: string; value: number; min: number; max: number; step: number; format: (v: number) => string; onInput: (v: number) => void }): JSX.Element {
  return (
    <div>
      <div class="setting" style={{ borderBottom: 'none', paddingBottom: '0' }}>
        <div class="label">
          <b>{label}</b>
          {hint && <small>{hint}</small>}
        </div>
        <div class="value mono">{format(value)}</div>
      </div>
      <div class="slider-row">
        <input type="range" min={min} max={max} step={step} value={value} aria-label={label} onInput={e => onInput(parseFloat((e.target as HTMLInputElement).value))} />
      </div>
    </div>
  );
}

export function Toasts(): JSX.Element {
  const { toasts } = useStore();
  return (
    <div class="toasts" aria-live="polite">
      {toasts.map(t => (
        <div key={t.id} class={`toast glass${t.out ? ' out' : ''}`}>
          <div class="ti">
            <Icon name={t.icon ?? 'spark'} size={20} />
          </div>
          <div>
            <b>{t.title}</b>
            {t.text && <small>{t.text}</small>}
          </div>
        </div>
      ))}
    </div>
  );
}

export function Modal(): JSX.Element | null {
  const { modal } = useStore();
  if (!modal) return null;
  const close = (): void => store.set({ modal: null });
  return (
    <div class="overlay" onClick={e => e.target === e.currentTarget && close()}>
      <div class="modal glass" role="dialog" aria-modal="true">
        <h2>{modal.title}</h2>
        <p class="muted" style={{ lineHeight: 1.45 }}>{modal.text}</p>
        <div class="col" style={{ marginTop: '16px' }}>
          <button
            class={`btn block ${modal.danger ? 'danger' : 'primary'}`}
            onClick={() => {
              close();
              modal.onConfirm();
            }}
          >
            {modal.confirm}
          </button>
          <button class="btn block ghost" onClick={() => { ui('uiBack'); close(); }}>
            {modal.cancel ?? 'Abbrechen'}
          </button>
        </div>
      </div>
    </div>
  );
}

export function LevelRing({ level, frac, size = 46 }: { level: number; frac: number; size?: number }): JSX.Element {
  const r = size / 2 - 3;
  const c = 2 * Math.PI * r;
  return (
    <div class="level-ring" style={{ width: `${size}px`, height: `${size}px` }}>
      <svg width={size} height={size}>
        <defs>
          <linearGradient id="lr" x1="0" x2="1">
            <stop offset="0" stop-color="#5ff3ff" />
            <stop offset="1" stop-color="#ff5fd2" />
          </linearGradient>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={r} stroke="rgba(255,255,255,0.12)" stroke-width="4" fill="none" />
        <circle cx={size / 2} cy={size / 2} r={r} stroke="url(#lr)" stroke-width="4" fill="none" stroke-linecap="round" stroke-dasharray={`${c * frac} ${c}`} />
      </svg>
      <b>{level}</b>
    </div>
  );
}

export function fmtTime(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export const DIFF_COLORS: Record<string, [string, string]> = {
  easy: ['#7dffb0', 'rgba(125,255,176,0.45)'],
  normal: ['#5ff3ff', 'rgba(95,243,255,0.45)'],
  hard: ['#a98bff', 'rgba(169,139,255,0.5)'],
  extreme: ['#ff5fd2', 'rgba(255,95,210,0.5)'],
};
