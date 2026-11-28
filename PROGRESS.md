# PROGRESS — WOLKENKRONE

Übergabedokument: Eine neue Agenten-Session soll hiermit nahtlos weiterarbeiten können. Neueste Einträge oben. **Aktueller Arbeitsstand und nächste Schritte: `DEVELOPMENT_STATUS.md`.**

## Stand 27.11.2026, Abend (Session „Master Development Directive“, Fortsetzung)

**Veröffentlicht:** https://lupfiii.github.io/WOLKENKRONE/ (GitHub Pages über GitHub Actions, Workflow „CI & GitHub Pages“).
**Branches:** `claude/wonderful-allen-hu4qtw` und `main` per Fast-Forward auf demselben Stand (kein Force-Push, Historie erhalten).

### Erledigt

| Phase | Ergebnis | Nachweis |
|---|---|---|
| 1 Analyse/Plan | Bestandsanalyse, MASTERPLAN v2 (14 Abschnitte, Beschlussänderungen), Asset-Beschaffung (Upload-RAR + MEGA-Ordner), ASSET_MANIFEST | `MASTERPLAN.md`, `ASSET_MANIFEST.md` |
| Assets | Reproduzierbare Pipeline: Cinder UI → 149 WebP-Sprites + Icon-Atlanten (1,3 MB); Voxel-Pack + Dungeon Kit → 36 Meshopt-GLB (3,2 MB); 8 SFX → MP3 (138 KB) | `tools/assets`, `packages/{ui/sprites,graphics/models,audio/sfx}` |
| 2 Firebase | Realtime Database + Auth (anonym/E-Mail), Allowlist `/admins`, Regeln (Generator), Host-Runtime mit atomaren Multi-Path-Writes, Undo, Automatik, Präsenz, Serverzeit, Raumcodes, QR; Startprüfung findet die Datenbank-Region selbst und erklärt fehlende Einrichtung | `packages/net`, `database.rules.json`, 9 Regeltests |
| 3 Spielablauf | Engine v2: 14 Phasen, Quiz/Buzzer/Schätzen/Live/**Mehrheitsfrage**, Best of 3/5, Gleichstände, 4 Joker, Timer, Korrekturen; 3 Vorlagen (7 Reiche mit 24 Prüfungen) | `packages/core`, `packages/content`, 14 Unit-Tests |
| 4 UI | Designsystem auf Cinder UI; TV (alle Szenen + Regie-Einblendungen Zwischenstand/Karte/Logo, Layouts für 2–4 Teams), Regiepult (inkl. JSON-Sicherung), Controller, Startseite | `packages/ui`, `apps/*` |
| 5 Inszenierung | 3D-Höhepunkte (Truhen, Königstruhe, Krone + Schlüssel, Arena, Pokal, Schatzkammer), Partikel, Audio-Engine mit prozeduraler Musik | `packages/graphics`, `packages/audio` |
| 6 Qualität | E2E mit TV + Regie + 4 Spielern (+ Rauswurf), dynamische 3D-Auflösung, Wiederherstellung nach Reload | `tests/e2e/show.e2e.ts` |
| 7 CI/CD + Doku | Workflow grün auf `main` (Lint, Typen, Unit, Regeln, Build, E2E, Pages-Deployment), README, Firebase-Setup, Show-Leitfaden, Architektur/Design/Daten/Tests | `.github/workflows/pages.yml`, `docs/` |

### Testergebnisse (tatsächlich ausgeführt)

* Lokal (Linux x86_64, Node 22.23.5, Java 21): `npm run lint` ✅ · `npm run check` ✅ · `npm test` ✅ 14/14 · Regeltests ✅ 9/9 · E2E ✅ (≈ 92 s, inkl. Einblendung, JSON-Sicherung, Mehrheitsfrage) · Produktionsbuild unter dem Pages-Unterpfad `/WOLKENKRONE/` ✅ (keine fehlenden Dateien/Seitenfehler)
* GitHub Actions: Lauf 46074724735 auf `main` ✅ (alle Schritte inkl. E2E und Pages-Deployment)
* Live-Seite: alle Einstiegsseiten liefern 200, Weiterleitung `/tv/CODE` → `/tv/?room=CODE` funktioniert
* **Nicht ausgeführt:** echte Geräte/Beamer/Safari/iOS, Audio-Hörprobe, Intel-Mac-Messung, Live-Showdurchlauf gegen das echte Firebase-Projekt (Regeln dort noch nicht veröffentlicht, s. u.)

### Firebase-Projekt `nexus-8bddd` (Prüfung 27.11.2026, nur lesende Abfragen)

| Punkt | Stand |
|---|---|
| Authentication | ✅ eingerichtet; Anonym ✅, E-Mail/Passwort ✅ |
| Realtime Database | ✅ angelegt in europe-west1 |
| Sicherheitsregeln | ✅ WOLKENKRONE-Regeln veröffentlicht (geprüft: Wurzel, `rooms`, `admins`, `hosts` gesperrt; fremde Admin-Einträge unlesbar; Raumansicht nur angemeldet) – aber **ältere Fassung ohne `/ping`**: aktuelle `database.rules.json` erneut veröffentlichen (sonst je Seitenaufruf ein harmloser 401 in der Konsole) |
| Admin-Freischaltung | offen: nach Kontoanlage in der Regie `admins/<UID>: true` in der Datenbank setzen |
| Autorisierte Domains | `lupfiii.github.io` fehlt (nicht blockierend; empfohlen) |

Hinweis: Die Live-Tests haben wie jeder Besucher anonyme Anmeldungen erzeugt (TV-/Controller-Aufrufe); ein eigens angelegtes Prüfkonto für den Regeltest wurde direkt danach wieder gelöscht.

### Blocker

1. **Aktuelle Regeln erneut veröffentlichen** (Projektinhaber, 1 Minute): Konsole → Realtime Database → Regeln → `database.rules.json` (Stand `main`) einfügen → Veröffentlichen. Alternativ Repository-Secret `FIREBASE_SERVICE_ACCOUNT` hinterlegen, dann veröffentlicht der Workflow die Regeln bei jedem Push auf `main`.
2. **Regie freischalten:** Konto unter `…/admin/` anlegen, UID kopieren, in der Datenbank `admins/<UID>` = `true` setzen.
3. **Lizenz Voxel-Pack:** nur Entwurf im Paket – Rechte bestätigen (`ASSET_MANIFEST.md` §6).

### Hinweise für die nächste Session

* Originalpakete liegen **nicht** im Repo. Zum Neuerzeugen in `assets-src/` ablegen (Struktur: `tools/assets/README.md`). Quellen: MEGA-Ordner des Auftraggebers (Umgebung „WOLKENKRONE“ erlaubt `g.api.mega.co.nz` + Speicherserver) und Upload `01_FREE_SAMPLE.rar`.
* Hinter einem HTTPS-Proxy schickt `firebase-tools` auch Loopback-Anfragen an den Proxy; `tools/dev/emulators.mjs` lädt dafür automatisch `tools/dev/loopback-no-proxy.cjs`.
* Der Database-Emulator wertet jeden `Authorization: Bearer …`-Header als Owner – Nutzer-Tokens bei REST-Tests per `?auth=` übergeben.
* Headless-Chromium ohne GPU rendert WebGL per Software: E2E standardmäßig im TV-Profil „Sparsam“ (`E2E_TV_QUALITY=cinema` für 3D, dann `E2E_TV_WIDTH=1280`).
* Playwright ist auf 1.63.0 gepinnt (passt zum vorinstallierten Chromium der Cloud-Umgebung); in CI installiert der Workflow den passenden Browser.
* Die GitHub-API-Pfade `pages` und `environments` sind über den Sitzungs-Proxy gesperrt; Pages-Status über die Workflow-Läufe und die Live-URL prüfen.

### Nächste Schritte

1. Regeln veröffentlichen, Regie-Konto freischalten, Generalprobe nach `docs/TEST_PLAN.md` auf der Live-Seite.
2. Spielstand aus JSON-Sicherung wiederherstellen (Gegenstück zur vorhandenen Sicherung).
3. Musik-Stems/Sprecher lizenzieren und in `packages/audio/music.ts` einbinden.
4. Offene Produktentscheidung: Gebietswahl durch Spieler (ändert die feste Inselreihenfolge).

## Historie

* 27.11.2026 · Erstes Pages-Deployment (`814e8e9`), danach Mehrheitsfrage, Regie-Einblendungen, JSON-Sicherung, Firebase-Startprüfung.
* 27.11.2026 · v1-Prototyp (lokaler Socket.IO-Server, `0744110`) durch v2 (Firebase, GitHub Pages) abgelöst.
