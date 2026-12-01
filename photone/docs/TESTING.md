# Tests und Ergebnisse

Alle Angaben stammen aus tatsächlich ausgeführten Läufen in der Entwicklungsumgebung (Linux x86_64, Node 22.23.5,
Chromium über Playwright 1.63 mit iPhone-13-Emulation, Software-Rendering ohne GPU). **Kein Test lief auf einem
echten iPhone/Safari** – siehe README.

## 1. Unit-Tests (`npm test`, vitest)

| Datei | Inhalt |
|---|---|
| `tests/session.test.ts` | Tempo-Map, Zeitfenster, Sterne, Validierung, Taps (Ghost-Taps, Doppel-Taps, falsche Spur), Misses/Leben/Scheitern, No-Fail, Regeneration, Multiplikator (GOOD/MISS), PHOTON RUSH, Holds (Abschluss, Bruch, Toleranz, Hold-Swipe, Pause), Swipes (Richtung, Nachbarspur, Flick-Kompensation), Höchstpunktzahl = Autoplay, Gleichstände |
| `tests/analysis.test.ts` | Onset-Genauigkeit (< 6 ms, zwei Fenstergrößen), Tempo 90/124/128/150/174 BPM, Beat-Phase |
| `tests/progression.test.ts` | Levelkurve, Rekorde/Neuer Rekord/Gleichstand, Training zählt nicht, Erfolge nur einmal, Freischaltregeln, Migration kaputter/bösartiger Spielstände, Import-Validierung, Einstellungsgrenzen, Daten- und Spielbarkeits-Invarianten aller 13 Songs × 4 Charts (max. 2 Finger, keine Note in gehaltener Spur, Monotonie der Notenzahl) |
| `tests/editor.test.ts` | Editor: Paket-Export/-Import (Round-Trip), ID-Erzeugung, Autochart aus Onsets, Abschnittsenergie |

## 2. Beatmap-QA (`npm run qa`) – gegen das kodierte MP3

Jede Note wird mit den per Spektralfluss erkannten Onsets im **dekodierten MP3** verglichen; zusätzlich Tempo-Erkennung
und Spielbarkeitsregeln. Ergebnis (Anteil Noten ≤ 20 ms an einem Onset, Leicht/Normal/Schwer/Extrem):

| Song | Genre | BPM (erkannt) | ≤ 20 ms | Noten/s (Extrem) |
|---|---|---|---|---|
| Disco Prism | Nu-Disco | 118 (118) | 100/100/100/100 % | 3,6 |
| Gravity Bloom | Future Bass | 150 (150) | 100/100/100/97 % | 4,3 |
| Iron Pulse | Techno | 130 (130) | 100/100/100/99 % | 3,8 |
| Liquid Velocity | Drum & Bass | 174 (174) | 100/100/100/99 % | 5,0 |
| Neon Skyline | Synthwave | 104 (104) | 100/100/100/98 % | 2,8 |
| Paper Hearts | Synth-Pop | 116 (116) | 100/100/100/100 % | 3,4 |
| Pixel Comet | Chiptune | 160 (160) | 100/100/100/100 % | 4,8 |
| Rainy Window | Lo-Fi Hip-Hop | 84 (84) | 96/98/98/95 % | 2,1 |
| Skyfire | EDM | 128 (128) | 100/100/100/99 % | 3,8 |
| Starlight Cathedral | Trance | 138 (138) | 100/100/100/97 % | 4,1 |
| Overdrive Avenue | Rock | 150 (150) | 99/100/98/94 % | 4,8 |
| Titan Protocol | Hardstyle | 150 (150) | 100/100/100/99 % | 4,5 |
| Velvet Circuit | House | 124 (124) | 95/97/96/97 % | 3,4 |

