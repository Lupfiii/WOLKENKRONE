// Fragendatenbank (Content Engine): versioniertes, validiertes Format für Fragen mit Quellen und Erklärungen.
// Spezifikation für Menschen und KI-Systeme: docs/QUESTION_FORMAT.md.
import { z } from 'zod';

export const BANK_VERSION = 1;

export const CATEGORIES = {
  allgemeinwissen: 'Allgemeinwissen', geografie: 'Geografie', geschichte: 'Geschichte', natur: 'Natur & Tiere',
  weltraum: 'Weltraum', wissenschaft: 'Wissenschaft', koerper: 'Mensch & Körper', technik: 'Technik & Erfindungen',
  gaming: 'Videospiele', film: 'Film & Serien', musik: 'Musik', sport: 'Sport', essen: 'Essen & Trinken',
  kunst: 'Kunst & Literatur', mythologie: 'Mythologie & Sagen', sprache: 'Sprache & Redewendungen',
  logik: 'Mathe & Logik', kurioses: 'Kurioses & Rekorde', feste: 'Feste & Bräuche', bauwerke: 'Bauwerke & Architektur',
} as const;
export type CategoryId = keyof typeof CATEGORIES;
export const categorySchema = z.enum(Object.keys(CATEGORIES) as [CategoryId, ...CategoryId[]]);

export const DIFFICULTY = { 1: 'Sehr leicht', 2: 'Leicht', 3: 'Mittel', 4: 'Schwer', 5: 'Experte' } as const;

/** Quelle: Wikipedia-Artikel („de:Titel“/„en:Titel“) oder beliebige https-URL. */
export const sourceSchema = z.object({
  title: z.string().trim().min(1).max(160),
  url: z.string().url().refine(url => url.startsWith('https://'), 'Nur https-Quellen.'),
});

const base = {
  id: z.string().regex(/^[a-z0-9][a-z0-9-]{2,63}$/, 'ID: 3–64 Zeichen, Kleinbuchstaben, Ziffern, Bindestriche.'),
  category: categorySchema,
  sub: z.string().trim().max(40).optional(),
  difficulty: z.number().int().min(1).max(5),
  prompt: z.string().trim().min(8).max(240),
  explanation: z.string().trim().min(10).max(320),
  sources: z.array(sourceSchema).min(1).max(4),
  /** Begriffe, die im (ersten) Quellartikel vorkommen müssen – Grundlage der automatischen Quellprüfung. */
  check: z.array(z.string().trim().min(2).max(60)).min(1).max(6),
  /** Bezugsdatum für zeitabhängige Fakten (z. B. Rekorde, Einwohnerzahlen). */
  asOf: z.string().regex(/^\d{4}(-\d{2}(-\d{2})?)?$/).optional(),
  timeSec: z.number().int().min(5).max(120).optional(),
  tags: z.array(z.string().trim().max(24)).max(8).optional(),
  status: z.enum(['active', 'draft', 'archived']).default('active'),
};

export const bankQuestionSchema = z.discriminatedUnion('type', [
  /** Eine richtige Antwort; options[0] ist richtig (die Reihenfolge wird beim Ausspielen gemischt). */
  z.object({ ...base, type: z.literal('choice'), options: z.array(z.string().trim().min(1).max(90)).min(3).max(4) }),
  z.object({ ...base, type: z.literal('truefalse'), answer: z.boolean() }),
  z.object({ ...base, type: z.literal('estimate'), answer: z.number().finite(), unit: z.string().max(16).optional(), min: z.number().finite(), max: z.number().finite() }),
  /** Offene Antwort (Buzzer, mündlich): Regie bewertet; accepted listet gültige Varianten. */
  z.object({ ...base, type: z.literal('open'), answer: z.string().trim().min(1).max(120), accepted: z.array(z.string().trim().min(1).max(80)).max(8).default([]) }),
]).superRefine((question, ctx) => {
  if (question.type === 'choice' && new Set(question.options.map(option => option.toLowerCase())).size !== question.options.length) ctx.addIssue({ code: 'custom', message: 'Antwortoptionen doppelt.', path: ['options'] });
  if (question.type === 'estimate' && !(question.min <= question.answer && question.answer <= question.max)) ctx.addIssue({ code: 'custom', message: 'Lösung liegt außerhalb von min/max.', path: ['answer'] });
});
export type BankQuestion = z.infer<typeof bankQuestionSchema>;
export type BankQuestionType = BankQuestion['type'];
export const TYPE_LABEL: Record<BankQuestionType, string> = { choice: 'Auswahl (A–D)', truefalse: 'Wahr oder falsch', estimate: 'Schätzfrage', open: 'Offene Antwort (Buzzer)' };

export const bankFileSchema = z.object({
  format: z.literal('wolkenkrone-questions'),
  version: z.literal(BANK_VERSION),
  exportedAt: z.string().optional(),
  questions: z.array(z.unknown()),
});

/** Ergebnis der automatischen Quellprüfung je Frage (tools/content/verify-sources.mjs). */
export interface Verification { checkedAt: string; ok: boolean; missing?: string[]; error?: string }

// ── Schreibhilfen für Inhaltspakete ────────────────────────────────────────
const wiki = (ref: string) => {
  const [lang, ...rest] = ref.split(':');
  const title = rest.join(':');
  return { title: `Wikipedia (${lang}): ${title.replace(/_/g, ' ')}`, url: `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}` };
};
type Meta = { sub?: string; asOf?: string; timeSec?: number; tags?: string[] };
type Cat = CategoryId; type Diff = 1 | 2 | 3 | 4 | 5;

/** Auswahlfrage; die erste Option ist die richtige. */
export const choice = (id: string, category: Cat, difficulty: Diff, prompt: string, options: string[], explanation: string, source: string, check: string[], meta: Meta = {}) =>
  ({ id, category, difficulty, type: 'choice' as const, prompt, options, explanation, sources: [wiki(source)], check, status: 'active' as const, ...meta });
export const truefalse = (id: string, category: Cat, difficulty: Diff, prompt: string, answer: boolean, explanation: string, source: string, check: string[], meta: Meta = {}) =>
  ({ id, category, difficulty, type: 'truefalse' as const, prompt, answer, explanation, sources: [wiki(source)], check, status: 'active' as const, ...meta });
export const estimate = (id: string, category: Cat, difficulty: Diff, prompt: string, answer: number, unit: string | undefined, range: [number, number], explanation: string, source: string, check: string[], meta: Meta = {}) =>
  ({ id, category, difficulty, type: 'estimate' as const, prompt, answer, ...(unit ? { unit } : {}), min: range[0], max: range[1], explanation, sources: [wiki(source)], check, status: 'active' as const, ...meta });
export const open = (id: string, category: Cat, difficulty: Diff, prompt: string, answer: string, accepted: string[], explanation: string, source: string, check: string[], meta: Meta = {}) =>
  ({ id, category, difficulty, type: 'open' as const, prompt, answer, accepted, explanation, sources: [wiki(source)], check, status: 'active' as const, ...meta });
