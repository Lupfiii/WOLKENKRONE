// Kleine UI-Bausteine des Editors: Bottom-Sheet, Busy-Overlay, Zahlen-Stepper.
import type { ComponentChildren, JSX } from 'preact';
import { useEffect } from 'preact/hooks';
import { Icon } from '../../ui/icons';
import { ui } from '../../ui/store';
import { ed } from '../state';

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ComponentChildren }): JSX.Element {
  useEffect(() => {
    const k = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div class="overlay ed-sheet-wrap" onClick={e => e.target === e.currentTarget && onClose()}>
      <div class="ed-sheet glass" role="dialog" aria-modal="true" aria-label={title}>
        <div class="ed-sheet-head">
          <h2>{title}</h2>
          <button class="icon-btn" aria-label="Schließen" onClick={() => { ui('uiBack'); onClose(); }}>
            <Icon name="close" size={20} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function BusyOverlay(): JSX.Element | null {
  const b = ed.busy;
  if (!b) return null;
  const pct = Math.round(Math.max(0, Math.min(1, b.progress)) * 100);
  return (
    <div class="overlay ed-busy" role="alertdialog" aria-live="polite" aria-label={b.title}>
      <div class="modal glass ed-busy-card">
        <div class="ed-busy-ring" style={{ '--pct': `${pct}` }}>
          <svg viewBox="0 0 100 100" aria-hidden="true">
            <defs>
              <linearGradient id="edbusy" x1="0" x2="1" y1="0" y2="1">
                <stop offset="0" stop-color="#5ff3ff" />
                <stop offset="0.5" stop-color="#8b6bff" />
                <stop offset="1" stop-color="#ff5fd2" />
              </linearGradient>
            </defs>
            <circle cx="50" cy="50" r="42" class="trk" />
            <circle cx="50" cy="50" r="42" class="val" style={{ strokeDasharray: `${(pct / 100) * 263.9} 263.9` }} />
          </svg>
          <b class="display mono">{pct}<small>%</small></b>
        </div>
        <h2>{b.title}</h2>
        <p class="muted">{b.detail}</p>
        {b.cancellable && (
          <button class="btn block ghost" onClick={() => { ui('uiBack'); ed.cancelBusy(); }}>
            Abbrechen
          </button>
        )}
      </div>
    </div>
  );
}

export function Stepper({ value, label, onChange, min, max, format }: { value: number; label: string; onChange: (v: number) => void; min: number; max: number; format?: (v: number) => string }): JSX.Element {
  return (
    <div class="ed-stepper" role="group" aria-label={label}>
      <button class="icon-btn" aria-label={`${label} verringern`} disabled={value <= min} onClick={() => { ui('uiToggle'); onChange(value - 1); }}>
        <Icon name="minus" size={18} />
      </button>
      <b class="display mono">{format ? format(value) : value}</b>
      <button class="icon-btn" aria-label={`${label} erhöhen`} disabled={value >= max} onClick={() => { ui('uiToggle'); onChange(value + 1); }}>
        <Icon name="plus" size={18} />
      </button>
    </div>
  );
}
