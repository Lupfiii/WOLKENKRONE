// Gemeinsame, validierte Datenschemas (Zod) für FOOD DUO.
// Alle Daten aus dem Netzwerk, aus Backups und aus Formularen laufen durch diese Schemas.
// Reine Logik: keine Abhängigkeit zu React, Firebase oder dem DOM.
import { z } from 'zod';

export const SCHEMA_VERSION = 1;

export const MAX = {
  title: 120,
  shortText: 80,
  text: 4000,
  url: 600,
  ingredients: 80,
  steps: 60,
  photos: 12,
  criteria: 12,
  imageBytes: 980_000, // Firestore-Dokumentgrenze 1 MiB inkl. Metadaten
} as const;

const finite = z.number().finite();
const score = finite.min(0).max(10);
const shortText = z.string().trim().max(MAX.shortText);
const text = z.string().max(MAX.text);
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Datum im Format JJJJ-MM-TT');
const millis = finite.nonnegative();
const uid = z.string().min(1).max(128);
const docId = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);

export const urlSchema = z
  .string()
  .trim()
  .max(MAX.url)
  .refine(v => {
    try {
      const u = new URL(v);
      return u.protocol === 'https:' || u.protocol === 'http:';
    } catch {
      return false;
    }
  }, 'Bitte einen gültigen Link (https://…) angeben');

export const criterionSchema = z.object({
  id: z.string().regex(/^[a-z0-9_-]{2,24}$/),
  label: z.string().trim().min(1).max(32),
  weight: finite.min(0).max(100),
  emoji: z.string().max(8).default('⭐'),
  hintLow: z.string().max(32).default(''),
  hintHigh: z.string().max(32).default(''),
  builtin: z.boolean().optional(),
});
export type Criterion = z.infer<typeof criterionSchema>;

/** Standardkategorien laut Auftrag. Hinweis „effort“: 10 Punkte = sehr geringer Aufwand. */
export const DEFAULT_CRITERIA: Criterion[] = [
  { id: 'taste', label: 'Geschmack', weight: 35, emoji: '😋', hintLow: 'fade', hintHigh: 'himmlisch', builtin: true },
  { id: 'value', label: 'Preis-Leistung', weight: 20, emoji: '💶', hintLow: 'überteuert', hintHigh: 'jeden Cent wert', builtin: true },
  { id: 'satiety', label: 'Sättigung', weight: 15, emoji: '🍽️', hintLow: 'noch hungrig', hintHigh: 'pappsatt', builtin: true },
  { id: 'effort', label: 'Aufwand', weight: 10, emoji: '⏱️', hintLow: 'sehr aufwendig', hintHigh: 'kinderleicht', builtin: true },
  { id: 'looks', label: 'Optik', weight: 10, emoji: '📸', hintLow: 'naja', hintHigh: 'wie im Magazin', builtin: true },
  { id: 'repeat', label: 'Wiederholungsfaktor', weight: 10, emoji: '🔁', hintLow: 'nie wieder', hintHigh: 'sofort nochmal', builtin: true },
];

export const DEFAULT_CATEGORIES = [
  'Hauptgericht', 'Frühstück', 'Snack', 'Dessert', 'Backen', 'Streetfood', 'Salat', 'Suppe', 'Getränk', 'Fingerfood',
] as const;

export const CUISINES = [
  'International', 'Deutsch', 'Italienisch', 'Französisch', 'Spanisch', 'Griechisch', 'Türkisch', 'Libanesisch',
  'Indisch', 'Thailändisch', 'Vietnamesisch', 'Chinesisch', 'Japanisch', 'Koreanisch', 'Mexikanisch',
  'Amerikanisch', 'Brasilianisch', 'Peruanisch', 'Marokkanisch', 'Äthiopisch', 'Skandinavisch', 'Britisch',
] as const;

export const ORIGINS = ['TikTok', 'Instagram', 'YouTube', 'Pinterest', 'Blog / Website', 'Kochbuch', 'Restaurant', 'Freunde & Familie', 'Eigene Idee'] as const;

export const ingredientSchema = z.object({
  name: z.string().trim().min(1).max(MAX.shortText),
  qty: finite.min(0).max(100000).nullable(),
  unit: z.string().trim().max(16).default(''),
  price: finite.min(0).max(10000).nullable().default(null),
});
export type Ingredient = z.infer<typeof ingredientSchema>;

export const entrySchema = z.object({
  id: docId,
  title: z.string().trim().min(1, 'Name fehlt').max(MAX.title),
  date: isoDate,
  category: shortText,
  cuisine: shortText.default(''),
  origin: shortText.default(''),
  links: z.array(urlSchema).max(5).default([]),
  description: text.default(''),
  ingredients: z.array(ingredientSchema).max(MAX.ingredients).default([]),
  servings: z.number().int().min(1).max(50).default(2),
  steps: z.array(z.string().max(1000)).max(MAX.steps).default([]),
  prepMinutes: z.number().int().min(0).max(10080).nullable().default(null),
  totalCost: finite.min(0).max(10000).nullable().default(null),
  difficulty: z.number().int().min(1).max(5).nullable().default(null),
  notes: z.record(uid, text).default({}),
  memories: text.default(''),
  improvements: text.default(''),
  photoIds: z.array(docId).max(MAX.photos).default([]),
  coverId: docId.nullable().default(null),
  favoriteBy: z.array(uid).max(2).default([]),
  archived: z.boolean().default(false),
  ratedBy: z.array(uid).max(2).default([]),
  expectations: z.record(uid, score).default({}),
  bucketId: docId.nullable().default(null),
  viaRoulette: z.boolean().default(false),
  demo: z.boolean().default(false),
  createdBy: uid,
  createdAt: millis,
  updatedAt: millis,
  updatedBy: uid,
  schemaVersion: z.number().int().default(SCHEMA_VERSION),
});
export type Entry = z.infer<typeof entrySchema>;
export type EntryInput = z.input<typeof entrySchema>;

