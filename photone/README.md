# PHOTONE – Spiel das Licht der Musik

Ein eigenständiges Mobile-Rhythmusspiel für das iPhone (installierbare PWA): Lichtkapseln fallen auf drei Spuren
einer perspektivischen Lichtbahn – **tippen, halten und wischen** im Takt eigens produzierter Musik.
Spielmechanisch orientiert am Genre der Drei-Spur-Rhythmusspiele (Vorbild: „Beatstar“), vollständig eigenständig
umgesetzt: Code, Grafik, Musik, Klangeffekte, Icons und Name sind Eigenentwicklungen.

| | |
|---|---|
| **Songs** | 13 Eigenkompositionen in 13 Genres (House, Techno, EDM, Trance, Hardstyle, Synth-Pop, Rock, Synthwave, Nu-Disco, Drum & Bass, Future Bass, Chiptune, Lo-Fi), je 2:20–2:50 min, CC0 |
| **Gameplay** | 3 Spuren · Tap / Hold / Swipe / Hold+Swipe / Akkorde · PERFECT+ / PERFECT / GOOD / MISS · Combo · Multiplikator · PHOTON RUSH · Leben · 5 Sterne · Badges (FC/AP/PRISM) |
| **Modi** | Karriere mit Freischaltungen · Flow-Modus (dynamische Schwierigkeit) · Training (50–100 % Tempo, Abschnitte, No-Fail, Demo) · interaktives Tutorial |
| **Meta** | Profil, Level/XP, 30 Erfolge, Rekorde, Favoriten, Statistiken, Verlauf, Kalibrierung (Audio + Bild), Einstellungen |
| **Editor** | Eigene Audiodateien importieren, BPM/Beat automatisch erkennen, Beatmaps generieren und von Hand bearbeiten, testen, als Paket exportieren/importieren |
| **Technik** | Vite 6 · Preact 10 · TypeScript strict · Canvas 2D + WebGL · Web Audio · Service Worker · IndexedDB |

## Sofort spielen

* **Vorschau-Link (privat, claude.ai):** https://claude.ai/artifact/WbMy1T13xJ66MqEWVaDgtv – läuft im Browser, aber ohne
  Service Worker/Offline-Modus und ohne „Zum Home-Bildschirm“ als eigene App.
* **Vollwertige PWA (nach Merge nach `main`):** `https://lupfiii.github.io/WOLKENKRONE/photone/` – der Workflow „CI & GitHub Pages“
  baut und veröffentlicht PHOTONE dort automatisch.

## Auf dem iPhone installieren

1. Die Spiel-URL in **Safari** öffnen (nach dem Deployment: `https://lupfiii.github.io/WOLKENKRONE/photone/`).
2. Unten auf **Teilen** (Quadrat mit Pfeil) tippen → **„Zum Home-Bildschirm“** → **Hinzufügen**.
3. PHOTONE über das neue Icon starten – es läuft im Vollbild (Standalone, Hochformat) ohne Safari-Leisten.
4. Beim ersten Start „Tippen zum Starten“ (iOS gibt Audio erst nach einer Berührung frei).
5. Empfohlen: **Tutorial** (2 Minuten) und **Kalibrierung** mit den Kopfhörern, mit denen du spielst.
6. Für Spielen ohne Internet: *Einstellungen → Daten → Alle Songs offline speichern* (≈ 50 MB).

Hinweise: Der Stummschalter muss nicht deaktiviert werden (ab iOS 17 wird die Audio-Session auf „playback“ gestellt;
für ältere Versionen ist ein Fallback eingebaut). Bluetooth-Kopfhörer haben hohe Latenz (150–250 ms) – unbedingt kalibrieren.
Für 120-Hz-Darstellung muss in iOS unter *Einstellungen → Apps → Safari → Erweitert → Feature Flags* „Prefer Page Rendering
Updates near 60fps“ deaktiviert werden; das Timing ist davon unabhängig (siehe unten).

## Entwicklung

