// Versionen & Patch Notes: zentrale Quelle ist /changelog.json (neueste Version zuerst, Semantic Versioning).
import changelogRaw from '../../changelog.json';

export type SectionKey = 'features' | 'gameplay' | 'songs' | 'graphics' | 'performance' | 'fixes' | 'editor';

export const SECTION_INFO: Record<SectionKey, { title: string; icon: string }> = {
  features: { title: 'Neue Funktionen', icon: 'spark' },
  gameplay: { title: 'Gameplay', icon: 'target' },
  songs: { title: 'Songs', icon: 'music' },
  graphics: { title: 'Grafik & Effekte', icon: 'prism' },
  performance: { title: 'Performance & Technik', icon: 'zap' },
  editor: { title: 'Song-Editor', icon: 'edit' },
  fixes: { title: 'Behobene Fehler', icon: 'check' },
};
export const SECTION_ORDER: SectionKey[] = ['features', 'gameplay', 'songs', 'graphics', 'performance', 'editor', 'fixes'];

export interface Highlight {
  icon: string;
  title: string;
  text: string;
}

export interface VersionEntry {
  version: string;
  name: string;
  date: string;
  summary: string;
  preview?: string;
  highlights: Highlight[];
  sections: Partial<Record<SectionKey, string[]>>;
}

export const CHANGELOG: VersionEntry[] = (changelogRaw as { versions: VersionEntry[] }).versions;
export const APP_VERSION: string = CHANGELOG[0].version;

const SEMVER = /^(\d+)\.(\d+)\.(\d+)$/;

export function parseSemver(v: string): [number, number, number] | null {
  const m = SEMVER.exec(v);
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

/** <0 wenn a älter als b, 0 gleich, >0 neuer. Ungültige Versionen gelten als 0.0.0. */
export function compareSemver(a: string, b: string): number {
  const x = parseSemver(a) ?? [0, 0, 0];
  const y = parseSemver(b) ?? [0, 0, 0];
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i];
  return 0;
}

/** Alle Einträge, die neuer als die zuletzt gesehene Version sind (neueste zuerst). */
export function unseenEntries(lastSeen: string | null, log: VersionEntry[] = CHANGELOG): VersionEntry[] {
  if (!lastSeen) return log.slice(0, 1);
  return log.filter(e => compareSemver(e.version, lastSeen) > 0);
}

export function formatDate(iso: string): string {
  const d = new Date(`${iso}T12:00:00`);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' });
}

/** Prüft die Changelog-Struktur (für Tests und Build). Gibt Fehlertexte zurück. */
export function validateChangelog(log: VersionEntry[]): string[] {
  const errs: string[] = [];
  if (!log.length) errs.push('Changelog ist leer');
  log.forEach((e, i) => {
    if (!parseSemver(e.version)) errs.push(`${e.version}: keine gültige SemVer-Version`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(e.date)) errs.push(`${e.version}: Datum muss JJJJ-MM-TT sein`);
    if (!e.name?.trim() || !e.summary?.trim()) errs.push(`${e.version}: Name/Zusammenfassung fehlt`);
    const items = Object.entries(e.sections ?? {});
    if (!items.length || items.every(([, v]) => !v?.length)) errs.push(`${e.version}: keine Änderungen eingetragen`);
    for (const [k, v] of items) {
      if (!SECTION_ORDER.includes(k as SectionKey)) errs.push(`${e.version}: unbekannte Rubrik ${k}`);
      if (!Array.isArray(v) || v.some(x => typeof x !== 'string' || !x.trim())) errs.push(`${e.version}: Rubrik ${k} ungültig`);
    }
    if (i > 0) {
      if (compareSemver(log[i - 1].version, e.version) <= 0) errs.push(`${log[i - 1].version} muss neuer sein als ${e.version}`);
      if (log[i - 1].date < e.date) errs.push(`${log[i - 1].version}: Datum älter als Vorgänger`);
    }
  });
  return errs;
}
