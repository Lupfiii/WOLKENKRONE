// Export / Wiederherstellung und optionaler, klar gekennzeichneter Demo-Modus.
import { arrayUnion, collection, doc, getDocs, setDoc, writeBatch } from 'firebase/firestore';
import { BACKUP_FORMAT, BACKUP_VERSION, imageRecordSchema, parseBackup, planRestore, type Backup, type ImageRecord } from '../core/backup';
import { DEFAULT_CRITERIA, newId, todayIso, type BucketItem, type Entry } from '../core/model';
import { getFirebase } from './firebase';
import { storePhoto } from './images';
import { buildEntry, deleteBucket, deleteEntry, saveBucket, submitRating } from './repo';
import { getState } from './store';

function ctx() {
  const s = getState();
  if (!s.user || !s.duo) throw new Error('Kein Duo aktiv');
  return { uid: s.user.uid, duo: s.duo, db: getFirebase().db, s };
}

export async function exportBackup(onProgress?: (msg: string) => void): Promise<Blob> {
  const { duo, db, s } = ctx();
  onProgress?.('Lade Fotos …');
  const snap = await getDocs(collection(db, 'duos', duo.id, 'images'));
  const images: ImageRecord[] = [];
  snap.forEach(d => {
    const parsed = imageRecordSchema.safeParse({ id: d.id, ...d.data() });
    if (parsed.success) images.push(parsed.data);
  });
  const backup: Backup = {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: Date.now(),
    appVersion: __APP_VERSION__,
    duo: { name: duo.name, criteria: duo.criteria },
    members: s.members,
    entries: s.entries,
    ratings: s.ratings,
    bucket: s.bucket,
    shopping: s.shopping,
    images,
  };
  onProgress?.('Erstelle Datei …');
  return new Blob([JSON.stringify(backup)], { type: 'application/json' });
}

export interface RestoreResult {
  entries: number;
  ratings: number;
  bucket: number;
  shopping: number;
  images: number;
  skipped: number;
  foreignRatings: number;
}

/** Ergänzt fehlende Daten aus einer Sicherung im aktuellen Duo. Bestehendes wird nie überschrieben. */
export async function restoreBackup(json: string, onProgress?: (msg: string) => void): Promise<RestoreResult> {
  const parsed = parseBackup(json);
  if (!parsed.ok) throw new Error(parsed.error);
  const { uid, duo, db, s } = ctx();
  const plan = planRestore(
    parsed.backup,
    {
      entries: new Set(s.entries.map(e => e.id)),
      bucket: new Set(s.bucket.map(b => b.id)),
      shopping: new Set(s.shopping.map(x => x.id)),
      images: new Set(),
      ratings: new Set(s.ratings.map(r => `${r.entryId}_${r.uid}`)),
    },
    uid,
  );
  let images = 0;
  for (const [i, img] of plan.images.entries()) {
    onProgress?.(`Fotos ${i + 1}/${plan.images.length}`);
    try {
      await setDoc(doc(db, 'duos', duo.id, 'images', img.id), { data: img.data, mime: img.mime, w: img.w, h: img.h, createdBy: uid, createdAt: Date.now() });
      images++;
    } catch {
      /* existiert bereits (Bilder sind unveränderlich) */
    }
  }
  onProgress?.('Einträge …');
  const now = Date.now();
  for (let i = 0; i < plan.entries.length; i += 200) {
    const batch = writeBatch(db);
    for (const e of plan.entries.slice(i, i + 200)) {
      const clean: Entry = {
        ...e,
        ratedBy: [],
        notes: e.notes[uid] ? { [uid]: e.notes[uid]! } : {},
        expectations: e.expectations[uid] != null ? { [uid]: e.expectations[uid]! } : {},
        favoriteBy: e.favoriteBy.filter(f => f === uid),
        createdBy: uid,
        updatedBy: uid,
        updatedAt: now,
      };
      batch.set(doc(db, 'duos', duo.id, 'entries', e.id), clean);
    }
    await batch.commit();
  }
  for (let i = 0; i < plan.bucket.length; i += 200) {
    const batch = writeBatch(db);
    for (const b of plan.bucket.slice(i, i + 200)) {
      const clean: BucketItem = { ...b, excitement: b.excitement[uid] != null ? { [uid]: b.excitement[uid]! } : {}, createdBy: uid, updatedAt: now };
      batch.set(doc(db, 'duos', duo.id, 'bucket', b.id), clean);
    }
    await batch.commit();
  }
  for (let i = 0; i < plan.shopping.length; i += 200) {
    const batch = writeBatch(db);
    for (const x of plan.shopping.slice(i, i + 200)) batch.set(doc(db, 'duos', duo.id, 'shopping', x.id), { ...x, createdBy: uid, updatedAt: now });
    await batch.commit();
  }
  onProgress?.('Bewertungen …');
  for (let i = 0; i < plan.ratings.length; i += 200) {
    const batch = writeBatch(db);
    for (const r of plan.ratings.slice(i, i + 200)) {
      batch.set(doc(db, 'duos', duo.id, 'ratings', `${r.entryId}_${uid}`), { entryId: r.entryId, uid, scores: r.scores, verdict: r.verdict, revealed: false, submittedAt: r.submittedAt, updatedAt: now });
      batch.update(doc(db, 'duos', duo.id, 'entries', r.entryId), { ratedBy: arrayUnion(uid), updatedAt: now, updatedBy: uid });
    }
    await batch.commit();
  }
  return {
    entries: plan.entries.length, ratings: plan.ratings.length, bucket: plan.bucket.length, shopping: plan.shopping.length, images,
    skipped: plan.skipped.entries + plan.skipped.bucket + plan.skipped.shopping, foreignRatings: plan.skipped.foreignRatings,
  };
}