```bash
cd photone
npm install
npm run dev          # http://localhost:5180 (im LAN erreichbar)
npm test             # Unit-Tests (vitest)
npm run lint         # ESLint
npm run build        # Typprüfung + Produktionsbuild + Service Worker -> dist/
npm run e2e          # E2E-Suite gegen dist/ (Playwright/Chromium, iPhone-Emulation)
npm run music [id]   # Songs aus tools/music/songs/*.ts synthetisieren (MP3 + Ereignisse)
npm run charts [id]  # Beatmaps aus den Kompositionsdaten erzeugen
npm run qa [id]      # Beatmap-QA gegen das kodierte Audio
npm run icons        # App-Icons und iOS-Startbilder rendern
```

## Architektur (Kurzfassung)

```
src/core      Regeln & Daten (DOM-frei, getestet): Songformat v1 + Validierung, Tempo-Map, GameSession,
              Chart-Generator, Fortschritt/Erfolge, Einstellungen
src/analysis  FFT, Onset-Erkennung, Tempo- und Beat-Phasen-Schätzung (Editor + QA)
src/audio     AudioContext/iOS-Freischaltung, SongPlayer (Audio-Uhr), Vorschau, SFX-Synthese
src/game      GameController (Schleife), Renderer (Canvas), Hintergrund (WebGL), Touch-Eingabe
src/ui        Preact-Oberfläche, Designsystem, Bildschirme
src/data      Spielstand (localStorage + Backup), Katalog, IndexedDB (eigene Songs)
src/editor    Song- & Beatmap-Editor
tools/music   Eigene Synthese-Engine + Song-Kompositionen (Offline-Rendering)
tools/charts  Chart-Erzeugung und QA      tools/pwa  Icons, Service Worker      tools/e2e  E2E-Suite
```

**Version 2.0:** Analyse-/Beatmap-Engine, Import, Sync und Qualitätskontrolle: [docs/ENGINE2.md](docs/ENGINE2.md)

Details: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) · Format: [docs/BEATMAP_FORMAT.md](docs/BEATMAP_FORMAT.md) ·
Recherche & Entscheidungen: [docs/RESEARCH.md](docs/RESEARCH.md) · Tests: [docs/TESTING.md](docs/TESTING.md) ·
Lizenzen: [ASSETS.md](ASSETS.md) · Songproduktion: [tools/music/README.md](tools/music/README.md)

### Timing in einem Satz

Die Zeitreferenz ist die **Audio-Hardware-Uhr** (`AudioContext.getOutputTimestamp`), nicht die Bildrate: Jeder Touch
wird mit seinem eigenen Zeitstempel (`event.timeStamp`) auf die hörbare Songzeit abgebildet und sofort bewertet –
die Bewertung ist daher bei 30, 60 oder 120 fps identisch.

## Nicht auf einem echten iPhone getestet

Die Entwicklung erfolgte in einer Linux-Cloud-Umgebung ohne iOS-Gerät. **Alle Funktionen wurden ausschließlich in
Chromium (Playwright, iPhone-13-Emulation) und per Unit-Tests geprüft.** Ausdrücklich nicht auf echter Hardware/Safari verifiziert:

- Audio-Wiedergabe in iOS Safari/WebKit: Freischaltung per Geste, `navigator.audioSession`, Stummschalter-Verhalten, Unterbrechungen (Anrufe, Siri, App-Wechsel) und das Fortsetzen danach
- Tatsächliche Audio- und Touch-Latenz, MP3-Decoder-Versatz in WebKit (wird zur Laufzeit per Klick-Probe gemessen), Genauigkeit von `getOutputTimestamp` in Safari
- Installation als Home-Bildschirm-App, Startbildschirme, Safe-Area-Layout (Notch/Dynamic Island), Standalone-Vollbild
- Bildrate und Wärmeentwicklung auf echter GPU (inkl. 120 Hz ProMotion), Speicherverbrauch unter iOS
- Service-Worker-/Offline-Verhalten und Speicherquoten in iOS, IndexedDB-Persistenz nach längerer Nichtnutzung
- Dateiimport (Bibliothek „Eigenen Song importieren“ und Editor) über die iOS-Dateien-App, Dekodierung von M4A/AAC/WAV in WebKit, Analysedauer auf dem iPhone
- Display-Latenzkompensation und automatische Nachkalibrierung mit echter Touch-/Bluetooth-Latenz
- Musikalisches Spielgefühl der Engine-2.0-Beatmaps (nur messtechnisch geprüft)
- Haptik (iOS Safari bietet keine Vibrations-API; daher bewusst nicht umgesetzt)
