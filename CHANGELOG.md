# CHANGELOG — WOLKENKRONE

Format: neueste Einträge oben. Versionen folgen `package.json`.

## 2.0.0 – fortlaufend (27.–28.11.2026)

### 28.11.2026
- **Team-Icons:** Teamfotos aus Galerie/Kamera mit Zuschnitt, Kompression (≤ 512 px, ≤ 150 KB), animiertem Rahmen, Echtzeit-Sync über die Realtime Database und Berechtigungsregeln; überall im Spiel sichtbar.
- **Eigenes Spiel (Custom Game Mode):** universeller Spielmodus für beliebige externe/physische Spiele – Spiele-Studio mit Assistent, 12 Vorlagen, Zuweisung zu Inseln, Regiepanel, TV-Ansichten (inkl. externer Bildschirm), Smartphone-Begleiter, manuelle Joker, begrenztes Stechen.
- **Fragendatenbank: Ziel erreicht** – 1.004 automatisch quellgeprüfte Fragen in 20 Kategorien.
- **Fragendatenbank:** +225 weitere quellgeprüfte Fragen (Sport, Essen, Kunst, Mythologie, Sprache, Logik, Kurioses, Feste, Bauwerke, Allgemeinwissen) – jetzt 915.
- **Fragendatenbank:** +264 neue, quellgeprüfte Fragen (Geografie, Geschichte, Natur, Weltraum, Wissenschaft, Körper, Technik, Gaming, Film, Musik) – jetzt 690.
- **Game Feel:** hochzählende Punkte (TV, Smartphone), Joker-Inszenierung auf dem Smartphone.
- **Spielstand wiederherstellen:** JSON-Sicherung in den Raum einspielen (geprüft, angehalten, Timer eingefroren).
- **Asset-Registry:** zentrale Lizenz-/Dateiübersicht mit Test, Regie-Tab „Assets“, Abspann und Startseite aus der Registry.
- **Cinematic-Timeline:** Kamera, Farbkorrektur, Letterbox, Blitz, Partikel und Musik-Schwellen je Szene; Regie kann Kinosequenzen anhalten, fortsetzen, überspringen und wiederholen. Behoben: Intro-Logo blendete live nicht ein.
- **Ablauf-Editor (Creator Engine):** Knotenformat `wolkenkrone-flow`, Drag-and-Drop-Editor, verlustfreier Export/Reimport, neue Beispielshow „Sternenfahrt“.
- **Insel-Studio:** visueller Welteneditor (Karte mit Ziehen, Inspektor, Prüfungs- und Frageneditor, Rückgängig/Wiederholen, Live-Prüfung, TV-Vorschau, Entwurf/Veröffentlichen) und prozeduraler Weltengenerator mit Seed.
- **Musik:** 8 lizenzgeprüfte CC0-Titel (OpenGameArt) je Show-Stimmung, Crossfade, prozeduraler Fallback, neue Stimmung „Intro“.
- **Wappenbibliothek:** 156 neue Symbole (game-icons.net, CC BY 3.0) – insgesamt 203 Wappen, gruppiert und durchsuchbar.
- **Fragendatenbank** mit 426 automatisch quellgeprüften Fragen in 20 Kategorien, **Fragenmanager** (Suche, Filter, Editor, Testmodus, Import/Export JSON/CSV, Dubletten) und Befüllen von Shows aus der Datenbank. Neue Regel `hosts/{uid}/questions`.
- **Team-Gestaltung:** 47 Symbole × 4 Schildformen, Zweitfarbe, Motto, Live-Vorschau, Farbprüfung. Fix: Show-Editor verlor ungespeicherte Änderungen bei jedem Spielstand-Update.
- **Joker-Inszenierung** auf dem TV: eigene Farbe, Effektebene, Partikel und Klangfolge je Joker, Effekttext aus der Joker-Definition.
- **Audio:** Rückmeldetöne auf Smartphones (abschaltbar), Doppelauslöse-Schutz und Stimmenlimit im TV, Ticks in der kritischen Zeitphase, Beitrittsklang. Regie-Hauptaktion als feste Leiste.
- **Globale Regie-Benachrichtigungen** mit Prioritäten, Deduplizierung, Gruppierung, Aktionen direkt in der Meldung (Joker, Buzzer, Antworten, Zeitablauf, Stechen) und Verlauf.
- **Stechen begrenzt** (Engine): `rules.maxTiebreaks` (Standard 3), Zähler je Insel/Gesamtentscheidung, danach Pflicht zur Regieentscheidung; keine Endlosschleife, keine doppelte Eroberung. Statusanzeige in Regie, TV und Smartphone; einstellbar im Show-Editor.
- TV-Layouts für 3–4 Teams (Lobby, Teamvorstellung, Punkteleiste, Auflösung).
- Statusdokumente `DEVELOPMENT_STATUS.md`, `CHANGELOG.md`, `KNOWN_ISSUES.md`.

### 27.11.2026
- Erstes GitHub-Pages-Deployment über GitHub Actions.
- Prüfungstyp **Mehrheitsfrage** (`vote`).
- Firebase-Startprüfung: Datenbankregion automatisch, Einrichtungsanleitung bei fehlender Datenbank bzw. unveröffentlichten Regeln; öffentlich lesbarer, leerer Knoten `/ping`.
- Regie: Szenen-Einblendungen (Zwischenstand, Weltkarte, Logo), Spielstand als JSON sichern.
- v2-Grundsystem: Firebase Realtime Database + Auth, host-autoritative Engine, TV/Regie/Controller, Asset-Pipeline, 3D-Höhepunkte, prozedurale Audio-Engine, Tests und CI (Details: `PROGRESS.md`).

## 1.x
- Prototyp mit lokalem Socket.IO-Server (abgelöst, Commit `0744110`).
