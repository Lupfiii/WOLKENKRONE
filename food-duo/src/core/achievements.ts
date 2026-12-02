// Erfolge (dauerhaft) und freiwillige Wochen-/Monats-Challenges – vollständig aus den Daten abgeleitet,
// damit kein Client Erfolge „setzen“ kann. Demo-Einträge zählen nicht.
import type { BucketItem } from './model';
import { roundScore } from './scoring';
import type { Scored } from './stats';

export interface AchievementDef {
  id: string;
  title: string;
  description: string;
  icon: string; // Schlüssel für die eigene Badge-Grafik (ui/Badge.tsx)
  target: number;
  measure: (ctx: AchievementContext) => { progress: number; unlockedAt: string | null };
}

export interface AchievementContext {
  list: Scored[]; // ohne Demo-Einträge, chronologisch aufsteigend
  bucket: BucketItem[];
  me: string;
  partner: string | null;
}

/** Hilfsfunktion: Fortschritt über eine geordnete Liste; Freischaltdatum = Datum des n-ten Treffers. */
function countWhere(list: Scored[], target: number, pred: (s: Scored) => boolean) {
  const hits = list.filter(pred);
  return { progress: Math.min(target, hits.length), unlockedAt: hits.length >= target ? hits[target - 1]!.entry.date : null };
}

function distinctWhere(list: Scored[], target: number, keyOf: (s: Scored) => string | null) {
  const seen = new Set<string>();
  let unlockedAt: string | null = null;
  for (const s of list) {
    const k = keyOf(s);
    if (!k || seen.has(k)) continue;
    seen.add(k);
    if (seen.size === target) unlockedAt = s.entry.date;
  }
  return { progress: Math.min(target, seen.size), unlockedAt };
}

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'first-bite', title: 'First Bite', description: 'Euer erstes Gericht getestet', icon: 'bite', target: 1, measure: c => countWhere(c.list, 1, () => true) },
  { id: 'explorer', title: 'Food Explorer', description: '10 Food-Trends getestet', icon: 'compass', target: 10, measure: c => countWhere(c.list, 10, () => true) },
  { id: 'connoisseur', title: 'Connaisseurs', description: '25 Gerichte getestet', icon: 'crown', target: 25, measure: c => countWhere(c.list, 25, () => true) },
  {
    id: 'perfect-match', title: 'Perfect Match', description: 'Identische Gesamtbewertung beider Partner', icon: 'hearts', target: 1,
    measure: c => countWhere(c.list, 1, s => {
      if (s.result.state !== 'revealed' || !c.partner) return false;
      const a = s.result.personal[c.me];
      const b = s.result.personal[c.partner];
      return a != null && b != null && roundScore(a) === roundScore(b);
    }),
  },
  {
    id: 'budget-masters', title: 'Budget Masters', description: 'Max. 3 € pro Portion und mindestens 8,0 Punkte', icon: 'coin', target: 1,
    measure: c => countWhere(c.list, 1, s => s.costPerServing != null && s.costPerServing <= 3 && s.score != null && roundScore(s.score) >= 8),
  },
  { id: 'legendary', title: 'Legendary Taste', description: 'Ein Gericht mit glatten 10 Punkten', icon: 'star', target: 1, measure: c => countWhere(c.list, 1, s => s.score != null && roundScore(s.score) >= 10) },
  {
    id: 'world', title: 'Around the World', description: 'Gerichte aus 5 verschiedenen Länderküchen', icon: 'globe', target: 5,
    measure: c => distinctWhere(c.list, 5, s => (s.entry.cuisine && s.entry.cuisine !== 'International' ? s.entry.cuisine : null)),
  },
  { id: 'sweet-tooth', title: 'Sweet Tooth', description: '5 Desserts getestet', icon: 'cake', target: 5, measure: c => countWhere(c.list, 5, s => s.entry.category === 'Dessert') },
  { id: 'roulette', title: 'Food Roulette', description: 'Ein zufällig ausgewähltes Gericht ausprobiert', icon: 'dice', target: 1, measure: c => countWhere(c.list, 1, s => s.entry.viaRoulette) },
  {
    id: 'speedy', title: 'Speedrun', description: 'In max. 15 Minuten fertig und mindestens 7,0 Punkte', icon: 'bolt', target: 1,
    measure: c => countWhere(c.list, 1, s => s.entry.prepMinutes != null && s.entry.prepMinutes <= 15 && s.score != null && roundScore(s.score) >= 7),
  },
  { id: 'dreams', title: 'Dream Chasers', description: '5 Bucketlist-Träume umgesetzt', icon: 'bucket', target: 5, measure: c => countWhere(c.list, 5, s => !!s.entry.bucketId) },
  { id: 'trend-hunters', title: 'Trend Hunters', description: 'Trends aus 3 verschiedenen Quellen', icon: 'phone', target: 3, measure: c => distinctWhere(c.list, 3, s => s.entry.origin || null) },
];

export interface AchievementStatus {
  def: AchievementDef;
  progress: number;
  unlocked: boolean;
  unlockedAt: string | null;
}

export function achievementStatus(ctx: AchievementContext): AchievementStatus[] {
  const sorted = { ...ctx, list: ctx.list.filter(s => !s.entry.demo).sort((a, b) => a.entry.date.localeCompare(b.entry.date) || a.entry.createdAt - b.entry.createdAt) };
  return ACHIEVEMENTS.map(def => {
    const m = def.measure(sorted);
    return { def, progress: m.progress, unlocked: m.unlockedAt != null, unlockedAt: m.unlockedAt };
  });
}

// ───────────── Challenges (freiwillig, ohne Strafen oder Streaks) ─────────────