// ───────────── Demo-Modus ─────────────
const DEMO_DISHES: { title: string; emoji: string; category: string; cuisine: string; origin: string; cost: number; minutes: number; daysAgo: number; colors: [string, string]; score: number; ingredients: [number | null, string, string][] }[] = [
  { title: 'Baked Feta Pasta', emoji: '🍝', category: 'Hauptgericht', cuisine: 'Griechisch', origin: 'TikTok', cost: 9.8, minutes: 40, daysAgo: 3, colors: ['#f6c79a', '#d0643b'], score: 8.5, ingredients: [[200, 'g', 'Feta'], [400, 'g', 'Kirschtomaten'], [250, 'g', 'Pasta'], [3, 'EL', 'Olivenöl'], [2, '', 'Knoblauchzehen']] },
  { title: 'Cloud Bread', emoji: '☁️', category: 'Backen', cuisine: 'International', origin: 'TikTok', cost: 2.4, minutes: 35, daysAgo: 12, colors: ['#f7e3ee', '#d88fb2'], score: 5.5, ingredients: [[3, '', 'Eier'], [30, 'g', 'Zucker'], [10, 'g', 'Speisestärke']] },
  { title: 'Smash Burger Tacos', emoji: '🌮', category: 'Streetfood', cuisine: 'Mexikanisch', origin: 'Instagram', cost: 14.5, minutes: 25, daysAgo: 20, colors: ['#f4cf8e', '#b9612e'], score: 9.1, ingredients: [[500, 'g', 'Rinderhack'], [8, '', 'Tortillas'], [4, 'Scheiben', 'Cheddar'], [1, '', 'Zwiebel']] },
  { title: 'Dalgona Coffee', emoji: '☕', category: 'Getränk', cuisine: 'Koreanisch', origin: 'TikTok', cost: 1.6, minutes: 10, daysAgo: 34, colors: ['#ead2b5', '#9a6a43'], score: 6.8, ingredients: [[2, 'EL', 'Instantkaffee'], [2, 'EL', 'Zucker'], [400, 'ml', 'Milch']] },
  { title: 'Onigiri mit Lachs', emoji: '🍙', category: 'Snack', cuisine: 'Japanisch', origin: 'YouTube', cost: 7.2, minutes: 45, daysAgo: 41, colors: ['#e3ecd9', '#7f9156'], score: 7.6, ingredients: [[300, 'g', 'Sushireis'], [150, 'g', 'Lachs'], [2, '', 'Noriblätter']] },
  { title: 'Crookie', emoji: '🥐', category: 'Dessert', cuisine: 'Französisch', origin: 'Instagram', cost: 6.0, minutes: 30, daysAgo: 55, colors: ['#f8dcb3', '#c98a3f'], score: 8.9, ingredients: [[4, '', 'Croissants'], [200, 'g', 'Cookie-Teig']] },
];
const DEMO_BUCKET: { title: string; emoji: string; category: string; origin: string; cost: number; minutes: number; colors: [string, string]; priority: number }[] = [
  { title: 'Sushi Bake', emoji: '🍣', category: 'Hauptgericht', origin: 'TikTok', cost: 18, minutes: 50, colors: ['#f6d3c4', '#d0704f'], priority: 1 },
  { title: 'Pasta Chips', emoji: '🥨', category: 'Snack', origin: 'TikTok', cost: 4, minutes: 25, colors: ['#f4e1b5', '#d49a3c'], priority: 2 },
  { title: 'Tanghulu', emoji: '🍓', category: 'Dessert', origin: 'Instagram', cost: 6, minutes: 20, colors: ['#f8cdd0', '#c9474f'], priority: 2 },
  { title: 'Birria Ramen', emoji: '🍜', category: 'Suppe', origin: 'YouTube', cost: 16, minutes: 180, colors: ['#f2c9a0', '#a94a2c'], priority: 3 },
];

