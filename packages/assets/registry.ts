// Zentrale Asset-Registry: jede ausgelieferte Datei gehört zu genau einem Paket mit Herkunft, Lizenz, Namensnennung
// und Zweck. Quelle für Abspann, Startseiten-Hinweis, Regie-Übersicht („Assets“) und den Lizenztest (tests/unit/assets.test.ts).
// Dateigrößen stehen in inventory.json (erzeugt mit `npm run assets:registry`).
import inventory from './inventory.json' with { type: 'json' };

export type PackId = 'cinder-ui' | 'zatamazer-voxel' | 'cheriat-dungeon' | 'fantasy-ui-sounds' | 'wolkenkrone-art' | 'game-icons' | 'oga-music' | 'nexus-brand';
export type AssetKind = 'ui-sprite' | 'icon-atlas' | 'model' | 'image' | 'music' | 'sfx' | 'crest-sprite' | 'favicon' | 'report';
export type LicenseStatus = 'ok' | 'pending';

export interface Pack {
  id: PackId; name: string; author: string; source: string; url?: string;
  license: string; licenseUrl?: string;
  /** Pflichtangabe bzw. erbetene Nennung (null = keine). */
  attribution: string | null; attributionRequired: boolean;
  status: LicenseStatus; notes: string;
  /** Abspann-Zeile: [Rolle, Text]. */
  credit?: [string, string];
}

export const PACKS: Record<PackId, Pack> = {
  'cinder-ui': {
    id: 'cinder-ui', name: 'Cinder UI v2.0 – Dark Fantasy GUI Kit', author: 'Ashbloom Games', source: 'MEGA-Ordner des Auftraggebers (CinderUI_v2.0.zip)',
    license: 'Kommerzielle Nutzungslizenz des Herstellers (Weitergabe als Einzeldateien untersagt)', attribution: 'UI: Cinder UI by Ashbloom Games', attributionRequired: false,
    status: 'ok', notes: 'Nur konvertierte WebP-Laufzeitdateien im Repository.', credit: ['Benutzeroberfläche', 'Cinder UI by Ashbloom Games'],
  },
  'zatamazer-voxel': {
    id: 'zatamazer-voxel', name: 'ZatAmazer Voxel Treasure Pack – 32 Assets', author: 'ZatAmazer', source: 'MEGA-Ordner des Auftraggebers',
    license: 'Lizenz-Entwurf (Release Candidate) – Nutzung in Spielen erlaubt, Rohdateien nicht weitergeben', attribution: 'Modelle: ZatAmazer', attributionRequired: false,
    status: 'pending', notes: 'Lizenz liegt nur als Entwurf vor – Rechte durch Auftraggeber zu bestätigen (KNOWN_ISSUES #3).', credit: ['Schätze & Krone', 'ZatAmazer Voxel Treasure Pack'],
  },
  'cheriat-dungeon': {
    id: 'cheriat-dungeon', name: 'Ancient Dungeon Kit (Free Sample)', author: 'CHERIAT', source: 'Upload des Auftraggebers (01_FREE_SAMPLE.rar)',
    license: 'Herstellerlizenz: Nutzung in Spielen, keine Weitergabe als Einzeldateien', attribution: null, attributionRequired: false,
    status: 'ok', notes: 'Keine Namensnennung nötig; trotzdem im Abspann genannt.', credit: ['Arena', 'CHERIAT Ancient Dungeon Kit'],
  },
  'fantasy-ui-sounds': {
    id: 'fantasy-ui-sounds', name: 'Free Fantasy UI Sounds', author: 'moneywithjjcom', source: 'itch.io (Archiv im MEGA-Ordner)', url: 'https://moneywithjjcom.itch.io/free-fantasy-ui-sounds',
    license: 'Lizenzfrei (kommerziell/nicht-kommerziell), Einchecken in öffentliches Repository ausdrücklich erlaubt', attribution: null, attributionRequired: false,
    status: 'ok', notes: 'Nicht als eigenständige Soundbibliothek weitergeben.', credit: ['Klänge', 'Free Fantasy UI Sounds · prozedurale Effekte'],
  },
  'wolkenkrone-art': {
    id: 'wolkenkrone-art', name: 'WOLKENKRONE Inselmotive & Himmel', author: 'NEXUS STUDIO (Projekt)', source: 'tools/art/*.mjs (eigener Rasterizer, reproduzierbar)',
    license: 'Eigenes Werk', attribution: null, attributionRequired: false, status: 'ok', notes: 'Wird aus Code erzeugt.', credit: ['Inselwelten', 'WOLKENKRONE Art-Pipeline'],
  },
  'game-icons': {
    id: 'game-icons', name: 'game-icons.net (Wappenbibliothek)', author: 'Lorc, Delapouite u. a.', source: 'npm @iconify-json/game-icons', url: 'https://game-icons.net',
    license: 'CC BY 3.0', licenseUrl: 'https://creativecommons.org/licenses/by/3.0/', attribution: 'Wappen: game-icons.net – Lorc, Delapouite u. a. (CC BY 3.0)', attributionRequired: true,
    status: 'ok', notes: 'Koordinaten gerundet (Bearbeitung), Namensnennung auf Startseite und im Abspann.', credit: ['Wappen', 'game-icons.net – Lorc, Delapouite u. a. (CC BY 3.0)'],
  },
  'oga-music': {
    id: 'oga-music', name: 'Musik (8 Titel, OpenGameArt)', author: 'TinyWorlds, nene, pauliuw, TAD, Emma_MA, cynicmusic, Cleyton Kauffman', source: 'opengameart.org (Seiten je Titel in tracks.ts)', url: 'https://opengameart.org',
    license: 'CC0 1.0', licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/', attribution: null, attributionRequired: false,
    status: 'ok', notes: 'Lizenz je Seite geprüft am 28.11.2026; Urheber freiwillig im Abspann.', credit: ['Musik', 'TinyWorlds · nene · pauliuw · TAD · Emma_MA · cynicmusic · Cleyton Kauffman (CC0, OpenGameArt)'],
  },
  'nexus-brand': {
    id: 'nexus-brand', name: 'NEXUS STUDIO Markenzeichen', author: 'NEXUS STUDIO (Projekt)', source: 'public/favicon.svg (handgeschrieben)',
    license: 'Eigenes Werk', attribution: null, attributionRequired: false, status: 'ok', notes: '',
  },
};

