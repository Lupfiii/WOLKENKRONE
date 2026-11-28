# ASSET_MANIFEST — WOLKENKRONE

Stand: 27.11.2026. Alle eingecheckten Assets sind **optimierte Laufzeit-Ableitungen**. Die Originalpakete liegen nur lokal in `assets-src/` (per `.gitignore` ausgeschlossen) und werden mit `npm run assets` (Skripte in `tools/assets/`) neu erzeugt. Keine kritische Spielfunktion hängt von einem Asset ab: Für jede Szene existiert ein 2D-/prozeduraler Fallback.

## 1. Pakete, Herkunft und Lizenz

| Paket | Herkunft | Lizenz (Kurzfassung) | Status |
|---|---|---|---|
| **Cinder UI v2.0 – Dark Fantasy GUI Kit** (Ashbloom Games) | MEGA-Ordner „nexus“ des Auftraggebers (`CinderUI_v2.0.zip`) | Nutzung in beliebig vielen privaten und kommerziellen Projekten, Änderung erlaubt, Auslieferung als Teil des fertigen Produkts erlaubt. **Nicht** erlaubt: Weitergabe/Weiterverkauf der Dateien (original oder verändert) als eigenständige Dateien oder in anderen Asset-Paketen. Credit erwünscht, nicht Pflicht: „UI: Cinder UI by Ashbloom Games“. Schriftzüge auf Tastenkappen aus Inter/Lora (SIL OFL). | ✅ eingebunden (149 Sprites + Icon-Atlanten) |
| **ZatAmazer Voxel Treasure Pack – 32 Assets** | MEGA-Ordner „nexus“ (`ZatAmazer_Voxel_Treasure_Pack_32.zip`) | ⚠️ Das Paket enthält nur einen **Lizenz-Entwurf** („Release Candidate – Publisher Review Required“): Rechteinhaber und Inkrafttreten sind nicht ausgefüllt. Der Entwurf erlaubt Nutzung in fertigen Spielen inkl. üblicher Laufzeit-Bundles und verbietet die Weitergabe der Roh-/Quelldateien. Laut Begleitdokumentation mit KI-Unterstützung erstellt. | ✅ eingebunden, **Rechte vom Auftraggeber zu bestätigen** (siehe §6) |
| **CHERIAT – Ancient Dungeon Kit (Free Sample)** | Upload des Auftraggebers (`01_FREE_SAMPLE.rar`) | Nutzung und Änderung in privaten und kommerziellen Spielen, Vertrieb fertiger Spiele erlaubt. **Nicht** erlaubt: Weitergabe der Modelle/Texturen als eigenständige Dateien, Wiederverkauf, Umverpackung. Keine Namensnennung nötig. | ✅ eingebunden (2 Modelle) |
| **Free Fantasy UI Sounds** (moneywithjjcom, itch.io) | MEGA-Ordner „nexus“ (`free-fantasy-ui-sounds-audio.zip`) | Lizenzfrei für kommerzielle/nicht-kommerzielle Nutzung, keine Namensnennung, ausdrücklich **erlaubt, die Dateien in ein öffentliches Repository als Teil des Projekts einzuchecken**. Nicht erlaubt: Weitergabe als eigenständige Soundbibliothek. Laut Hersteller mit ElevenLabs Sound Effects (kommerzielles Abo) erzeugt und von Hand bearbeitet. | ✅ eingebunden (8 SFX) |
| **WOLKENKRONE Inselmotive & Himmel** (eigen) | `tools/art/*.mjs` (eigener Software-Rasterizer, reproduzierbar) | Eigenes Werk des Projekts | ✅ vorhanden |
| **Schriften Cinzel, Lora, Inter** | npm `@fontsource/*` 5.3.0 | SIL Open Font License 1.1 | ✅ eingebunden (WOFF2, latin) |
| **Prozedurale Musik & Ambiente** (eigen) | `packages/audio/music.ts` (Web Audio Synthese zur Laufzeit) | Eigenes Werk, keine Fremdsamples | ✅ Platzhalter (siehe §5) |

**Umgang mit dem öffentlichen Repository:** Das Repository `Lupfiii/WOLKENKRONE` ist öffentlich. Um die Weitergabe als eigenständige Dateien zu vermeiden, werden **keine Originalpakete, Blender-Quellen, FBX/OBJ-Dateien, Vorschaubilder oder Dokumentationen** der Hersteller eingecheckt — nur die für das Spiel tatsächlich benötigten, konvertierten Laufzeitdateien (WebP, Meshopt-GLB, MP3). Sie sind ausschließlich zur Verwendung in WOLKENKRONE bestimmt; Wiederverwendung außerhalb dieses Projekts ist nicht gestattet.