Median-Abstand Note↔Onset: +3 bis +5 ms. Keine Spielbarkeitsfehler. Bericht: `tools/charts/qa-report.json`.
Die restlichen Prozent sind Noten auf weichen Einsätzen (Pads, Vocal-Bindungen) ohne scharfen Transienten.

## 3. Editor-Analyse an bekannten Songs (`npx tsx tools/charts/downbeat-eval.ts`)

Tempo-Erkennung: 13/13 exakt (bei 44,1 kHz; bei 22 kHz Abtastrate wurden 2 schnelle Songs halbiert erkannt – der Editor
bietet dafür ×2/÷2). Takt-Eins (Akkordwechsel- und Energie-Novelty auf Beat- und Taktebene): **9/13 korrekt**
(vorher 2/13); Fehler liegen auf Halb-/Viertel-Takt-Verschiebungen und sind im Editor mit „Schlag verschieben“ korrigierbar.

## 4. E2E (`npm run build && npm run e2e`)

Siehe Abschnitt „Letzter Lauf“ unten. Szenarien:

1. Start, Audio-Freischaltung per Tipp, Katalog (13 Songs)
2. Navigation aller Bildschirme mit Screenshots (`.e2e/*.png`)
3. Komplettes Lied mit **Touch-Bot**: echte `PointerEvent`s, zeitgenau gegen die Audio-Uhr ausgelöst (Taps, Holds, Swipes, Hold-Swipes)
4. Pause-Knopf → Pause → Fortsetzen mit Countdown; simulierte Hintergrund-Unterbrechung (`visibilitychange`) → Auto-Pause → Fortsetzen
5. Scheitern bei 0 Leben (keine Eingaben)
6. Persistenz: Neuladen, Spielstand bleibt erhalten
7. Langzeit: 4 Songs hintereinander (Autoplay, 2× Tempo) mit JS-Heap-Messung nach erzwungener GC
8. Offline-Start über den Service Worker

### Letzter Lauf

30.11.2026, Produktionsbuild, `npm run e2e` – **8/8 bestanden, 0 Konsolenfehler**:

| Schritt | Ergebnis |
|---|---|
| Start & Titel | 13 Songs geladen |
| Navigation | 11 Bildschirme erreicht und fotografiert |
| Touch-Bot, Rainy Window (Normal, Originaltempo) | Genauigkeit 99,8 %, 5 Sterne; Ø Versatz +8,5 ms bei gemessenem Bot-Verzug von 9,4 ms (die Bewertung entspricht also exakt der tatsächlichen Eingabezeit) |
| Pause / Countdown / Hintergrund-Unterbrechung | Auto-Pause und Fortsetzen korrekt, Lied beendet mit 99,6 % |
| Scheitern | „GESCHEITERT“ bei 0 Leben, kein Rekord |
| Persistenz | Spielstand nach Neuladen identisch |
| Langzeit (4 Songs, 2× Tempo) | JS-Heap nach GC 7,7 → 8,0 → 8,1 → 8,2 → 8,4 MB (kein Leck; Zuwachs = Verlauf/Statistik) |
| Offline-Start | App, Katalog und Songdaten aus dem Service-Worker-Cache |

Hinweis: Headless-Chromium rendert ohne GPU (Software); Bildraten aus diesen Läufen sind nicht aussagekräftig für das iPhone.

## Update-System (v2.1.0)

* `tests/changelog.test.ts`: Changelog gültig (SemVer absteigend, Datum, nicht leer), `package.json` = neueste Version,
  Vergleichslogik, v2.0.0 vollständig hinterlegt – läuft in jedem `npm test` und in der CI.
* E2E: „Was ist neu?“ erscheint nach Versionswechsel genau einmal (danach nicht erneut); Update-Historie erreichbar;
  **echtes Service-Worker-Update während eines laufenden Songs** wird geladen, aber erst nach Verlassen des Songs
  aktiviert (Seite lädt dann einmal neu, Spielstand bleibt erhalten). Letzter Lauf: 9/9 Schritte bestanden.
