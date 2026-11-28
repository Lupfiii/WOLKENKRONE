// React-Komponenten des Designsystems (dünne Hüllen um ui.css; keine Spiellogik).
import {
  createContext, useCallback, useContext, useEffect, useMemo, useRef, useState,
  type ButtonHTMLAttributes, type CSSProperties, type HTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes,
} from 'react';
import { iconNames, type IconName } from './sprites/sprites.js';
import type { Crest, CrestShape } from '../contracts/index.js';
import crestSprite from './crests/crests.svg?url';
import './fonts.js';
import './ui.css';

type Style = CSSProperties & Record<`--${string}`, string | number>;
const cx = (...names: (string | false | null | undefined)[]) => names.filter(Boolean).join(' ');

// ── Icon ────────────────────────────────────────────────────────────────────
export function Icon({ name, tone = 'gold', size = 24, color, label, className }: {
  name: IconName; tone?: 'gold' | 'white' | 'tint'; size?: number | string; color?: string; label?: string; className?: string;
}) {
  const index = iconNames.indexOf(name);
  const style: Style = { '--size': typeof size === 'number' ? `${size}px` : size, '--col': index % 12, '--row': Math.floor(index / 12), ...(color ? { '--tint': color } : {}) };
  return <i className={cx('wk-icon', tone === 'white' && 'wk-icon--white', tone === 'tint' && 'wk-icon--tint', className)} style={style}
    role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true} />;
}

/** Wappensymbol → Atlas-Icon (nur für klassische Wappen; „gi-…“ kommen aus dem SVG-Sprite). */
export const crestIcon = (crest: Crest): IconName => (crest.startsWith('gi-') ? 'shield' : crest) as IconName;

/** Symbol aus der Wappenbibliothek (game-icons.net, CC BY 3.0) – das Sprite wird erst bei Bedarf geladen. */
function CrestGlyph({ crest, size }: { crest: Crest; size: number }) {
  return <svg className="wk-crest-glyph" width={size} height={size} aria-hidden="true"><use href={`${crestSprite}#${crest.slice(3)}`} /></svg>;
}

/** Spielsymbol aus der Wappenbibliothek (game-icons.net, CC BY 3.0), eingefärbt über currentColor. */
export function GameIcon({ name, size = 40, color, className }: { name: string; size?: number; color?: string; className?: string }) {
  return <svg className={cx('wk-game-icon', className)} width={size} height={size} style={color ? { fill: color } : undefined} aria-hidden="true"><use href={`${crestSprite}#${name}`} /></svg>;
}

/** Team-Icons (Fotos) des aktuellen Raums: Teamkennung → Data-URL. Ohne Provider gibt es keine Fotos (Standardwappen). */
const TeamIcons = createContext<Partial<Record<string, string>>>({});
export const TeamIconProvider = TeamIcons.Provider;
export const useTeamIcon = (teamId?: string) => { const icons = useContext(TeamIcons); return teamId ? icons[teamId] : undefined; };

/**
 * Teamwappen: Schild (Raute, Wappenschild, Kreis, Sechseck) in Team- und Zweitfarbe mit goldenem Symbol –
 * oder, falls das Team ein Foto hat, das Foto in der Schildform mit animiertem Rahmen in der Teamfarbe.
 */
export function TeamCrest({ crest, color, secondary, shape = 'diamond', size = 40, className, teamId, photo }: {
  crest: Crest; color: string; secondary?: string; shape?: CrestShape; size?: number; className?: string;
  /** Team-Kennung: Foto aus dem Raum (Kontext) verwenden, falls vorhanden. */
  teamId?: string;
  /** Foto direkt (z. B. Vorschau im Editor); `null` erzwingt das Standardwappen. */
  photo?: string | null;
}) {
  const fromRoom = useTeamIcon(teamId);
  const src = photo === null ? undefined : photo ?? fromRoom;
  const style = { '--team': color, ...(secondary ? { '--team2': secondary } : {}), '--size': `${size}px` } as Style;
  if (src) return <span className={cx('wk-team-crest wk-team-crest--photo', `wk-team-crest--${shape}`, className)} style={style} aria-hidden="true">
    <i className="wk-team-crest__ring" /><img src={src} alt="" draggable={false} />
  </span>;
  return <span className={cx('wk-team-crest', `wk-team-crest--${shape}`, className)} style={style} aria-hidden="true">
    {crest.startsWith('gi-') ? <CrestGlyph crest={crest} size={Math.round(size * (shape === 'diamond' ? 0.5 : 0.56))} />
      : <Icon name={crestIcon(crest)} tone="gold" size={Math.round(size * (shape === 'diamond' ? 0.56 : 0.6))} />}
  </span>;
}

