// Abgeleitete, memoisierte Daten für die Oberfläche.
import { useMemo } from 'react';
import { achievementStatus } from '../core/achievements';
import { DEFAULT_CRITERIA, type Criterion } from '../core/model';
import { scoreEntries, type Scored } from '../core/stats';
import { useAppState } from '../data/store';

export function useCriteria(): Criterion[] {
  const s = useAppState();
  return s.duo?.criteria ?? DEFAULT_CRITERIA;
}

export function useScored(): { all: Scored[]; active: Scored[]; me: string; partner: string | null } {
  const s = useAppState();
  const me = s.user?.uid ?? '';
  const members = s.duo?.members;
  const criteria = s.duo?.criteria;
  const partner = members?.find(m => m !== me) ?? null;
  const all = useMemo(
    () => scoreEntries(s.entries, s.ratings, me, members ?? [me], criteria ?? DEFAULT_CRITERIA).sort((a, b) => b.entry.date.localeCompare(a.entry.date) || b.entry.createdAt - a.entry.createdAt),
    [s.entries, s.ratings, me, members, criteria],
  );
  const active = useMemo(() => all.filter(x => !x.entry.archived), [all]);
  return { all, active, me, partner };
}

export function useAchievements() {
  const s = useAppState();
  const { all, me, partner } = useScored();
  return useMemo(() => achievementStatus({ list: all, bucket: s.bucket, me, partner }), [all, s.bucket, me, partner]);
}

export function useCategories(): string[] {
  const s = useAppState();
  return s.duo?.prefs.categories?.length ? s.duo.prefs.categories : ['Hauptgericht', 'Frühstück', 'Snack', 'Dessert'];
}

export function greeting(d = new Date()): string {
  const h = d.getHours();
  if (h < 5) return 'Späte Gelüste';
  if (h < 11) return 'Guten Morgen';
  if (h < 14) return 'Mahlzeit';
  if (h < 18) return 'Schönen Nachmittag';
  return 'Guten Abend';
}
