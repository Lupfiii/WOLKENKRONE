# PHOTONE – Fortschritt & Übergabe

Neueste Einträge oben. Ziel: Eine neue Session kann hiermit nahtlos weiterarbeiten.

## Stand 01.12.2026 – v2.1.0

* v2.0.0 „Music Engine & Rhythm Gameplay 2.0“ (siehe `docs/ENGINE2.md`) und v2.1.0 Update-System umgesetzt.
* **Dauerregel:** Bei jeder Änderung Version + `changelog.json` pflegen (siehe `AGENTS.md`, erzwungen durch `tests/changelog.test.ts`).
* Offen: echte CC-Songs mit Gesang (Download in der Sitzung blockiert, Freigabe nötig), Merge nach `main` für GitHub Pages, iPhone-Test.

## Stand 30.11.2026 (Session „Autonomous Game Development – Rhythm Game“)

Branch: `claude/rhythm-game-autonomous-lhd34f` (Repo `Lupfiii/WOLKENKRONE`, Projektordner `photone/`).
Das bestehende WOLKENKRONE-Projekt wurde nicht verändert – Ausnahmen: ein zusätzlicher Build-Schritt im
Pages-Workflow (`.github/workflows/pages.yml`, liefert PHOTONE unter `/WOLKENKRONE/photone/` aus).

### Erledigt (Phasen 1–12)

| Phase | Ergebnis |
|---|---|
| Recherche & Analyse | `docs/RESEARCH.md` (Beatstar-Mechaniken, iOS-Audio/120 Hz/PWA, Musik-Lizenzierung, BPM/Onset) |
| Architektur | `docs/ARCHITECTURE.md`, Song-/Chartformat v1 (`docs/BEATMAP_FORMAT.md`) |
| Gameplay-Engine | `src/core` – GameSession (Tap/Hold/Swipe/Hold-Swipe/Akkorde, PERFECT+/PERFECT/GOOD/MISS, Combo, Multiplikator, PHOTON RUSH, Leben, Sterne, Autoplay, Höchstpunkt-Simulation) |
| Audio-Engine | `src/audio` – iOS-Freischaltung, audioSession, Unterbrechungen, Audio-Uhr, Decoder-Probe, SFX, Vorschauen |
| Assets | 13 eigene Songs (`tools/music`), Icons/Startbilder, Schriften (OFL) – `ASSETS.md` |
| UI/UX | 15 Bildschirme, Designsystem, animierte Cover, WebGL-Hintergrund, Kino-Intro, animierte Ergebnisse |
| Content | 13 Songs × 4 Schwierigkeiten, 30 Erfolge, Tutorial (6 Lektionen), Flow-Modus |
| Editor | `src/editor`, `src/ui/screens/editor.tsx` (Import, BPM/Beat-Erkennung, Autochart, Timeline-Bearbeitung, Test, Paket-Export/-Import) |
| Tests | Unit (vitest), Chart-QA gegen MP3, E2E (Playwright, Bot-Gameplay, Pause/Hintergrund, Langzeit/Speicher, Offline) – `docs/TESTING.md` |
| Build/Deploy | `npm run build` → `dist/` (Service Worker), Workflow-Schritt für GitHub Pages |

### Vorschau

Privater HTTPS-Vorschau-Link (claude.ai-Artefakt, ohne Service Worker): https://claude.ai/artifact/WbMy1T13xJ66MqEWVaDgtv
(aktualisieren: `npm run build && node tools/pwa/artifact.mjs`, dann `dist/artifact.html` mit den Dateien aus `dist/artifact-files.json` erneut veröffentlichen).

### Offen / nächste Schritte

1. **Deployment:** Merge des Branches nach `main` (oder Freigabe dafür) → GitHub Actions veröffentlicht unter
   `https://lupfiii.github.io/WOLKENKRONE/photone/`.
2. **Test auf echtem iPhone** (siehe README, Abschnitt „Nicht auf einem echten iPhone getestet“): Audio-Latenz, Kalibrierung,
   Unterbrechungen, Installation, 120 Hz, Editor-Dateiimport.
3. Optional: Hörprobe aller Songs durch einen Menschen (Mixe wurden nur messtechnisch/spektral geprüft).

### Hinweise

* Songs neu rendern: `npm run music -- <id>` (deterministisch), danach `npm run charts` und `npm run qa`.
  Gerenderte MP3s sind eingecheckt (≈ 49 MB); nur bei echten Änderungen neu einchecken.
* `photone/eslint.config.js` lädt typescript-eslint über das „raw plugin“ – sonst bricht der Root-Lint von WOLKENKRONE.
* Test-Hooks: `window.__photone` (Store/Navigation) und `window.__photoneGame` (laufendes Spiel) für die E2E-Suite.