interface Rule { pattern: RegExp; pack: PackId; kind: AssetKind; purpose: string }
/** Zuordnung über Pfade – Reihenfolge zählt (erste passende Regel). */
export const RULES: Rule[] = [
  { pattern: /^packages\/ui\/sprites\/icons\/icons-(gold|white)\.webp$/, pack: 'cinder-ui', kind: 'icon-atlas', purpose: 'Icon-Atlas (72 Glyphen) für alle Oberflächen' },
  { pattern: /^packages\/ui\/sprites\/[a-z0-9_]+\.webp$/, pack: 'cinder-ui', kind: 'ui-sprite', purpose: 'Panels, Buttons, Leisten, Rahmen (9-Slice)' },
  { pattern: /^packages\/ui\/crests\/crests\.svg$/, pack: 'game-icons', kind: 'crest-sprite', purpose: 'Wappenbibliothek (SVG-Sprite, 156 Symbole)' },
  { pattern: /^packages\/graphics\/models\/dungeon-[a-z]+\.glb$/, pack: 'cheriat-dungeon', kind: 'model', purpose: 'Prüfungsarena (Wand, Feuerschale)' },
  { pattern: /^packages\/graphics\/models\/[a-z0-9-]+\.glb$/, pack: 'zatamazer-voxel', kind: 'model', purpose: 'Truhen, Schlüssel, Krone, Münzen, Schätze' },
  { pattern: /^packages\/graphics\/models\/report\.json$/, pack: 'zatamazer-voxel', kind: 'report', purpose: 'Optimierungsbericht der Modell-Pipeline' },
  { pattern: /^packages\/graphics\/art\/[a-z]+\.png$/, pack: 'wolkenkrone-art', kind: 'image', purpose: 'Inselmotive je Reich, Himmel' },
  { pattern: /^packages\/audio\/sfx\/[a-z0-9-]+\.mp3$/, pack: 'fantasy-ui-sounds', kind: 'sfx', purpose: 'Soundeffekte (TV und Regie)' },
  { pattern: /^packages\/audio\/music\/[a-z]+\.mp3$/, pack: 'oga-music', kind: 'music', purpose: 'Musik je Show-Stimmung' },
  { pattern: /^public\/favicon\.svg$/, pack: 'nexus-brand', kind: 'favicon', purpose: 'Browser-Symbol' },
];
/** Verzeichnisse, in denen ausgelieferte Assets liegen (für Inventar und Test). */
export const ASSET_DIRS = ['packages/ui/sprites', 'packages/ui/crests', 'packages/graphics/models', 'packages/graphics/art', 'packages/audio/sfx', 'packages/audio/music', 'public'];
export const ASSET_EXTENSIONS = /\.(webp|png|jpe?g|svg|glb|gltf|mp3|ogg|wav|json)$/;

export interface AssetEntry { path: string; bytes: number; pack: PackId; kind: AssetKind; purpose: string }
export function classify(path: string): Omit<AssetEntry, 'bytes'> | undefined {
  const rule = RULES.find(item => item.pattern.test(path));
  return rule ? { path, pack: rule.pack, kind: rule.kind, purpose: rule.purpose } : undefined;
}

/** Alle registrierten Dateien (aus dem erzeugten Inventar). */
export const ASSETS: AssetEntry[] = (inventory as { path: string; bytes: number }[]).flatMap(item => {
  const entry = classify(item.path);
  return entry ? [{ ...entry, bytes: item.bytes }] : [];
});

export function packSummary() {
  return (Object.values(PACKS)).map(pack => {
    const files = ASSETS.filter(asset => asset.pack === pack.id);
    return { pack, files: files.length, bytes: files.reduce((sum, file) => sum + file.bytes, 0) };
  });
}

/** Abspann-Zeilen in fester Reihenfolge (nur Pakete mit Credit). */
export const CREDIT_ORDER: PackId[] = ['wolkenkrone-art', 'cinder-ui', 'zatamazer-voxel', 'game-icons', 'oga-music', 'cheriat-dungeon', 'fantasy-ui-sounds'];
export const credits = (): [string, string][] => CREDIT_ORDER.map(id => PACKS[id].credit).filter((line): line is [string, string] => !!line);
/** Pflicht- und erbetene Namensnennungen (Startseite). */
export const attributions = (): string[] => Object.values(PACKS).map(pack => pack.attribution).filter((line): line is string => !!line);
