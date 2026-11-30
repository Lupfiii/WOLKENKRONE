# Assets, Herkunft und Lizenzen

| Asset | Herkunft | Lizenz |
|---|---|---|
| 13 Songs (`public/songs/*/audio.mp3`, `preview.mp3`) | Eigenkomposition, per Code synthetisiert mit der eigenen Engine in `tools/music` (keine Samples, keine Fremdaufnahmen). Künstlernamen sind fiktive Projektnamen. Quellen: `tools/music/songs/*.ts` | CC0 1.0 |
| Beatmaps (`song.json`) | Automatisch aus den Kompositionsdaten erzeugt (`tools/charts`) | CC0 1.0 |
| Sync-Probe (`public/audio/sync-probe.mp3`) | Eigenes Klicksignal | CC0 1.0 |
| Klangeffekte (UI, Treffer, Countdown, Metronom) | Zur Laufzeit synthetisiert (`src/audio/sfx.ts`) | Eigenentwicklung |
| App-Icon, Startbildschirme (`public/icons`) | Eigene SVG-Gestaltung, gerendert mit `tools/pwa/icons.mjs` | Eigenentwicklung |
| Icons in der Oberfläche (`src/ui/icons.tsx`) | Selbst gezeichnete SVG-Pfade | Eigenentwicklung |
| Animierte Cover, Hintergrund-Shader, Noten-Sprites | Prozedural/eigener Code | Eigenentwicklung |
| Schrift „Unbounded“ (variabel) | Google Fonts via `@fontsource-variable/unbounded` 5.3.0 | SIL Open Font License 1.1 |
| Schrift „Outfit“ (variabel) | Google Fonts via `@fontsource-variable/outfit` 5.3.0 | SIL Open Font License 1.1 |
| Preact 10.29.8 | npm | MIT |
| fflate 0.8.2 | npm | MIT |

Entwicklungswerkzeuge (nicht ausgeliefert): Vite, TypeScript, Vitest, ESLint, typescript-eslint, Playwright, tsx – jeweils
MIT/Apache-2.0. ffmpeg (System-Tool) wird nur offline zum MP3-Kodieren genutzt.

Keine geschützten Grafiken, Namen, Musik oder Markenbestandteile von „Beatstar“ oder Space Ape Games wurden verwendet.
Vom Nutzer im Editor importierte Musik bleibt lokal auf dem Gerät; die Rechte daran liegen beim Nutzer.
