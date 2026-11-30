// Minimaler ID3v2-Leser (MP3): Titel, Artist, Genre als Vorschlag für die Metadaten.
// Eingabe gilt als unvertrauenswürdig: alle Längen werden gegen die Puffergrenzen geprüft.
import { stripControl } from './slug';

export interface AudioTags {
  title?: string;
  artist?: string;
  genre?: string;
}

const MAX_TAG = 4 * 1024 * 1024;

function syncsafe(b: Uint8Array, o: number): number {
  return ((b[o] & 0x7f) << 21) | ((b[o + 1] & 0x7f) << 14) | ((b[o + 2] & 0x7f) << 7) | (b[o + 3] & 0x7f);
}

function decodeText(data: Uint8Array): string {
  if (!data.length) return '';
  const enc = data[0];
  const body = data.subarray(1);
  let s = '';
  try {
    if (enc === 0) s = new TextDecoder('latin1').decode(body);
    else if (enc === 3) s = new TextDecoder('utf-8').decode(body);
    else if (enc === 1) {
      const le = !(body[0] === 0xfe && body[1] === 0xff);
      const start = (body[0] === 0xff && body[1] === 0xfe) || (body[0] === 0xfe && body[1] === 0xff) ? 2 : 0;
      s = new TextDecoder(le ? 'utf-16le' : 'utf-16be').decode(body.subarray(start, start + ((body.length - start) & ~1)));
    } else if (enc === 2) s = new TextDecoder('utf-16be').decode(body.subarray(0, body.length & ~1));
  } catch {
    return '';
  }
  // Mehrfachwerte (v2.4) sind nullgetrennt – erster Wert genügt.
  return stripControl(s.split('\u0000')[0], '').trim().slice(0, 120);
}

function cleanGenre(g: string): string {
  // „(13)“ / „(13)Pop“ / „13“ -> Zahlen-Codes entfernen
  const t = g.replace(/^\(\d+\)/, '').replace(/^\d+$/, '').trim();
  return t.slice(0, 40);
}

/** Liest ID3v2.2–2.4-Textframes am Dateianfang. Gibt {} zurück, wenn nichts gefunden wurde. */
export function readId3(bytes: Uint8Array): AudioTags {
  const out: AudioTags = {};
  if (bytes.length < 10 || bytes[0] !== 0x49 || bytes[1] !== 0x44 || bytes[2] !== 0x33) return out;
  const ver = bytes[3];
  if (ver < 2 || ver > 4) return out;
  const flags = bytes[5];
  const size = syncsafe(bytes, 6);
  if (size <= 0 || size > MAX_TAG) return out;
  const end = Math.min(bytes.length, 10 + size);
  let p = 10;
  if (flags & 0x40 && ver >= 3) {
    // erweiterter Header überspringen
    const ext = ver === 4 ? syncsafe(bytes, p) : ((bytes[p] << 24) | (bytes[p + 1] << 16) | (bytes[p + 2] << 8) | bytes[p + 3]) + 4;
    if (ext < 0 || ext > size) return out;
    p += ext;
  }
  const idLen = ver === 2 ? 3 : 4;
  const hdrLen = ver === 2 ? 6 : 10;
  const want: Record<string, keyof AudioTags> = ver === 2 ? { TT2: 'title', TP1: 'artist', TCO: 'genre' } : { TIT2: 'title', TPE1: 'artist', TCON: 'genre' };
  let guard = 0;
  while (p + hdrLen <= end && guard++ < 512) {
    const id = String.fromCharCode(...bytes.subarray(p, p + idLen));
    if (!/^[A-Z0-9]{3,4}$/.test(id)) break; // Padding erreicht
    let fsize: number;
    if (ver === 2) fsize = (bytes[p + 3] << 16) | (bytes[p + 4] << 8) | bytes[p + 5];
    else if (ver === 4) fsize = syncsafe(bytes, p + 4);
    else fsize = ((bytes[p + 4] << 24) | (bytes[p + 5] << 16) | (bytes[p + 6] << 8) | bytes[p + 7]) >>> 0;
    const ds = p + hdrLen;
    if (fsize <= 0 || ds + fsize > end) break;
    const key = want[id];
    if (key && !out[key]) {
      const v = decodeText(bytes.subarray(ds, ds + fsize));
      if (v) out[key] = key === 'genre' ? cleanGenre(v) || undefined : v;
    }
    p = ds + fsize;
  }
  return out;
}
