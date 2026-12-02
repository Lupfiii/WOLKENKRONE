// Vollständiger Datenexport und Wiederherstellung (versioniertes, validiertes JSON-Format).
import { z } from 'zod';
import { bucketSchema, criterionSchema, entrySchema, memberSchema, ratingSchema, shoppingSchema } from './model';

export const BACKUP_FORMAT = 'food-duo-backup';
export const BACKUP_VERSION = 1;

export const imageRecordSchema = z.object({
  id: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/),
  mime: z.enum(['image/jpeg', 'image/webp', 'image/png']),
  data: z.string().max(1_400_000).regex(/^[A-Za-z0-9+/=]*$/, 'Bilddaten müssen Base64 sein'),
  w: z.number().int().min(1).max(8000),
  h: z.number().int().min(1).max(8000),
});
export type ImageRecord = z.infer<typeof imageRecordSchema>;

export const backupSchema = z.object({
  format: z.literal(BACKUP_FORMAT),
  version: z.number().int().min(1).max(BACKUP_VERSION),
  exportedAt: z.number(),
  appVersion: z.string().max(20),
  duo: z.object({ name: z.string().max(40), criteria: z.array(criterionSchema).min(1).max(12) }),
  members: z.array(memberSchema).max(2),
  entries: z.array(entrySchema).max(5000),
  ratings: z.array(ratingSchema).max(10000),
  bucket: z.array(bucketSchema).max(5000),
  shopping: z.array(shoppingSchema).max(2000),
  images: z.array(imageRecordSchema).max(20000),
});
export type Backup = z.infer<typeof backupSchema>;

export function parseBackup(json: string): { ok: true; backup: Backup } | { ok: false; error: string } {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return { ok: false, error: 'Die Datei ist kein gültiges JSON.' };
  }
  if (!raw || typeof raw !== 'object' || (raw as { format?: unknown }).format !== BACKUP_FORMAT) {
    return { ok: false, error: 'Das ist keine FOOD-DUO-Sicherung.' };
  }
  const result = backupSchema.safeParse(raw);
  if (!result.success) {
    const i = result.error.issues[0];
    return { ok: false, error: `Sicherung beschädigt oder zu neu (${i?.path.join('.') ?? ''}: ${i?.message ?? 'ungültig'}).` };
  }
  return { ok: true, backup: result.data };
}

export interface RestorePlan {
  entries: Backup['entries'];
  ratings: Backup['ratings'];
  bucket: Backup['bucket'];
  shopping: Backup['shopping'];
  images: ImageRecord[];
  skipped: { entries: number; bucket: number; shopping: number; foreignRatings: number };
}

/**
 * Plant eine Wiederherstellung: nur fehlende Dokumente werden ergänzt (nichts wird überschrieben).
 * Fremde Bewertungen kann nur der jeweilige Partner selbst wiederherstellen (Regeln + Blind Rating).
 */
export function planRestore(
  backup: Backup,
  existing: { entries: Set<string>; bucket: Set<string>; shopping: Set<string>; images: Set<string>; ratings: Set<string> },
  me: string,
): RestorePlan {
  const entries = backup.entries.filter(e => !existing.entries.has(e.id));
  const bucket = backup.bucket.filter(b => !existing.bucket.has(b.id));
  const shopping = backup.shopping.filter(s => !existing.shopping.has(s.id));
  const entryIds = new Set([...existing.entries, ...entries.map(e => e.id)]);
  const own = backup.ratings.filter(r => r.uid === me);
  const ratings = own.filter(r => entryIds.has(r.entryId) && !existing.ratings.has(`${r.entryId}_${r.uid}`));
  const needed = new Set<string>();
  for (const e of entries) for (const p of e.photoIds) needed.add(p);
  for (const b of bucket) if (b.photoId) needed.add(b.photoId);
  const images = backup.images.filter(i => {
    const base = i.id.replace(/_t$/, '');
    return needed.has(base) && !existing.images.has(i.id);
  });
  return {
    entries,
    ratings,
    bucket,
    shopping,
    images,
    skipped: {
      entries: backup.entries.length - entries.length,
      bucket: backup.bucket.length - bucket.length,
      shopping: backup.shopping.length - shopping.length,
      foreignRatings: backup.ratings.length - own.length,
    },
  };
}
