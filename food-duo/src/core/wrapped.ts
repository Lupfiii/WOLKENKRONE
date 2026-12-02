// Monats-/Jahresrückblick („Food Wrapped“) als Folge von Story-Karten.
import type { AchievementStatus } from './achievements';
import type { Criterion } from './model';
import { formatScore, scoreTier } from './scoring';
import { formatEuro, formatMinutes, monthLabel, overview, type Scored } from './stats';

export interface WrappedCard {
  id: string;
  theme: 'terracotta' | 'olive' | 'orange' | 'espresso' | 'cream';
  kicker: string;
  title: string;
  big?: string;
  sub?: string;
  photoId?: string | null;
  lines?: string[];
}

export function periodLabel(key: string): string {
  return key.length === 4 ? `Jahr ${key}` : monthLabel(key);
}

/** Alle Zeiträume (Monate und Jahre) mit mindestens einem Gericht, neueste zuerst. */
export function wrappedPeriods(list: Scored[]): string[] {
  const months = new Set<string>();
  const years = new Set<string>();
  for (const s of list) {
    if (s.entry.demo) continue;
    months.add(s.entry.date.slice(0, 7));
    years.add(s.entry.date.slice(0, 4));
  }
  return [...years, ...months].sort((a, b) => b.slice(0, 4).localeCompare(a.slice(0, 4)) || a.length - b.length || b.localeCompare(a));
}

export function buildWrapped(
  key: string,
  all: Scored[],
  achievements: AchievementStatus[],
  names: { me: string; partner: string | null; duo: string },
  ids: { me: string; partner: string | null },
  criteria: Criterion[],
): WrappedCard[] {
  const list = all.filter(s => !s.entry.demo && s.entry.date.startsWith(key));
  const label = periodLabel(key);
  const o = overview(list, ids.me, ids.partner, criteria);
  const cards: WrappedCard[] = [
    { id: 'intro', theme: 'espresso', kicker: 'FOOD DUO WRAPPED', title: label, sub: `${names.duo} – euer Rückblick in Geschmack, Zahlen und Erinnerungen.` },
    {
      id: 'count', theme: 'terracotta', kicker: 'Gemeinsam getestet', title: list.length === 1 ? 'Gericht' : 'Gerichte', big: String(list.length),
      sub: o.avgPrep != null ? `Durchschnittlich ${formatMinutes(o.avgPrep)} in der Küche.` : 'Jedes davon eine neue Erinnerung.',
    },
  ];
  if (o.best && o.best.score != null) {
    const tier = scoreTier(o.best.score);
    cards.push({
      id: 'top', theme: 'cream', kicker: 'Euer Highlight', title: o.best.entry.title, big: formatScore(o.best.score), sub: `${tier.emoji} ${tier.label}`,
      photoId: o.best.entry.coverId ?? o.best.entry.photoIds[0] ?? null,
    });
  }
  if (o.totalSpend > 0) {
    cards.push({
      id: 'spend', theme: 'olive', kicker: 'Investiert in Genuss', title: 'Gesamtausgaben', big: formatEuro(o.totalSpend),
      sub: o.avgCostPerServing != null ? `Im Schnitt ${formatEuro(o.avgCostPerServing)} pro Portion.` : undefined,
    });
  }
  const topCat = o.categories[0];
  if (topCat) {
    cards.push({
      id: 'category', theme: 'orange', kicker: 'Lieblingskategorie', title: topCat.name, big: `${topCat.count}×`,
      lines: o.cuisines.slice(0, 3).map(c => `${c.name} · ${c.count}×`),
      sub: o.cuisines.length ? 'Eure Top-Küchen:' : undefined,
    });
  }
  if (o.agreement != null && ids.partner) {
    cards.push({
      id: 'agreement', theme: 'terracotta', kicker: 'Geschmacks-Match', title: 'Übereinstimmung', big: `${o.agreement} %`,
      sub: o.agreement >= 90 ? 'Ihr schmeckt praktisch im Gleichklang.' : o.agreement >= 75 ? 'Meistens einer Meinung – mit Würze.' : 'Gegensätze ziehen sich an.',
      lines: [ids.me, ids.partner].map(u => {
        const p = o.perPerson[u];
        const n = u === ids.me ? names.me : names.partner ?? '';
        return `${n}: Ø ${formatScore(p?.avg ?? null)}`;
      }),
    });
  }
  if (ids.partner) {
    const disagreements = list
      .filter(s => s.result.state === 'revealed')
      .map(s => ({ s, d: Math.abs((s.result.personal[ids.me] ?? 0) - (s.result.personal[ids.partner!] ?? 0)) }))
      .sort((a, b) => b.d - a.d);
    const top = disagreements[0];
    if (top && top.d >= 1) {
      cards.push({
        id: 'disagree', theme: 'espresso', kicker: 'Größte Diskussion', title: top.s.entry.title, big: `Δ ${formatScore(top.d)}`,
        sub: `${names.me} ${formatScore(top.s.result.personal[ids.me] ?? null)} vs. ${names.partner} ${formatScore(top.s.result.personal[ids.partner] ?? null)}`,
        photoId: top.s.entry.coverId ?? top.s.entry.photoIds[0] ?? null,
      });
    }
  }
  const newAch = achievements.filter(a => a.unlockedAt?.startsWith(key));
  if (newAch.length) {
    cards.push({ id: 'achievements', theme: 'olive', kicker: 'Neu freigeschaltet', title: 'Erfolge', big: String(newAch.length), lines: newAch.slice(0, 4).map(a => `🏅 ${a.def.title}`) });
  }
  cards.push({ id: 'outro', theme: 'cream', kicker: 'Auf die nächste Runde', title: 'Bleibt hungrig.', sub: `Danke für jeden Bissen, ${names.me}${names.partner ? ` & ${names.partner}` : ''}.` });
  return cards;
}
