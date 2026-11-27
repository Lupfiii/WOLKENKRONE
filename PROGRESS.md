# PROGRESS — WOLKENKRONE

Übergabedokument: Eine neue Agenten-Session soll hiermit nahtlos weiterarbeiten können. Neueste Einträge oben.

## Stand 27.11.2026 (Session „Master Development Directive“)

**Branch:** `claude/wonderful-allen-hu4qtw` (lokal 7 Commits über `0744110`). **Push blockiert** (siehe Blocker 1).

### Erledigt

| Phase | Ergebnis | Nachweis |
|---|---|---|
| 1 Analyse/Plan | Bestandsanalyse, MASTERPLAN v2 (14 Abschnitte, Beschlussänderungen), Asset-Beschaffung (Upload-RAR + MEGA-Ordner), ASSET_MANIFEST | `MASTERPLAN.md`, `ASSET_MANIFEST.md` |
| Assets | Reproduzierbare Pipeline: Cinder UI → 149 WebP-Sprites + Icon-Atlanten (1,3 MB); Voxel-Pack + Dungeon Kit → 36 Meshopt-GLB (3,2 MB); 8 SFX → MP3 (138 KB) | `tools/assets`, `packages/{ui/sprites,graphics/models,audio/sfx}` |
| 2 Firebase | Realtime Database + Auth (anonym/E-Mail), Allowlist `/admins`, Regeln (Generator), Host-Runtime mit atomaren Multi-Path-Writes, Undo, Automatik, Präsenz, Serverzeit, Raumcodes, QR | `packages/net`, `database.rules.json`, 8 Regeltests |
| 3 Spielablauf | Engine v2: 14 Phasen, Quiz/Buzzer/Schätzen/Live, Best of 3/5, Gleichstände, 4 Joker, Timer, Korrekturen; 3 Vorlagen (7 Reiche mit 24 Prüfungen) | `packages/core`, `packages/content`, 12 Unit-Tests |
| 4 UI | Designsystem auf Cinder UI; TV (alle Szenen), Regiepult, Controller, Startseite | `packages/ui`, `apps/*` |
| 5 Inszenierung | 3D-Höhepunkte (Truhen, Königstruhe, Krone + Schlüssel, Arena, Pokal, Schatzkammer), Partikel, Audio-Engine mit prozeduraler Musik | `packages/graphics`, `packages/audio` |
| 6 Qualität | E2E mit TV + Regie + 4 Spielern (+ Rauswurf), dynamische 3D-Auflösung, Wiederherstellung nach Reload | `tests/e2e/show.e2e.ts` |
| 7 CI/CD + Doku | Workflow (Lint, Typen, Unit, Regeln, Build, E2E, Pages, optional Regel-Deploy), README, Firebase-Setup, Show-Leitfaden, Architektur/Design/Daten/Tests | `.github/workflows/pages.yml`, `docs/` |

### Testergebnisse (in dieser Session tatsächlich ausgeführt, Linux x86_64, Node 22.23.5, Java 21)

* `npm run lint` ✅ · `npm run check` ✅ · `npm test` ✅ 12/12 · Regeltests ✅ 8/8 (Database-Emulator 4.11.2)
* E2E ✅ Profil „Sparsam“ 83 s; ✅ Profil „Kino“ (3D, Software-WebGL, TV 1280 px) 155 s; keine Konsolenfehler
* Produktionsbuild ✅ (Erstladung Controller ≈ 180 KB gzip; three.js 170 KB gzip nur TV/lazy)
* Szenengalerie (alle 19 TV-Szenen im Kino-Profil) visuell geprüft
* **Nicht ausgeführt:** GitHub-Actions-Lauf (Push blockiert), Live-Firebase (nicht eingerichtet), echte Geräte/Beamer/Safari/iOS, Audio-Hörprobe (Headless ohne Ton), Performance-Messung auf Intel-Mac

### Blocker (Stand jetzt)

1. **GitHub-Push 403:** „Claude doesn't have GitHub access to Lupfiii/WOLKENKRONE“. Lesen geht, Schreiben nicht. Abhilfe: GitHub unter https://claude.ai/connect-github neu verbinden und die Claude-GitHub-App für das Repository installieren; dann `git push -u origin claude/wonderful-allen-hu4qtw`.
2. **Firebase-Projekt nicht eingerichtet** (RTDB 404, Auth `CONFIGURATION_NOT_FOUND`): Schritte in `docs/FIREBASE_SETUP.md` (nur Projektinhaber).
3. **Pages-Deployment** erst nach Merge auf `main` (Umgebungsschutz `github-pages`) und mit Pages-Quelle „GitHub Actions“. Aktuell liefert `lupfiii.github.io/WOLKENKRONE/` „Site not found“.
4. **Lizenz Voxel-Pack:** nur Entwurf im Paket – Rechte bestätigen (`ASSET_MANIFEST.md` §6).

### Hinweise für die nächste Session

* Originalpakete liegen **nicht** im Repo. Zum Neuerzeugen in `assets-src/` ablegen (Struktur: `tools/assets/README.md`). Quellen: MEGA-Ordner des Auftraggebers (Umgebung „WOLKENKRONE“ erlaubt `g.api.mega.co.nz` + Speicherserver) und Upload `01_FREE_SAMPLE.rar`.
* Hinter einem HTTPS-Proxy schickt `firebase-tools` auch Loopback-Anfragen an den Proxy; `tools/dev/emulators.mjs` lädt dafür automatisch `tools/dev/loopback-no-proxy.cjs`.
* Der Database-Emulator wertet jeden `Authorization: Bearer …`-Header als Owner – Nutzer-Tokens bei REST-Tests per `?auth=` übergeben.
* Headless-Chromium ohne GPU rendert WebGL per Software: E2E standardmäßig im TV-Profil „Sparsam“ (`E2E_TV_QUALITY=cinema` für 3D, dann `E2E_TV_WIDTH=1280`).
* Playwright ist auf 1.63.0 gepinnt (passt zum vorinstallierten Chromium der Cloud-Umgebung); in CI installiert der Workflow den passenden Browser.

### Nächste Schritte

1. Blocker 1–3 lösen, Workflow-Lauf prüfen, veröffentlichte Seite testen.
2. Generalprobe nach `docs/TEST_PLAN.md`; Erkenntnisse hier eintragen.
3. Musik-Stems lizenzieren und in `packages/audio/music.ts` einbinden (Mood-Schnittstelle bleibt).
4. Show-Editor für Inseln/Fragen in der Regie-Oberfläche.

## Historie

* 27.11.2026 · v1-Prototyp (lokaler Socket.IO-Server, `0744110`) durch v2 (Firebase, GitHub Pages) abgelöst.
