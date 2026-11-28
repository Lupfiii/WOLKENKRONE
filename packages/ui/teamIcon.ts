// Team-Icons (Fotos): Zuschnitt, Kompression und Validierung. Reine Rechenfunktionen sind ohne Browser testbar;
// die Kodierung nutzt Canvas (nur im Browser). Speicherung als Data-URL in der Realtime Database (Spark-Tarif,
// kein kostenpflichtiger Cloud Storage nötig) – deshalb strikte Größen- und Formatgrenzen.
export const ICON_SIZE = 512;
/** Zielgröße der kodierten Datei (Bytes). */
export const ICON_TARGET_BYTES = 150 * 1024;
/** Harte Obergrenze der Data-URL (Zeichen) – identisch in den Firebase-Regeln. */
export const ICON_MAX_CHARS = 210_000;
/** Größte akzeptierte Quelldatei (Bytes), bevor überhaupt dekodiert wird. */
export const ICON_SOURCE_MAX_BYTES = 25 * 1024 * 1024;
export const ICON_SOURCE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'image/gif', 'image/avif'];
const PREFIXES = ['data:image/webp;base64,', 'data:image/jpeg;base64,'];

export interface Crop { zoom: number; x: number; y: number }
export const defaultCrop: Crop = { zoom: 1, x: 0, y: 0 };

/**
 * Quellausschnitt (quadratisch) für ein Bild der Größe w×h.
 * zoom ≥ 1 vergrößert; x/y ∈ [-1, 1] verschieben den Ausschnitt innerhalb des möglichen Spielraums.
 */
export function cropSource(w: number, h: number, crop: Crop): { sx: number; sy: number; size: number } {
  const zoom = Math.max(1, Math.min(8, crop.zoom));
  const size = Math.min(w, h) / zoom;
  const freeX = (w - size) / 2, freeY = (h - size) / 2;
  const clamp = (value: number) => Math.max(-1, Math.min(1, value));
  return { sx: freeX + clamp(crop.x) * freeX, sy: freeY + clamp(crop.y) * freeY, size };
}

/** Verschiebung in Bildpunkten der Vorschau → normierte Verschiebung (für Ziehen mit Finger/Maus). */
export function panCrop(crop: Crop, w: number, h: number, dxPreview: number, dyPreview: number, previewSize: number): Crop {
  const { size } = cropSource(w, h, crop);
  const scale = size / previewSize;
  const freeX = (w - size) / 2, freeY = (h - size) / 2;
  const clamp = (value: number) => Math.max(-1, Math.min(1, value));
  return {
    zoom: crop.zoom,
    x: freeX > 0 ? clamp(crop.x - (dxPreview * scale) / freeX) : 0,
    y: freeY > 0 ? clamp(crop.y - (dyPreview * scale) / freeY) : 0,
  };
}

/** Größe der dekodierten Daten einer Base64-Data-URL in Bytes. */
export const dataUrlBytes = (data: string) => {
  const base64 = data.slice(data.indexOf(',') + 1);
  return Math.floor(base64.length * 3 / 4) - (base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0);
};

/** Prüft eine gespeicherte bzw. zu speichernde Icon-Data-URL (Format, Zeichen, Größe). */
export function isValidIconData(data: unknown): data is string {
  if (typeof data !== 'string' || data.length > ICON_MAX_CHARS || data.length < 100) return false;
  const prefix = PREFIXES.find(item => data.startsWith(item));
  if (!prefix) return false;
  return /^[A-Za-z0-9+/]+={0,2}$/.test(data.slice(prefix.length));
}

/** Quelldatei vor dem Dekodieren prüfen (Typ und Größe). */
export function checkSourceFile(file: { type: string; size: number; name?: string }): string | null {
  const type = file.type.toLowerCase();
  const byName = /\.(jpe?g|png|webp|heic|heif|gif|avif)$/i.test(file.name ?? '');
  if (type ? !ICON_SOURCE_TYPES.includes(type) : !byName) return 'Bitte ein Foto wählen (JPEG, PNG, WebP oder HEIC).';
  if (file.size > ICON_SOURCE_MAX_BYTES) return 'Das Foto ist zu groß (höchstens 25 MB).';
  if (file.size === 0) return 'Die Datei ist leer.';
  return null;
}

/** Zeichnet den Ausschnitt in ein Canvas (≤ 512 × 512) und kodiert so lange mit sinkender Qualität, bis die Zielgröße erreicht ist. */
export function encodeIcon(image: CanvasImageSource & { width: number; height: number }, crop: Crop): string {
  const width = 'naturalWidth' in image ? (image as HTMLImageElement).naturalWidth : image.width;
  const height = 'naturalHeight' in image ? (image as HTMLImageElement).naturalHeight : image.height;
  const { sx, sy, size } = cropSource(width, height, crop);
  let edge = Math.max(64, Math.min(ICON_SIZE, Math.round(size)));
  for (let attempt = 0; attempt < 4; attempt++) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = edge;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas nicht verfügbar.');
    context.imageSmoothingQuality = 'high';
    context.drawImage(image, sx, sy, size, size, 0, 0, edge, edge);
    for (const quality of [0.86, 0.78, 0.68, 0.58, 0.48]) {
      // WebP bevorzugt; Browser ohne WebP-Kodierung liefern PNG zurück → dann JPEG.
      let data = canvas.toDataURL('image/webp', quality);
      if (!data.startsWith('data:image/webp')) data = canvas.toDataURL('image/jpeg', quality);
      if (dataUrlBytes(data) <= ICON_TARGET_BYTES && data.length <= ICON_MAX_CHARS) return data;
    }
    edge = Math.round(edge * 0.75);
  }
  throw new Error('Das Foto ließ sich nicht klein genug komprimieren.');
}