// ── Button ──────────────────────────────────────────────────────────────────
export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'iron' | 'ember' | 'ghost'; size?: 's' | 'm' | 'l'; block?: boolean; busy?: boolean; icon?: IconName; danger?: boolean; teamColor?: string;
}
export function Button({ variant = 'iron', size = 'm', block, busy, icon, danger, teamColor, className, children, disabled, style, type = 'button', ...rest }: ButtonProps) {
  return <button type={type} {...rest} disabled={disabled || busy} aria-busy={busy || undefined}
    className={cx('wk-btn wk-frame', variant !== 'iron' && `wk-btn--${variant}`, size === 'l' && 'wk-btn--large', size === 's' && 'wk-btn--mini', block && 'wk-btn--block', danger && 'wk-btn--danger', teamColor && 'wk-btn--team', className)}
    style={teamColor ? { ...style, '--team': teamColor } as Style : style}>
    {icon && <Icon name={icon} size="1.25em" />}{children}
  </button>;
}
export function IconButton({ icon, label, ...rest }: Omit<ButtonProps, 'children'> & { icon: IconName; label: string }) {
  return <button type="button" {...rest} className={cx('wk-btn wk-btn--icon wk-frame', rest.className)} aria-label={label} title={label}>
    <Icon name={icon} size="1.35em" />
  </button>;
}

// ── Panels ──────────────────────────────────────────────────────────────────
export function Panel({ variant = 'window', title, icon, actions, children, className, style, id, as: Tag = 'section', labelledBy }: {
  variant?: 'window' | 'header' | 'ember' | 'frame' | 'gold' | 'plain' | 'inset' | 'dialog' | 'toast' | 'tooltip';
  title?: ReactNode; icon?: IconName; actions?: ReactNode; children?: ReactNode; className?: string; style?: CSSProperties; id?: string;
  as?: 'section' | 'div' | 'article' | 'aside' | 'form'; labelledBy?: string;
}) {
  const headingId = useMemo(() => title ? `p-${Math.random().toString(36).slice(2, 8)}` : undefined, [title]);
  return <Tag id={id} className={cx('wk-panel wk-frame', variant !== 'window' && `wk-panel--${variant}`, className)} style={style}
    aria-labelledby={labelledBy ?? headingId}>
    {title && <header className="wk-panel__title">
      {icon && <Icon name={icon} size={22} />}
      <h2 id={headingId} className="wk-panel__heading">{title}</h2>
      {actions && <div className="wk-panel__actions">{actions}</div>}
    </header>}
    {children}
  </Tag>;
}
export const Ribbon = ({ children, className }: { children: ReactNode; className?: string }) => <div className={cx('wk-ribbon wk-frame', className)}>{children}</div>;
export const Titlebar = ({ children, className }: { children: ReactNode; className?: string }) => <div className={cx('wk-titlebar wk-frame', className)}>{children}</div>;
export const Divider = ({ kind = 'ornate' }: { kind?: 'ornate' | 'double' | 'ember' }) => <div className={cx('wk-divider', kind !== 'ornate' && `wk-divider--${kind}`)} role="separator" />;
export const Spinner = ({ label = 'Lädt …' }: { label?: string }) => <div className="wk-spinner" role="status" aria-label={label} />;

export function Bar({ value, kind = 'ember', label }: { value: number; kind?: 'ember' | 'mana' | 'xp'; label?: string }) {
  const clamped = Math.max(0, Math.min(1, value));
  return <div className={cx('wk-bar', kind !== 'ember' && `wk-bar--${kind}`)} style={{ '--value': clamped } as Style}
    role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(clamped * 100)} aria-label={label}>
    <i className="wk-bar__back" /><i className="wk-bar__fill" /><i className="wk-bar__frame" />
  </div>;
}
/** Zahl, die bei Änderungen sichtbar hoch- bzw. runterzählt (ohne Bewegung bei reduzierter Bewegung). */
export function CountUp({ value, ms = 900, className, ...rest }: { value: number; ms?: number; className?: string } & HTMLAttributes<HTMLElement>) {
  const [shown, setShown] = useState(value);
  const [trend, setTrend] = useState<'up' | 'down' | null>(null);
  const from = useRef(value);
  useEffect(() => {
    const start = from.current;
    from.current = value;
    if (start === value) return;
    const reduced = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) { setShown(value); return; }
    setTrend(value > start ? 'up' : 'down');
    let frame = 0;
    const begin = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - begin) / ms);
      setShown(Math.round(start + (value - start) * (1 - (1 - t) ** 3)));
      if (t < 1) frame = requestAnimationFrame(step); else setTimeout(() => setTrend(null), 600);
    };
    frame = requestAnimationFrame(step);
    return () => { cancelAnimationFrame(frame); setShown(value); };
  }, [value, ms]);
  return <b {...rest} className={cx('wk-num wk-countup', trend && `is-${trend}`, className)}>{shown}</b>;
}

