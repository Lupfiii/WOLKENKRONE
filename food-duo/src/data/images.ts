// Bilder: clientseitige Kompression (entfernt dabei EXIF/GPS), Ablage als unveränderliche Firestore-Dokumente,
// Anzeige über Blob-URLs mit Speicher- und Offline-Cache. Kein kostenpflichtiger Storage-Dienst nötig.
import { doc, getDocFromCache, getDocFromServer, writeBatch } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { MAX, newId } from '../core/model';
import { getFirebase } from './firebase';

export interface Encoded {
  blob: Blob;
  w: number;
  h: number;
}

const FULL_EDGE = 1600;
const THUMB_EDGE = 480;
const FULL_BYTES = 560_000; // Base64 ≈ 750 kB → passt sicher in ein Firestore-Dokument
const THUMB_BYTES = 70_000;

async function decode(file: Blob): Promise<ImageBitmap | HTMLImageElement> {
  if ('createImageBitmap' in window) {
    try {
      return await createImageBitmap(file, { imageOrientation: 'from-image' });
    } catch {
      /* Fallback unten (z. B. ältere Safari-Versionen) */
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    return img;
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

function toBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob(b => (b ? resolve(b) : reject(new Error('Bild konnte nicht kodiert werden'))), 'image/jpeg', quality));
}

/** Skaliert auf die maximale Kantenlänge und senkt die Qualität schrittweise, bis die Zielgröße erreicht ist. */
export async function encodeImage(source: Blob, maxEdge: number, maxBytes: number, square = false): Promise<Encoded> {
  const img = await decode(source);
  const sw = 'naturalWidth' in img ? img.naturalWidth : img.width;
  const sh = 'naturalHeight' in img ? img.naturalHeight : img.height;
  if (!sw || !sh) throw new Error('Bild ist leer oder beschädigt');
  let sx = 0;
  let sy = 0;
  let cw = sw;
  let ch = sh;
  if (square) {
    const side = Math.min(sw, sh);
    sx = (sw - side) / 2;
    sy = (sh - side) / 2;
    cw = ch = side;
  }
  let edge = maxEdge;
  for (let attempt = 0; attempt < 4; attempt++) {
    const scale = Math.min(1, edge / Math.max(cw, ch));
    const w = Math.max(1, Math.round(cw * scale));
    const h = Math.max(1, Math.round(ch * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas nicht verfügbar');
    ctx.imageSmoothingQuality = 'high';
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, sx, sy, cw, ch, 0, 0, w, h);
    for (const q of [0.86, 0.8, 0.72, 0.64, 0.56]) {
      const blob = await toBlob(canvas, q);
      if (blob.size <= maxBytes) {
        if ('close' in img) img.close();
        return { blob, w, h };
      }
    }
    edge = Math.round(edge * 0.75);
  }
  throw new Error('Bild ist zu groß, auch nach Komprimierung');
}

export async function blobToBase64(blob: Blob): Promise<string> {
  const buf = new Uint8Array(await blob.arrayBuffer());
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < buf.length; i += chunk) bin += String.fromCharCode(...buf.subarray(i, i + chunk));
  return btoa(bin);
}

export function base64ToBlob(data: string, mime: string): Blob {
  const bin = atob(data);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

// ───────────── Cache ─────────────
const urlCache = new Map<string, string>();
const inflight = new Map<string, Promise<string | null>>();
const listeners = new Map<string, Set<() => void>>();

function cacheKey(duoId: string, id: string) {
  return `${duoId}/${id}`;
}
function remember(duoId: string, id: string, blob: Blob) {
  const key = cacheKey(duoId, id);
  const old = urlCache.get(key);
  if (old) URL.revokeObjectURL(old);
  urlCache.set(key, URL.createObjectURL(blob));
  listeners.get(key)?.forEach(fn => fn());
}

async function loadImage(duoId: string, id: string): Promise<string | null> {
  const key = cacheKey(duoId, id);
  const cached = urlCache.get(key);
  if (cached) return cached;
  let p = inflight.get(key);
  if (!p) {
    p = (async () => {
      const { db } = getFirebase();
      const ref = doc(db, 'duos', duoId, 'images', id);
      let snap = null;
      try {
        snap = await getDocFromCache(ref); // Bilder sind unveränderlich → Cache genügt
      } catch {
        /* nicht im Cache */
      }
      if (!snap?.exists()) {
        try {
          snap = await getDocFromServer(ref);
        } catch {
          return null;
        }
      }
      const d = snap.data() as { data?: unknown; mime?: unknown } | undefined;
      if (!d || typeof d.data !== 'string' || typeof d.mime !== 'string' || !d.mime.startsWith('image/')) return null;
      remember(duoId, id, base64ToBlob(d.data, d.mime));
      return urlCache.get(key) ?? null;
    })().finally(() => inflight.delete(key));
    inflight.set(key, p);
  }
  return p;
}

/** Liefert eine Blob-URL; `thumb` lädt die kleine Variante und fällt auf das Original zurück. */
export function useImageUrl(duoId: string | null | undefined, id: string | null | undefined, variant: 'thumb' | 'full' = 'thumb'): string | null {
  const target = id ? (variant === 'thumb' ? `${id}_t` : id) : null;
  const [, force] = useState(0);
  const key = duoId && target ? cacheKey(duoId, target) : null;
  const fallbackKey = duoId && id && variant === 'full' ? cacheKey(duoId, `${id}_t`) : null;
  useEffect(() => {
    if (!duoId || !target || !key) return;
    let alive = true;
    const set = listeners.get(key) ?? new Set();
    const fn = () => alive && force(n => n + 1);
    set.add(fn);
    listeners.set(key, set);
    if (!urlCache.has(key)) {
      void loadImage(duoId, target).then(async url => {
        if (!url && variant === 'thumb' && id) await loadImage(duoId, id).then(u => u && urlCache.set(key, u));
        fn();
      });
    }
    return () => {
      alive = false;
      set.delete(fn);
    };
  }, [duoId, target, key, id, variant]);
  if (!key) return null;
  return urlCache.get(key) ?? (fallbackKey ? urlCache.get(fallbackKey) ?? null : null);
}

export async function imageAsBlob(duoId: string, id: string): Promise<Blob | null> {
  const url = await loadImage(duoId, id);
  if (!url) return null;
  return (await fetch(url)).blob();
}

/**
 * Komprimiert ein Foto und speichert Original + Vorschaubild. Gibt die ID sofort zurück;
 * der Upload läuft (auch offline gepuffert) im Hintergrund – Anzeige sofort aus dem lokalen Cache.
 */
export async function storePhoto(duoId: string, uid: string, file: Blob): Promise<{ id: string; done: Promise<void> }> {
  const [full, thumb] = await Promise.all([encodeImage(file, FULL_EDGE, FULL_BYTES), encodeImage(file, THUMB_EDGE, THUMB_BYTES)]);
  const id = newId(16);
  const [fullB64, thumbB64] = await Promise.all([blobToBase64(full.blob), blobToBase64(thumb.blob)]);
  if (fullB64.length > MAX.imageBytes) throw new Error('Bild ist zu groß');
  remember(duoId, id, full.blob);
  remember(duoId, `${id}_t`, thumb.blob);
  const { db } = getFirebase();
  const batch = writeBatch(db);
  const now = Date.now();
  batch.set(doc(db, 'duos', duoId, 'images', id), { data: fullB64, mime: 'image/jpeg', w: full.w, h: full.h, createdBy: uid, createdAt: now });
  batch.set(doc(db, 'duos', duoId, 'images', `${id}_t`), { data: thumbB64, mime: 'image/jpeg', w: thumb.w, h: thumb.h, createdBy: uid, createdAt: now });
  return { id, done: batch.commit() };
}

/** Kleines quadratisches Profilbild als data:-URL (wird direkt im Profil gespeichert). */
export async function avatarDataUrl(file: Blob): Promise<string> {
  const enc = await encodeImage(file, 256, 60_000, true);
  return `data:image/jpeg;base64,${await blobToBase64(enc.blob)}`;
}

export function forgetImages(duoId: string, ids: string[]) {
  for (const id of ids)
    for (const k of [cacheKey(duoId, id), cacheKey(duoId, `${id}_t`)]) {
      const u = urlCache.get(k);
      if (u) URL.revokeObjectURL(u);
      urlCache.delete(k);
    }
}