export const ratingSchema = z.object({
  entryId: docId,
  uid,
  scores: z.record(z.string().max(24), score),
  verdict: z.string().max(600).default(''),
  revealed: z.boolean(),
  submittedAt: millis,
  updatedAt: millis.optional(),
});
export type Rating = z.infer<typeof ratingSchema>;

export const BUCKET_STATUSES = ['discovered', 'planned', 'bought', 'tried', 'rated'] as const;
export type BucketStatus = (typeof BUCKET_STATUSES)[number];
export const BUCKET_STATUS_LABEL: Record<BucketStatus, string> = {
  discovered: 'Entdeckt',
  planned: 'Geplant',
  bought: 'Zutaten gekauft',
  tried: 'Ausprobiert',
  rated: 'Bewertet',
};

export const bucketSchema = z.object({
  id: docId,
  title: z.string().trim().min(1, 'Name fehlt').max(MAX.title),
  photoId: docId.nullable().default(null),
  recipeUrl: urlSchema.nullable().default(null),
  socialUrl: urlSchema.nullable().default(null),
  estCost: finite.min(0).max(10000).nullable().default(null),
  prepMinutes: z.number().int().min(0).max(10080).nullable().default(null),
  ingredients: z.array(ingredientSchema).max(MAX.ingredients).default([]),
  servings: z.number().int().min(1).max(50).default(2),
  priority: z.number().int().min(1).max(3).default(2),
  category: shortText.default(''),
  cuisine: shortText.default(''),
  origin: shortText.default(''),
  excitement: z.record(uid, z.number().int().min(0).max(5)).default({}),
  plannedDate: isoDate.nullable().default(null),
  status: z.enum(BUCKET_STATUSES).default('discovered'),
  entryId: docId.nullable().default(null),
  notes: text.default(''),
  demo: z.boolean().default(false),
  createdBy: uid,
  createdAt: millis,
  updatedAt: millis,
});
export type BucketItem = z.infer<typeof bucketSchema>;
export type BucketInput = z.input<typeof bucketSchema>;

export const shoppingSchema = z.object({
  id: docId,
  name: z.string().trim().min(1).max(MAX.shortText),
  key: z.string().max(MAX.shortText),
  qty: finite.min(0).max(100000).nullable(),
  unit: z.string().max(16).default(''),
  group: z.string().max(32),
  checked: z.boolean().default(false),
  have: z.boolean().default(false),
  estCost: finite.min(0).max(10000).nullable().default(null),
  sources: z.array(z.object({ id: docId, title: z.string().max(MAX.title) })).max(30).default([]),
  createdBy: uid,
  createdAt: millis,
  updatedAt: millis,
});
export type ShoppingItem = z.infer<typeof shoppingSchema>;

export const memberSchema = z.object({
  uid,
  displayName: z.string().trim().min(1, 'Name fehlt').max(40),
  avatar: z.string().max(180_000).nullable().default(null), // kleines JPEG als data:-URL
  accent: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#C65D3B'),
  joinedAt: millis,
});
export type Member = z.infer<typeof memberSchema>;

export const duoSchema = z.object({
  id: docId,
  name: z.string().trim().min(1).max(40),
  members: z.array(uid).min(1).max(2),
  createdBy: uid,
  createdAt: millis,
  criteria: z.array(criterionSchema).min(1).max(MAX.criteria),
  pendingCriteria: z
    .object({ by: uid, at: millis, criteria: z.array(criterionSchema).min(1).max(MAX.criteria) })
    .nullable()
    .default(null),
  prefs: z
    .object({
      challenges: z.boolean().default(true),
      categories: z.array(shortText).max(30).default([...DEFAULT_CATEGORIES]),
    })
    .default({}),
  schemaVersion: z.number().int().default(SCHEMA_VERSION),
});
export type Duo = z.infer<typeof duoSchema>;

export const userDocSchema = z.object({
  duoId: docId.nullable().default(null),
  lastSeenVersion: z.string().max(20).nullable().default(null),
  createdAt: millis.optional(),
});
export type UserDoc = z.infer<typeof userDocSchema>;

/** Prüft Netzwerkdaten. Ungültige Dokumente werden verworfen statt die App zu gefährden. */
export function parseDoc<T>(schema: z.ZodType<T, z.ZodTypeDef, unknown>, data: unknown, label: string): T | null {
  const result = schema.safeParse(data);
  if (result.success) return result.data;
  if (typeof console !== 'undefined') console.warn(`[FOOD DUO] Ungültiges ${label}-Dokument verworfen`, result.error.issues.slice(0, 3));
  return null;
}

export function firstIssue(error: z.ZodError): string {
  const issue = error.issues[0];
  if (!issue) return 'Ungültige Eingabe';
  const path = issue.path.join('.');
  return path ? `${path}: ${issue.message}` : issue.message;
}

/** Lokales Datum JJJJ-MM-TT (nicht UTC – sonst springt das Datum nachts um). */
export function todayIso(d = new Date()): string {
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

export function newId(len = 20): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  const bytes = new Uint8Array(len);
  crypto.getRandomValues(bytes);
  let out = '';
  for (const b of bytes) out += alphabet[b % alphabet.length];
  return out;
}

export function costPerServing(totalCost: number | null, servings: number): number | null {
  if (totalCost == null || !Number.isFinite(totalCost) || servings < 1) return null;
  return Math.round((totalCost / servings) * 100) / 100;
}