export function Pips({ total, filled, color, label }: { total: number; filled: number; color?: string; label?: string }) {
  return <span className="wk-pips" role="img" aria-label={label ?? `${filled} von ${total}`}>
    {Array.from({ length: total }, (_, index) => <i key={index} className={cx('wk-pip', index < filled && (color ? 'wk-pip--team' : 'wk-pip--on'))}
      style={index < filled && color ? { '--team': color } as Style : undefined} />)}
  </span>;
}

// ── Formulare ───────────────────────────────────────────────────────────────
export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: ReactNode }) {
  return <label className="wk-field"><span>{label}</span>{children}{hint && <small className="wk-muted">{hint}</small>}</label>;
}
export const TextInput = (props: InputHTMLAttributes<HTMLInputElement>) =>
  <span className={cx('wk-input-wrap', props.disabled && 'wk-input-wrap--disabled')}><input {...props} /></span>;
export const Select = ({ children, ...props }: SelectHTMLAttributes<HTMLSelectElement>) =>
  <span className="wk-input-wrap wk-input-wrap--select"><select {...props}>{children}</select></span>;
export const TextArea = (props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) =>
  <span className="wk-input-wrap"><textarea {...props} /></span>;
export function Check({ label, toggle, ...props }: InputHTMLAttributes<HTMLInputElement> & { label: ReactNode; toggle?: boolean }) {
  return <label className={cx('wk-check', toggle && 'wk-toggle')}><input type="checkbox" {...props} /><span>{label}</span></label>;
}

// ── Dialoge (ersetzt window.confirm) ────────────────────────────────────────
export function Dialog({ title, children, actions, onClose }: { title: string; children: ReactNode; actions: ReactNode; onClose: () => void }) {
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    panel.current?.querySelector<HTMLElement>('[data-autofocus], button')?.focus();
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    addEventListener('keydown', onKey);
    return () => { removeEventListener('keydown', onKey); previous?.focus?.(); };
  }, [onClose]);
  return <div className="wk-dialog-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
    <div ref={panel} role="alertdialog" aria-modal="true" aria-label={title} className="wk-dialog wk-panel wk-panel--dialog wk-frame">
      <h2>{title}</h2>{children}<div className="wk-dialog__actions">{actions}</div>
    </div>
  </div>;
}

interface ConfirmRequest { title: string; body: ReactNode; confirm: string; danger?: boolean; resolve: (value: boolean) => void }
interface UiContext { confirm: (request: Omit<ConfirmRequest, 'resolve'>) => Promise<boolean>; toast: (message: string, kind?: 'info' | 'ok' | 'error') => void }
const Ui = createContext<UiContext | null>(null);

/** Stellt Sicherheitsabfragen und Toasts für eine Oberfläche bereit. */
export function UiProvider({ children }: { children: ReactNode }) {
  const [request, setRequest] = useState<ConfirmRequest | null>(null);
  const [toasts, setToasts] = useState<{ id: number; message: string; kind: 'info' | 'ok' | 'error' }[]>([]);
  const confirm = useCallback((value: Omit<ConfirmRequest, 'resolve'>) => new Promise<boolean>(resolve => setRequest({ ...value, resolve })), []);
  const toast = useCallback((message: string, kind: 'info' | 'ok' | 'error' = 'info') => {
    const id = Date.now() + Math.random();
    setToasts(list => [...list.slice(-3), { id, message, kind }]);
    setTimeout(() => setToasts(list => list.filter(item => item.id !== id)), kind === 'error' ? 7000 : 4200);
  }, []);
  const close = (value: boolean) => { request?.resolve(value); setRequest(null); };
  return <Ui.Provider value={useMemo(() => ({ confirm, toast }), [confirm, toast])}>
    {children}
    {request && <Dialog title={request.title} onClose={() => close(false)} actions={<>
      <Button variant="ghost" onClick={() => close(false)}>Abbrechen</Button>
      <Button variant="ember" danger={request.danger} onClick={() => close(true)} data-autofocus>{request.confirm}</Button>
    </>}>{typeof request.body === 'string' ? <p>{request.body}</p> : request.body}</Dialog>}
    <div className="wk-toasts" role="status" aria-live="polite">
      {toasts.map(item => <div key={item.id} className={cx('wk-toast wk-panel wk-panel--toast wk-frame', `wk-toast--${item.kind}`)}>{item.message}</div>)}
    </div>
  </Ui.Provider>;
}
export function useUi(): UiContext {
  const context = useContext(Ui);
  if (!context) throw new Error('UiProvider fehlt');
  return context;
}

/** Lädt Zustands-Sprites (Hover/Pressed) vor, damit beim ersten Hover nichts flackert. */
export function preloadSprites(names: string[]) {
  for (const name of names) { const image = new Image(); image.decoding = 'async'; image.src = new URL(`./sprites/${name}.webp`, import.meta.url).href; }
}

export type { IconName };
export { cx };
export type { Style };
