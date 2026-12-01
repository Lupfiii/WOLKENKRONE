# PHOTONE – Arbeitsregeln (gelten zusätzlich zur Root-AGENTS.md)

## Dauerhafte Regel: Version & Patch Notes bei JEDER Weiterentwicklung

1. **Version erhöhen** nach Semantic Versioning (MAJOR = große Umbauten/Inkompatibilitäten, MINOR = neue Funktionen,
   PATCH = reine Fehlerbehebungen/Feinschliff) – in `package.json` **und** als neuer oberster Eintrag in `changelog.json`.
2. **Patch Notes** in `changelog.json` ergänzen: Deutsch, verständlich, aus Sicht der Spieler:innen, nur tatsächlich
   umgesetzte Änderungen. Felder: `version`, `name`, `date` (JJJJ-MM-TT), `summary`, `highlights` (1–3, mit Icon-Namen aus
   `src/ui/icons.tsx`), `sections` (`features`, `gameplay`, `songs`, `graphics`, `performance`, `editor`, `fixes`),
   optional `preview` (`engine`, `updates`).
3. `npx vitest run` muss grün sein – `tests/changelog.test.ts` prüft Gültigkeit und Übereinstimmung von
   `package.json` und Changelog (läuft auch in der CI).
4. Das „Was ist neu?“-Fenster erscheint automatisch einmal je neuer Version; dafür ist nichts weiter zu tun.
5. Updates dürfen Spielstand (`localStorage photone.save`), eigene Songs (IndexedDB `photone`) und Einstellungen nie
   verändern; Formatänderungen nur mit Migration (`migrateProfile`, `sanitizeSettings`, `validateSongFile`).

Weitere Hinweise: `PROGRESS.md` (Übergabe), `docs/` (Architektur, Engine 2.0, Tests).
