// Einladungscodes, Social-Links, Roulette-Auswahl – reine Hilfslogik.
import type { BucketItem } from './model';
import { roundScore } from './scoring';
import type { Scored } from './stats';

// ───────────── Einladungscodes ─────────────
/** Ohne verwechselbare Zeichen (0/O, 1/I/L). 31 Zeichen ^ 12 ≈ 7,9·10^17 Kombinationen (~59 Bit). */
export const INVITE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const INVITE_LENGTH = 12;
export const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export function generateInviteCode(random: (n: number) => Uint8Array = n => crypto.getRandomValues(new Uint8Array(n))): string {
  let out = '';
  const limit = 256 - (256 % INVITE_ALPHABET.length); // Rejection Sampling gegen Modulo-Verzerrung
  while (out.length < INVITE_LENGTH) {
    for (const b of random(16)) {
      if (b >= limit) continue;
      out += INVITE_ALPHABET[b % INVITE_ALPHABET.length];
      if (out.length === INVITE_LENGTH) break;
    }
  }
  return out;
}

export function normalizeInviteCode(input: string): string | null {
  const raw = input.toUpperCase().replace(/[^A-Z0-9]/g, '');
  // Aus einem Link einfügen: letzte 12 gültige Zeichen
  const re = new RegExp(`^[${INVITE_ALPHABET}]{${INVITE_LENGTH}}$`);
  if (re.test(raw)) return raw;
  const m = input.match(/join\/([A-Za-z0-9-]+)/);
  if (m) return normalizeInviteCode(m[1]!);
  return null;
}

export function formatInviteCode(code: string): string {
  return code.replace(/(.{4})(?=.)/g, '$1-');
}

// ───────────── Social-Media-Links ─────────────
export type Platform = 'TikTok' | 'Instagram' | 'YouTube' | 'Pinterest' | 'Blog / Website';

export function extractUrl(text: string): string | null {
  const m = text.match(/https?:\/\/[^\s<>"']+/i);
  if (!m) return null;
  return m[0].replace(/[).,;!?]+$/, '');
}

export function detectPlatform(url: string): Platform {
  let host = '';
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    return 'Blog / Website';
  }
  if (host.endsWith('tiktok.com')) return 'TikTok';
  if (host.endsWith('instagram.com')) return 'Instagram';
  if (host.endsWith('youtube.com') || host === 'youtu.be') return 'YouTube';
  if (host.endsWith('pinterest.com') || host.endsWith('pin.it') || host.includes('pinterest.')) return 'Pinterest';
  return 'Blog / Website';
}

const TRACKING = /^(utm_.*|igshid|igsh|si|feature|_t|_r|is_from_webapp|sender_device|share_.*|fbclid|gclid|mc_.*)$/i;

/** Entfernt Tracking-Parameter aus geteilten Links. */
export function cleanUrl(url: string): string {
  try {
    const u = new URL(url);
    for (const key of [...u.searchParams.keys()]) if (TRACKING.test(key)) u.searchParams.delete(key);
    u.hash = '';
    return u.toString();
  } catch {
    return url;
  }
}

/** Liest aus einem geteilten Text/Link einen Titelvorschlag (ohne Netzwerkzugriff). */
export function titleHint(text: string, url: string | null): string {
  let t = text;
  if (url) t = t.replace(url, '');
  t = t.replace(/https?:\/\/\S+/g, '').replace(/#\w+/g, '').replace(/\s+/g, ' ').trim();
  if (t.length > 3) return t.slice(0, 80);
  if (url) {
    try {
      const segs = new URL(url).pathname.split('/').filter(s => s && !/^\d+$/.test(s) && s.length > 3 && !['video', 'reel', 'p', 'watch', 'shorts', 'pin', 'recipe', 'rezept', 'rezepte'].includes(s.toLowerCase()));
      const last = segs[segs.length - 1];
      if (last && /[a-z]-[a-z]/i.test(last)) {
        const words = last.replace(/\.(html?|php)$/, '').split(/[-_]/).filter(w => !/^\d+$/.test(w));
        if (words.length >= 2) return words.map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ').slice(0, 80);
      }
    } catch {
      /* ignorieren */
    }
  }
  return '';
}

// ───────────── Food Roulette ─────────────
export type RouletteMode = 'untested' | 'favorites' | 'all';
export interface RouletteFilter {
  maxBudget: number | null; // Gesamtkosten
  maxMinutes: number | null;
  category: string | null;
  mode: RouletteMode;
}

export type RouletteCandidate =
  | { kind: 'bucket'; id: string; title: string; photoId: string | null; cost: number | null; minutes: number | null; category: string; score: null }
  | { kind: 'entry'; id: string; title: string; photoId: string | null; cost: number | null; minutes: number | null; category: string; score: number | null };

export function rouletteCandidates(filter: RouletteFilter, bucket: BucketItem[], scored: Scored[], me: string): RouletteCandidate[] {
  const out: RouletteCandidate[] = [];
  const fits = (cost: number | null, minutes: number | null, category: string) =>
    (filter.maxBudget == null || cost == null || cost <= filter.maxBudget) &&
    (filter.maxMinutes == null || minutes == null || minutes <= filter.maxMinutes) &&
    (!filter.category || category === filter.category);
  if (filter.mode !== 'favorites') {
    for (const b of bucket) {
      if (b.entryId || b.status === 'tried' || b.status === 'rated') continue;
      if (fits(b.estCost, b.prepMinutes, b.category))
        out.push({ kind: 'bucket', id: b.id, title: b.title, photoId: b.photoId, cost: b.estCost, minutes: b.prepMinutes, category: b.category, score: null });
    }
  }
  if (filter.mode !== 'untested') {
    for (const s of scored) {
      if (s.entry.archived) continue;
      const fav = s.entry.favoriteBy.length > 0 || (s.score != null && roundScore(s.score) >= 8) || (s.result.personal[me] ?? 0) >= 8.5;
      if (filter.mode === 'favorites' && !fav) continue;
      if (fits(s.entry.totalCost, s.entry.prepMinutes, s.entry.category))
        out.push({ kind: 'entry', id: s.entry.id, title: s.entry.title, photoId: s.entry.coverId ?? s.entry.photoIds[0] ?? null, cost: s.entry.totalCost, minutes: s.entry.prepMinutes, category: s.entry.category, score: s.score });
    }
  }
  return out;
}

export function pickRandom<T>(list: T[], random: () => number = Math.random): T | null {
  if (!list.length) return null;
  return list[Math.min(list.length - 1, Math.floor(random() * list.length))]!;
}
