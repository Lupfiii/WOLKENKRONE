// Versions- und Changelog-System. Neue Versionen oben ergänzen; die Versionsnummer muss package.json entsprechen.

export interface ReleaseNote {
  version: string;
  date: string; // JJJJ-MM-TT
  title: string;
  highlights: { emoji: string; title: string; text: string }[];
  features: string[];
  improvements: string[];
  fixes: string[];
}

export const CHANGELOG: ReleaseNote[] = [
  {
    version: '1.0.0',
    date: '2026-12-02',
    title: 'Willkommen bei FOOD DUO',
    highlights: [
      { emoji: '🙈', title: 'Blind Rating', text: 'Bewertet unabhängig – die Punkte des anderen bleiben serverseitig verborgen, bis ihr beide abgegeben habt.' },
      { emoji: '🎰', title: 'Food Roulette', text: 'Budget, Zeit und Kategorie wählen – das Rad entscheidet, was als Nächstes auf den Tisch kommt.' },
      { emoji: '🎞️', title: 'Food Wrapped', text: 'Monats- und Jahresrückblicke als Story-Karten, exportierbar als Bild.' },
    ],
    features: [
      'Gemeinsamer Duo-Bereich mit Einladungscode und -link',
      'Mehrstufiger Eintrag mit Fotos, Rezept, Kosten pro Portion und Erinnerungen',
      'Gewichtetes Duo-Bewertungssystem mit animierter Enthüllung',
      'Bibliothek mit Raster-, Listen-, Kalender- und Timeline-Ansicht',
      'Rankings mit Siegerpodest, Bucketlist, Einkaufsliste, Erfolge und Challenges',
      'Statistiken, teilbare Bewertungskarten im Story-Format, Datenexport und Wiederherstellung',
    ],
    improvements: ['Offline-Nutzung mit automatischer Synchronisierung', 'Hell- und Dunkelmodus, iOS-Safe-Areas, haptisches Feedback'],
    fixes: [],
  },
];

export function compareVersions(a: string, b: string): number {
  const pa = a.split('.').map(n => parseInt(n, 10) || 0);
  const pb = b.split('.').map(n => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d) return d;
  }
  return 0;
}

/**
 * Welche Release-Notes soll ein Benutzer sehen? Alle Versionen nach `lastSeen` bis einschließlich `current`.
 * Neue Benutzer (lastSeen = null) sehen nichts – sie bekommen das Onboarding.
 */
export function unseenReleases(lastSeen: string | null, current: string, log: ReleaseNote[] = CHANGELOG): ReleaseNote[] {
  if (lastSeen == null) return [];
  return log.filter(r => compareVersions(r.version, lastSeen) > 0 && compareVersions(r.version, current) <= 0);
}
