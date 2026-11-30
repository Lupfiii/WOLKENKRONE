// Song-IDs für eigene Songs: Slug aus dem Titel + kurzer Zufallssuffix (DOM-frei, testbar).
// Muss zu /^[a-z0-9][a-z0-9-]{0,63}$/ (validateSongFile) passen.

export const SONG_ID_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;
const SLUG_MAX = 52;

/** Lesbarer, URL-/ID-tauglicher Slug (deutsche Umlaute werden ausgeschrieben). */
export function slugify(text: string, max = SLUG_MAX): string {
  const s = String(text ?? '')
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/&/g, ' und ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return s.slice(0, max).replace(/-+$/g, '');
}

/** Zufallssuffix (Basis 36). `rand` ist für Tests austauschbar. */
export function randomSuffix(len = 4, rand: () => number = Math.random): string {
  let out = '';
  for (let i = 0; i < len; i++) out += Math.floor(rand() * 36).toString(36);
  return out;
}

/** Song-ID = Slug(Titel) + '-' + Suffix. Leerer Titel -> „song-xxxx“. */
export function makeSongId(title: string, suffix = randomSuffix()): string {
  const suf = slugify(suffix, 8) || randomSuffix();
  const base = slugify(title) || 'song';
  const id = `${base}-${suf}`.slice(0, 64);
  return SONG_ID_RE.test(id) ? id : `song-${randomSuffix()}`;
}

/** Titelvorschlag aus einem Dateinamen („01_my-track.mp3“ -> „01 my-track“). */
export function titleFromFileName(name: string): string {
  const base = String(name ?? '').replace(/\.[a-z0-9]{1,5}$/i, '');
  const t = base.replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim();
  return (t || 'Eigener Song').slice(0, 80);
}

/** Ersetzt Steuerzeichen (U+0000–U+001F, U+007F) durch `repl` – ohne Steuerzeichen-Regex. */
export function stripControl(s: string, repl = ' '): string {
  let out = '';
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    out += c < 0x20 || c === 0x7f ? repl : s[i];
  }
  return out;
}