## 2. Laufzeit-Dateien und Verwendungszweck

### 2.1 UI — Cinder UI → `packages/ui/sprites/` (1,3 MB WebP, aus 33 MB PNG)

| Sprites | Aussehen | Verwendung in WOLKENKRONE |
|---|---|---|
| `window`, `window_header`, `window_ember`, `window_frame_only`, `panel_*`, `dialog`, `tooltip`, `toast` | Dunkle, gemaserte Schmiedeplatten mit Goldrand, Rauten an den Ecken (9-Slice) | Alle Karten/Panels: TV-Fragekarten, Regiepult-Module, Spieler-Karten, Sicherheitsdialoge, Toasts |
| `titlebar`, `title_ribbon` | Spitz zulaufende Banner (Eisen / Glut) | Szenentitel auf dem TV, Abschnittstitel im Regiepult |
| `btn_ember_*`, `btn_iron_*`, `btn_ghost_*` (5 Zustände) | Gefaste Buttons, Glut (Primär), Eisen (Sekundär), Geist (Tertiär) | Alle Buttons inkl. Hover/Pressed/Focus/Disabled-Zustand |
| `btn_round_*`, `btn_square_*`, `btn_close_*`, `tab_*` | Runde/eckige Icon-Buttons, Reiter | Icon-Aktionen, Reiter im Regiepult |
| `boss_back/fill/fill_ghost/frame` | Breite Boss-Leiste mit Ziermittelstück | **TV-Countdown-Leiste** einer Prüfung |
| `bar_l_*`, `bar_s_*`, `bar_spark_l`, `pip_*` | Geschichtete Balken, Rauten-Pips | Fortschritt Best-of, Antwortquote, Lautstärke, Joker-Bestand |
| `orb_*` | Glaskugel mit Goldfassung | **Timer-Orb** auf Smartphone und TV |
| `slot_*`, `slot_rarity_*` | Inventar-Slots mit Seltenheitsrahmen | **Joker-Slots** (Seltenheit je Jokertyp), Teamwappen-Rahmen |
| `node_*` | Runde Skill-Knoten (gesperrt/verfügbar/frei) | **Reiseroute** in Regie-Rundown und Atlas-Legende |
| `crest_ember` | Rautenwappen mit Flamme | Markenzeichen in Ladeanzeige und Abspann |
| `portrait_round_*`, `badge_*`, `currency_plate`, `prompt_plate`, `marker_*`, `star_*`, `spinner`, `compass_bar` | HUD-Elemente | Teamwappen-Medaillons, Zähler-Badges, Punktetafel, Hinweisplatten, Lade-Spinner |
| `divider_*`, `corner_*` | Ornamentlinien, Eckzier | Gliederung, Rahmenzier der TV-Bühne |
| `checkbox_*`, `toggle_*`, `slider_*`, `input_*`, `dropdown_*`, `radio_*` | Formular-Controls | Regiepult-Formulare (Show-Editor, Audio-Mischer) |
| `vignette_dark`, `fx_*`, `tex_*` | Vignette, Glut-Partikel, Glanz, Kacheltexturen | TV-Vignette, Partikelsystem (Glut/Funken), Hintergrundstrukturen |
| `icons/icons-gold.webp`, `icons/icons-white.webp` | 72 Glyphen als Atlas (Gold, Weiß zum Einfärben) | Alle Icons (Krone, Pokal, Flagge, Sanduhr, Schlüssel, Truhe, Blitz …) |

### 2.2 3D — Voxel Treasure Pack + Dungeon Kit → `packages/graphics/models/` (3,2 MB GLB, aus ~66 MB)

Optimierung: Normalen entfernt (Voxel → Flat-Shading in three.js), Vertices verschweißt/vereinfacht, Animationen neu abgetastet, Meshopt-Kompression + Quantisierung, Texturen WebP ≤ 1024 px. Detailbericht: `packages/graphics/models/report.json`.