export interface ChallengeDef {
  id: string;
  title: string;
  description: string;
  emoji: string;
  target: number;
  progress: (inPeriod: Scored[], before: Scored[]) => number;
}

const WEEKLY: ChallengeDef[] = [
  { id: 'w-cuisine', title: 'Neue Länderküche', description: 'Probiert eine Küche, die ihr noch nie hattet.', emoji: '🌍', target: 1,
    progress: (p, before) => { const known = new Set(before.map(s => s.entry.cuisine)); return p.filter(s => s.entry.cuisine && !known.has(s.entry.cuisine)).length; } },
  { id: 'w-budget', title: 'Budget-Woche', description: 'Ein Gericht für max. 3 € pro Portion.', emoji: '🪙', target: 1, progress: p => p.filter(s => s.costPerServing != null && s.costPerServing <= 3).length },
  { id: 'w-quick', title: 'Schnell & gut', description: 'Ein Gericht in max. 20 Minuten.', emoji: '⚡', target: 1, progress: p => p.filter(s => s.entry.prepMinutes != null && s.entry.prepMinutes <= 20).length },
  { id: 'w-sweet', title: 'Süße Woche', description: 'Testet ein Dessert.', emoji: '🍰', target: 1, progress: p => p.filter(s => s.entry.category === 'Dessert').length },
  { id: 'w-bucket', title: 'Wunsch erfüllt', description: 'Setzt einen Bucketlist-Eintrag um.', emoji: '🪣', target: 1, progress: p => p.filter(s => !!s.entry.bucketId).length },
  { id: 'w-duo', title: 'Doppelt bewertet', description: 'Bewertet zwei Gerichte gemeinsam.', emoji: '🤝', target: 2, progress: p => p.filter(s => s.result.state === 'revealed').length },
  { id: 'w-photo', title: 'Food-Fotografen', description: 'Haltet ein Gericht mit mindestens 3 Fotos fest.', emoji: '📸', target: 1, progress: p => p.filter(s => s.entry.photoIds.length >= 3).length },
];

const MONTHLY: ChallengeDef[] = [
  { id: 'm-four', title: 'Vier gewinnt', description: 'Testet in diesem Monat vier Gerichte.', emoji: '🍽️', target: 4, progress: p => p.length },
  { id: 'm-world', title: 'Weltreise', description: 'Drei verschiedene Länderküchen in einem Monat.', emoji: '✈️', target: 3, progress: p => new Set(p.map(s => s.entry.cuisine).filter(Boolean)).size },
  { id: 'm-highlight', title: 'Highlight-Jagd', description: 'Findet ein Gericht mit mindestens 8,0 Punkten.', emoji: '✨', target: 1, progress: p => p.filter(s => s.score != null && roundScore(s.score) >= 8).length },
  { id: 'm-sources', title: 'Trend-Mix', description: 'Trends aus zwei verschiedenen Quellen.', emoji: '📱', target: 2, progress: p => new Set(p.map(s => s.entry.origin).filter(Boolean)).size },
  { id: 'm-cook', title: 'Neues Lieblingsgericht', description: 'Ein Gericht, das ihr beide mit mind. 8 beim Wiederholungsfaktor bewertet.', emoji: '🔁', target: 1,
    progress: p => p.filter(s => s.result.state === 'revealed' && (s.result.mine?.scores['repeat'] ?? 0) >= 8 && (s.result.partner?.scores['repeat'] ?? 0) >= 8).length },
];

function hash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** ISO-Kalenderwoche als Schlüssel „JJJJ-Www“ sowie Montag/Sonntag (lokal) der Woche. */
export function isoWeek(d: Date): { key: string; start: string; end: string } {
  const date = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const day = (date.getDay() + 6) % 7; // Mo = 0
  const monday = new Date(date);
  monday.setDate(date.getDate() - day);
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  const thursday = new Date(monday);
  thursday.setDate(monday.getDate() + 3);
  // Die Woche gehört zu dem Jahr ihres Donnerstags; der n-te Donnerstag des Jahres liegt in KW n.
  const dayOfYear = Math.round((thursday.getTime() - new Date(thursday.getFullYear(), 0, 1).getTime()) / 86400000);
  const week = Math.floor(dayOfYear / 7) + 1;
  const iso = (x: Date) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
  return { key: `${thursday.getFullYear()}-W${String(week).padStart(2, '0')}`, start: iso(monday), end: iso(sunday) };
}

export interface ChallengeStatus {
  def: ChallengeDef;
  period: 'week' | 'month';
  periodKey: string;
  progress: number;
  done: boolean;
  start: string;
  end: string;
}

export function currentChallenges(list: Scored[], duoId: string, now = new Date()): ChallengeStatus[] {
  const real = list.filter(s => !s.entry.demo);
  const week = isoWeek(now);
  const monthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const periods = [
    { period: 'week' as const, key: week.key, start: week.start, end: week.end, pool: WEEKLY },
    { period: 'month' as const, key: monthKey, start: `${monthKey}-01`, end: `${monthKey}-${String(monthEnd).padStart(2, '0')}`, pool: MONTHLY },
  ];
  return periods.map(p => {
    const def = p.pool[hash(`${duoId}:${p.key}`) % p.pool.length]!;
    const inPeriod = real.filter(s => s.entry.date >= p.start && s.entry.date <= p.end);
    const before = real.filter(s => s.entry.date < p.start);
    const progress = Math.min(def.target, def.progress(inPeriod, before));
    return { def, period: p.period, periodKey: p.key, progress, done: progress >= def.target, start: p.start, end: p.end };
  });
}
