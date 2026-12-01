// Globaler App-Zustand (kleiner Observable-Store) und Dienste.
import { useEffect, useState } from 'preact/hooks';
import { audio } from '../audio/engine';
import { PreviewPlayer } from '../audio/preview';
import { Sfx, type SfxName } from '../audio/sfx';
import type { Background } from '../game/background';
import { loadBuiltinCatalog, loadCustomCatalog, loadPreview, type CatalogEntry } from '../data/catalog';
import { loadSave, scheduleSave, writeSave, type SaveData } from '../data/save';
import { evaluateAchievements, levelFromXp, ACHIEVEMENTS } from '../core/progression';
import type { DifficultyId, SongFile } from '../core/types';
import { unseenEntries, type VersionEntry } from '../core/version';
import { lastSeenVersion, markVersionSeen } from '../pwa/updates';
import type { SessionResults } from '../core/session';
import type { ApplyOutcome, PlayMode } from '../core/progression';

export type ScreenName =
  | 'title' | 'home' | 'library' | 'song' | 'play' | 'results' | 'profile' | 'achievements'
  | 'settings' | 'calibration' | 'training' | 'tutorial' | 'editor' | 'flow' | 'credits' | 'updates';

export interface PlayParams {
  entry: CatalogEntry;
  difficulty: DifficultyId;
  mode: PlayMode;
  rate?: number;
  noFail?: boolean;
  autoplay?: boolean;
  startAt?: number;
  endAt?: number;
  /** Direkt übergebener Song (Editor-Test). */
  song?: SongFile;
  buffer?: AudioBuffer;
  returnTo?: ScreenName;
}

export interface ResultParams {
  results: SessionResults;
  play: PlayParams;
  outcome: ApplyOutcome | null;
  playSeconds: number;
}

export interface Route {
  name: ScreenName;
  params?: unknown;
  key: number;
}

export interface Toast {
  id: number;
  title: string;
  text?: string;
  icon?: string;
  out?: boolean;
}

export interface ModalSpec {
  title: string;
  text: string;
  confirm: string;
  cancel?: string;
  danger?: boolean;
  onConfirm: () => void;
}

export interface AppState {
  save: SaveData;
  builtin: CatalogEntry[];
  custom: CatalogEntry[];
  catalogError: string | null;
  stack: Route[];
  dir: 'fwd' | 'back';
  toasts: Toast[];
  modal: ModalSpec | null;
  audioReady: boolean;
  palette: [string, string, string];
  /** Anzuzeigende Patch Notes („Was ist neu?“), null = geschlossen. */
  whatsNew: VersionEntry[] | null;
}

type Listener = () => void;
let keySeq = 1;

class Store {
  state: AppState;
  private listeners = new Set<Listener>();
  constructor() {
    this.state = {
      save: loadSave(),
      builtin: [],
      custom: [],
      catalogError: null,
      stack: [{ name: 'title', key: keySeq++ }],
      dir: 'fwd',
      toasts: [],
      modal: null,
      audioReady: false,
      palette: ['#5ff3ff', '#8b5cff', '#ff4fd8'],
      whatsNew: null,
    };
  }
  subscribe(l: Listener): () => void {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  }
  set(patch: Partial<AppState>): void {
    this.state = { ...this.state, ...patch };
    for (const l of this.listeners) l();
  }
  /** Spielstand ändern + (entprellt) speichern. */
  updateSave(fn: (s: SaveData) => void, immediate = false): void {
    const s = this.state.save;
    fn(s);
    this.set({ save: { ...s } });
    if (immediate) writeSave(s);
    else scheduleSave(s);
  }
}

export const store = new Store();

export function useStore(): AppState {
  const [, force] = useState(0);
  useEffect(() => store.subscribe(() => force(x => x + 1)), []);
  return store.state;
}

// ------------------------------------------------------------------ Dienste
export const sfx = new Sfx(audio);
export const preview = new PreviewPlayer(audio);
export let background: Background | null = null;
/** Steuert, ob die Menü-Schleife den Hintergrund rendert (im Spiel übernimmt der GameController). */
export const bgState = { menu: true };
export function setBackground(b: Background): void {
  background = b;
}

export function ui(name: SfxName): void {
  sfx.play(name, { volume: 0.8 });
}