| Datei | Aussehen | Verwendung |
|---|---|---|
| `chest-{classic,ancient,crystal,ice,jungle,magic,royal}.glb` (je ~120–170 KB, Clip `Open_NoKey` 1,8 s) | Blockige Schatztruhen in Reichsfarben | **Belohnungstruhe** der jeweiligen Insel (REWARD): Truhe öffnet sich, Münzen fliegen heraus. Zuordnung pro Insel im Projekt (`island.chest`) |
| `chest-royal-key.glb` (Clip `Open_WithKey` 3,9 s) | Königliche Truhe mit Schlüssel | **Finale-Freischaltung** (FINAL_UNLOCK): Schlüssel dreht sich, Truhe öffnet das Finale |
| `chest-{pirate,void,lava}.glb` | Piraten-, Schatten-, Lavatruhe | Für eigene Inseln wählbar; `void` = Truhe der Entscheidungsprüfung |
| `key-*.glb` (10 Schlüssel, je 7–15 KB) | Reichsschlüssel | **Gebietstrophäen**: Jede eroberte Insel erscheint als Schlüssel im Teamschatz (Siegerehrung) |
| `crown.glb` | Goldene Voxelkrone mit Edelsteinen | **Die Wolkenkrone**: Krönungssequenz (WINNER_REVEAL), Lobby-Emblem |
| `coin.glb`, `coin-spin.glb` | Goldmünze (statisch / Drehanimation) | **Münzregen** (instanziert) bei Belohnung und Punktgewinn |
| `coin-pile`, `coins-scattered`, `money-pouch`, `gold-sack`, `gold-ingot`, `coin-crate`, `gold-barrel`, `treasure-safe`, `treasure-cauldron` | Schatz-Requisiten | **Schatzkammer** der Siegerehrung und Dekoration der Belohnungsszene |
| `goblet.glb` | Goldener Pokal | **Prüfungssieg** (CHALLENGE_RESULT): Pokal-Einblendung in Teamfarbe |
| `dungeon-wall.glb`, `dungeon-brazier.glb` (Dungeon Kit, Textur WebP, Emission) | Handbemalte Ruinenwand, Kohlenbecken mit Glut | **Prüfungsarena** (CHALLENGE_INTRO): Tor mit zwei lodernden Feuerschalen hinter der Prüfungskarte |

### 2.3 Audio — Free Fantasy UI Sounds → `packages/audio/sfx/` (138 KB MP3, aus 1,1 MB WAV)

| Datei | Klang | Verwendung |
|---|---|---|
| `parchment-unroll-2.mp3` | Pergament entrollt | Prüfungsvorstellung (Regelkarte), Inselintro |
| `menu-hover-tick-3.mp3` | Leises Ticken | Countdown 3-2-1, letzte 5 Sekunden, Hover im Regiepult |
| `coin-spill.mp3` | Münzen klimpern | Belohnung, Punktgewinn, Korrektur nach oben |
| `ring-equip.mp3` | Metallischer Klang | Spieler bereit, richtige Antwort, Joker bestätigt |
| `magic-deny-2.mp3` | Magische Ablehnung | Falsche Antwort, Buzzer-Sperre |
| `invalid-rattle.mp3` | Rasseln | Ungültige Aktion (nur Regie-Feedback) |
| `compass-turn-2.mp3` | Kompass dreht | Kamerafahrt auf der Weltkarte, Insel-Fokus |
| `raven-wing-flap-2.mp3` | Flügelschlag | Szenenübergänge, Teamauftritt, Joker-Auftritt |

Prozedural ergänzt (Web Audio, `packages/audio`): Buzzer-Gong, Fanfaren, Trommelwirbel, Applaus-Rauschen, Flaggen-Whoosh, Glitzern.

## 3. Asset-Katalog nach Kategorien (Direktive §12)

| Kategorie | Status | Quelle / Umsetzung |
|---|---|---|
| Fantasy Environment Assets | ✅ | Eigene Inselmotive (7 Reiche), Wolken-/Nebelebenen, Lichtstrahlen (CSS/Canvas) |
| Floating Islands | ✅ | `packages/graphics/art/*.png` (eigener Renderer, `tools/art`) |
| Dungeon Assets | ✅ teilweise | CHERIAT Wand + Kohlenbecken (Arena); weitere Module (Tore, Säulen) → Ersatzbedarf |
| Castles and Ruins | ✅ | In den Inselmotiven enthalten; Ruinenwand aus Dungeon Kit |
| Crowns | ✅ | Voxel `crown.glb` + CSS-Kronenemblem |
| Coins | ✅ | Voxel `coin*.glb`, `coin-pile`, `coins-scattered` |
| Trophies | ✅ | Voxel `goblet.glb` + CinderUI `icon trophy` |
| Treasure Chests | ✅ | 10 Voxel-Truhen mit Öffnungsanimation |
| Crystals | ⚙️ prozedural | Zeitkristall-Joker als CSS/Canvas-Kristall; Kristall-Truhe; echtes Kristallmodell → Ersatzbedarf |
| Keys | ✅ | 10 Voxel-Schlüssel + Truhe mit Schlüsselanimation |
| Team Banners | ⚙️ prozedural | CSS-Wimpel in Teamfarbe mit Wappen-Icon |
| Heraldry | ✅ / ⚙️ | Wappen-Icons (CinderUI Gold/Weiß: Sonne, Mond, Stern, Krone, Flamme, Blatt, Blitz, Schild), `crest_ember` |
| Fantasy UI | ✅ | Cinder UI (vollständiges Designsystem) |
| Magical Portals | ⚙️ prozedural | Finale-Portal als Canvas-Wirbel + Lichtring; Modell → Ersatzbedarf |
| Particles | ✅ / ⚙️ | Canvas-Partikelsystem mit CinderUI-Glut-Sprites; Konfetti/Gold prozedural |
| Skyboxes | ✅ | Eigener Himmel `sky.png` (+ WebP), Farbverläufe je Phase |
| Atmosphere | ✅ | Nebelbänke, Sonnenstrahlen, Funken (bestehendes Kino-Profil) |
| Sound Effects | ✅ | 8 SFX + prozedurale Ergänzungen |
| Cinematic Music | ⚙️ prozedural | Siehe §5 |

