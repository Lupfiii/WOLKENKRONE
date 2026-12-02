import { DEFAULT_CRITERIA, entrySchema, type Entry, type EntryInput, type Rating } from '../../src/core/model';

export const A = 'userA';
export const B = 'userB';
export const criteria = DEFAULT_CRITERIA;

let n = 0;
export function entry(p: Partial<EntryInput> = {}): Entry {
  n++;
  return entrySchema.parse({
    id: `e${n}`,
    title: `Gericht ${n}`,
    date: '2026-11-10',
    category: 'Hauptgericht',
    createdBy: A,
    createdAt: n,
    updatedAt: n,
    updatedBy: A,
    ...p,
  });
}

export function uniform(v: number): Record<string, number> {
  return Object.fromEntries(criteria.map(c => [c.id, v]));
}

export function rating(entryId: string, uid: string, scores: Record<string, number>, revealed = true): Rating {
  return { entryId, uid, scores, verdict: '', revealed, submittedAt: 1 };
}