// ------------------------------------------------------------------ Navigation
export const nav = {
  push(name: ScreenName, params?: unknown): void {
    store.set({ stack: [...store.state.stack, { name, params, key: keySeq++ }], dir: 'fwd' });
  },
  replace(name: ScreenName, params?: unknown): void {
    const st = store.state.stack.slice(0, -1);
    store.set({ stack: [...st, { name, params, key: keySeq++ }], dir: 'fwd' });
  },
  back(): void {
    const st = store.state.stack;
    if (st.length <= 1) return;
    ui('uiBack');
    store.set({ stack: st.slice(0, -1), dir: 'back' });
  },
  home(): void {
    const st = store.state.stack;
    const i = st.findIndex(r => r.name === 'home');
    store.set({ stack: i >= 0 ? st.slice(0, i + 1) : [{ name: 'home', key: keySeq++ }], dir: 'back' });
  },
  reset(name: ScreenName, params?: unknown): void {
    store.set({ stack: [{ name, params, key: keySeq++ }], dir: 'fwd' });
  },
};

// ------------------------------------------------------------------ Toasts / Modal
let toastSeq = 1;
const toastQueue: Toast[] = [];
let toastBusy = false;

function showNextToast(): void {
  const t = toastQueue.shift();
  if (!t) {
    toastBusy = false;
    return;
  }
  toastBusy = true;
  store.set({ toasts: [t] });
  window.setTimeout(() => {
    store.set({ toasts: store.state.toasts.map(x => (x.id === t.id ? { ...x, out: true } : x)) });
    window.setTimeout(() => {
      store.set({ toasts: store.state.toasts.filter(x => x.id !== t.id) });
      showNextToast();
    }, 360);
  }, (t as Toast & { ms?: number }).ms ?? 2600);
}

/** Toasts erscheinen nacheinander (nie gestapelt über wichtigen Inhalten). */
export function toast(title: string, text?: string, icon = 'spark', ms = 2600): void {
  const t: Toast & { ms?: number } = { id: toastSeq++, title, text, icon, ms };
  if (toastQueue.length > 6) toastQueue.shift();
  toastQueue.push(t);
  if (!toastBusy) showNextToast();
}

export function confirmModal(m: ModalSpec): void {
  store.set({ modal: m });
}

// ------------------------------------------------------------------ Katalog
export async function refreshCatalog(): Promise<void> {
  try {
    const [b, c] = await Promise.all([loadBuiltinCatalog(), loadCustomCatalog()]);
    store.set({ builtin: b, custom: c, catalogError: null });
  } catch (e) {
    store.set({ catalogError: (e as Error).message });
  }
}

export function allSongs(): CatalogEntry[] {
  return [...store.state.builtin, ...store.state.custom];
}

export function playerLevel(): number {
  return levelFromXp(store.state.save.profile.xp).level;
}

export function setPalette(p: [string, string, string]): void {
  background?.setPalette(p);
  const root = document.documentElement.style;
  root.setProperty('--p1', p[0]);
  root.setProperty('--p2', p[1]);
  root.setProperty('--p3', p[2]);
}

/** Menü-Vorschau eines Songs (falls Audio entsperrt). */
export async function playPreview(entry: CatalogEntry): Promise<void> {
  if (!audio.isUnlocked) return;
  const key = entry.path;
  if (preview.playingKey === key) return;
  try {
    const p = await loadPreview(entry);
    if (!p) return;
    preview.play(key, p.buffer, p.start, 0.8);
  } catch {
    /* Vorschau optional */
  }
}

/** Erfolge prüfen, die nicht an ein Ergebnis gebunden sind (z. B. Favoriten, Kalibrierung). */
export function checkGlobalAchievements(): void {
  const st = store.state;
  const genres: Record<string, string> = {};
  for (const s of st.builtin) genres[s.id] = s.genre;
  let got: string[] = [];
  store.updateSave(s => {
    got = evaluateAchievements(s.profile, null, null, { totalSongs: st.builtin.length, genresBySong: genres, now: Date.now() });
  });
  for (const id of got) announceAchievement(id);
}

export function announceAchievement(id: string): void {
  const a = ACHIEVEMENTS.find(x => x.id === id);
  if (!a) return;
  sfx.play('unlock', { volume: 0.7 });
  toast(`Erfolg: ${a.title}`, a.desc, a.icon, 3800);
}

/**
 * Nach dem Start: Patch Notes der seit dem letzten Besuch neuen Versionen zeigen (einmal je Version).
 * Ganz neue Spieler:innen sehen kein Update-Fenster – ihre Version gilt direkt als gesehen.
 */
export function maybeShowWhatsNew(): void {
  const seen = lastSeenVersion();
  const p = store.state.save.profile;
  const newcomer = !seen && p.stats.plays === 0 && !p.tutorialDone && p.xp === 0;
  if (newcomer) {
    markVersionSeen();
    return;
  }
  // Spieler:innen aus der Zeit vor dem Update-System: alles nach 1.0.0 zeigen
  const list = unseenEntries(seen ?? '1.0.0');
  if (list.length) store.set({ whatsNew: list });
}