## 4. Formate und Performance

* Alle Bilder WebP (UI 2× für 4K-TVs/Retina; Vollflächen-Effekte 1×). Icons als zwei Atlanten (1 Request statt 144).
* 3D nur auf dem TV, nur bei Bedarf (dynamischer Import von three.js + Modell je Szene), Meshopt-Decoder aus three.js.
* Audio MP3 (universell dekodierbar inkl. Safari), Preload beim Aktivieren der Show.
* Profile „Sparsam“/„Standbild“ und `prefers-reduced-motion` deaktivieren 3D, Partikel und Kamerafahrten.

## 5. Ersatzbedarf (konkret)

| Bedarf | Aktueller Platzhalter | Empfehlung |
|---|---|---|
| Orchestrale Showmusik: Lobby-Loop, Reise-Thema, Spannungs-Loop (60–120 s, nahtlos), Kampf-Loop, Siegesfanfare, Finalthema, Abspann | Prozedurale Synthese (Pads, Ostinato, Pauken-Imitation) | Lizenzierte Stems als OGG/MP3, je Stimmung ein Loop; Einbindung über `packages/audio/music.ts` (Mood-Schnittstelle bleibt) |
| Sprecher/Moderation (Intro, Teamnamen, Sieger) | Keine | Lokale Sprachaufnahmen (WAV → MP3), Rechte dokumentieren |
| Kristallmodell (Zeitkristall-Joker), Portalmodell (Finale) | CSS/Canvas | GLB < 300 KB, CC0 oder lizenziert |
| Team-Banner/Wappen als hochwertige Grafiken | CSS-Wimpel + Icon | SVG-Wappen je Team (editierbar), z. B. vom Grafikteam |
| Vollständiges Dungeon Kit (Tore, Bögen, Säulen) | Free Sample (2 Teile) | CHERIAT Pack A/B (Lizenz deckt kommerzielle Nutzung) |

## 6. Offene Lizenzpunkte (Auftraggeber)

1. **ZatAmazer Voxel Treasure Pack:** Bitte bestätigen, dass die Rechte vorliegen (z. B. eigenes Werk oder schriftliche Freigabe des Rechteinhabers). Bis dahin ist das Paket über `island.chest`/Szenen-Fallbacks vollständig austauschbar; ohne die Modelle laufen alle Szenen mit 2D-Fallback.
2. Cinder UI: optionaler Credit „UI: Cinder UI by Ashbloom Games“ ist im Abspann der Show enthalten.
3. KI-Herkunft: Voxel-Pack (KI-unterstütztes Modellieren) und Sounds (ElevenLabs) sind laut Herstellern KI-unterstützt erstellt; bei einer Veröffentlichung auf Plattformen mit KI-Kennzeichnungspflicht berücksichtigen.

## Ergänzung 28.11.2026: Smartphone-Rückmeldetöne

`packages/audio/feedback.ts` erzeugt alle Smartphone-Klänge per Web-Audio-Synthese zur Laufzeit (keine Audiodateien, keine Fremdlizenzen). Internetrecherche nach zusätzlichen CC0-Audiodateien wurde in dieser Sitzung nicht durchgeführt; es wurden keine externen Assets hinzugefügt.

## Ergänzung 28.11.2026: Wappenbibliothek (game-icons.net)