async function demoImage(emoji: string, colors: [string, string]): Promise<Blob> {
  const c = document.createElement('canvas');
  c.width = 1000;
  c.height = 1000;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(320, 260, 60, 500, 500, 760);
  grad.addColorStop(0, colors[0]);
  grad.addColorStop(1, colors[1]);
  g.fillStyle = grad;
  g.fillRect(0, 0, 1000, 1000);
  g.fillStyle = 'rgba(255,255,255,0.18)';
  g.beginPath();
  g.arc(500, 560, 330, 0, Math.PI * 2);
  g.fill();
  g.font = '380px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(emoji, 500, 560);
  g.font = '700 46px system-ui, sans-serif';
  g.fillStyle = 'rgba(255,255,255,0.85)';
  g.fillText('DEMO', 500, 120);
  return new Promise(r => c.toBlob(b => r(b!), 'image/jpeg', 0.85));
}

export async function loadDemoData(onProgress?: (msg: string) => void) {
  const { uid, duo, db } = ctx();
  const crit = duo.criteria.length ? duo.criteria : DEFAULT_CRITERIA;
  for (const [i, d] of DEMO_DISHES.entries()) {
    onProgress?.(`Demo-Gericht ${i + 1}/${DEMO_DISHES.length}`);
    const { id: photoId } = await storePhoto(duo.id, uid, await demoImage(d.emoji, d.colors));
    const date = new Date(Date.now() - d.daysAgo * 86400000);
    const entry = buildEntry({
      title: d.title, date: todayIso(date), category: d.category, cuisine: d.cuisine, origin: d.origin, links: [], description: 'Beispieleintrag aus dem Demo-Modus.',
      ingredients: d.ingredients.map(([qty, unit, name]) => ({ qty, unit, name, price: null })), servings: 2, steps: ['Alle Zutaten vorbereiten.', 'Nach Video-Anleitung zubereiten.', 'Gemeinsam genießen und bewerten.'],
      prepMinutes: d.minutes, totalCost: d.cost, difficulty: 2, notes: {}, memories: '', improvements: '', photoIds: [photoId], coverId: photoId,
      expectations: { [uid]: 7 }, bucketId: null, viaRoulette: false, archived: false, demo: true,
    }, `demo-${newId(12)}`);
    await setDoc(doc(db, 'duos', duo.id, 'entries', entry.id), entry);
    const jitter = (k: number) => Math.max(0, Math.min(10, Math.round((d.score + ((k * 7 + i) % 5) * 0.5 - 1) * 2) / 2));
    submitRating(entry.id, Object.fromEntries(crit.map((c, k) => [c.id, jitter(k)])), '');
  }
  for (const [i, b] of DEMO_BUCKET.entries()) {
    onProgress?.(`Demo-Wunsch ${i + 1}/${DEMO_BUCKET.length}`);
    const { id: photoId } = await storePhoto(duo.id, uid, await demoImage(b.emoji, b.colors));
    saveBucket({ title: b.title, photoId, category: b.category, origin: b.origin, estCost: b.cost, prepMinutes: b.minutes, priority: b.priority, excitement: { [uid]: 4 }, status: i === 0 ? 'planned' : 'discovered', plannedDate: i === 0 ? todayIso(new Date(Date.now() + 2 * 86400000)) : null, demo: true });
  }
}

export function removeDemoData(): number {
  const { s } = ctx();
  const entries = s.entries.filter(e => e.demo);
  const bucket = s.bucket.filter(b => b.demo);
  for (const e of entries) deleteEntry(e);
  for (const b of bucket) deleteBucket(b);
  return entries.length + bucket.length;
}