| Feld | Angabe |
|---|---|
| Name | Game-icons.net – 156 kuratierte Symbole (Tiere, Fabelwesen, Elemente, Himmel, Ritter, Magie, Abenteuer) |
| Urheber | Lorc, Delapouite und weitere Mitwirkende von game-icons.net (vollständige Liste: https://github.com/game-icons/icons/blob/master/license.txt) |
| Bezug | npm-Paket `@iconify-json/game-icons` 1.2.4 (Iconify; Paketlizenz-Angabe `CC-BY-3.0`), als devDependency in `tools/assets` |
| Lizenz | Creative Commons Attribution 3.0 (CC BY 3.0) – Nutzung, Bearbeitung und Veröffentlichung erlaubt, Namensnennung erforderlich |
| Namensnennung | Startseite (Fußzeile) und TV-Abspann: „game-icons.net – Lorc, Delapouite u. a. (CC BY 3.0)“; Kommentar im Sprite |
| Bearbeitung | Koordinaten auf eine Nachkommastelle gerundet, `fill` entfernt (Einfärbung per CSS) |
| Laufzeitdateien | `packages/ui/crests/crests.svg` (Sprite, ~87 KB gzip, nur bei Bedarf geladen), `packages/ui/crests/catalog.ts` (IDs, Namen, Gruppen) |
| Erzeugung | `npm --prefix tools/assets run crests` (`tools/assets/build-crests.mjs`) |
| Verwendung | Teamwappen (Lobby, Teamvorstellung, Karte, Punkteleiste, Smartphone, Regie, Siegerehrung) |

## Ergänzung 28.11.2026: Musik (OpenGameArt, CC0)

Alle Titel tragen auf ihrer OpenGameArt-Seite als einzige Lizenz **CC0 1.0** (geprüft am 28.11.2026 durch Abruf der Seite). Keine Namensnennung erforderlich; die Urheber werden dennoch im TV-Abspann genannt. Originale liegen nur lokal in `assets-src/music-oga/` (nicht im Repository); `npm --prefix tools/assets run music` erzeugt lautheitsnormalisierte MP3s (−16 LUFS, 112 kbit/s) in `packages/audio/music/` samt `tracks.ts` (Metadaten).

| Stimmung | Titel | Urheber | Quelle | Dauer |
|---|---|---|---|---|
| Lobby | Happy Adventure (Loop) | TinyWorlds | https://opengameart.org/content/happy-adventure-loop | 47 s |
| Intro | Adventure Intro Title [Cinematic, Epic] | nene | https://opengameart.org/content/adventure-intro-title-cinematic-epic | 37 s |
| Reise (Karte, Teams, Insel) | The Field Of Dreams | pauliuw | https://opengameart.org/content/the-field-of-dreams | 85 s |
| Spannung (Prüfungsvorstellung, Ergebnis, Stechen) | Unexplored (short ver.) [Orchestra Music] | TAD | https://opengameart.org/content/unexplored-short-ver-orchestra-music | 39 s |
| Duell (laufende Prüfung) | Determined Pursuit (epic orchestra loop) | Emma_MA | https://opengameart.org/content/determined-pursuit-epic-orchestra-loop | 108 s |
| Triumph (Eroberung, Belohnung) | Victory Theme for RPG | cynicmusic | https://opengameart.org/content/victory-theme-for-rpg | 57 s |
| Finale (Freischaltung, Siegerehrung) | Epic Endgame Cinematic | cynicmusic | https://opengameart.org/content/epic-endgame-cinematic | 91 s |
| Abspann | End Credits Theme | Cleyton Kauffman | https://opengameart.org/content/end-credits-theme | 92 s |

Verwendung: TV-Musik je Stimmung als Schleife mit Crossfade; bis zum Laden bzw. bei Ladefehlern übernimmt die prozedurale Musik (Fallback). Gesamtgröße 7,5 MB, Laden bei Bedarf, Rest im Hintergrund.

## Zentrale Asset-Registry (28.11.2026)

Maschinenlesbare Quelle aller Lizenzangaben: `packages/assets/registry.ts` (Pakete mit Urheber, Quelle, Lizenz, Namensnennung, Status, Abspann-Zeile; Pfadregeln je Datei) und `packages/assets/inventory.json` (Pfad + Größe aller ausgelieferten Dateien, erzeugt mit `npm run assets:registry`). Der Unit-Test `tests/unit/assets.test.ts` schlägt fehl, sobald eine Datei ohne Registrierung hinzukommt, das Inventar veraltet ist oder eine Pflicht-Namensnennung im Abspann fehlt. Abspann (TV) und Startseiten-Hinweis werden aus der Registry erzeugt; die Regie zeigt sie unter „Assets“ (Lizenzen, Dateien, Größen, Vorschau).

Zusätzlich registriert: **NEXUS STUDIO Markenzeichen** (`public/favicon.svg`, eigenes Werk, handgeschrieben).
