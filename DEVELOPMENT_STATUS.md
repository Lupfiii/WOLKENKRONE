# DEVELOPMENT_STATUS — WOLKENKRONE 2.0

Lebendes Statusdokument. **Nach jedem Entwicklungsabschnitt aktualisieren.** Eine neue Session beginnt hier, liest dann `PROGRESS.md` (Übergabe/Historie), `MASTERPLAN.md` (Architektur/Beschlüsse) und `KNOWN_ISSUES.md`.

Stand: 28.11.2026 (später Abend) · Branch `claude/wonderful-allen-hu4qtw` = `main` (Fast-Forward) · Live: https://lupfiii.github.io/WOLKENKRONE/

## Arbeitsweise bei Unterbrechung

1. `git status` / `git log --oneline -10` prüfen; nicht committete Änderungen zuerst testen und committen (nie verwerfen).
2. Checks: `npm run lint`, `npm run check`, `npm test`, `npm run test:rules`, `npm run build`, `npm run test:e2e` (die beiden letzten Test-Skripte starten die Firebase-Emulatoren selbst).
3. Push: `git push origin claude/wonderful-allen-hu4qtw`, danach Fast-Forward `git push origin claude/wonderful-allen-hu4qtw:main` → Workflow „CI & GitHub Pages“ deployt.
4. Nächsten Punkt unten unter „Als Nächstes“ bearbeiten; danach diese Datei, `CHANGELOG.md` und ggf. `KNOWN_ISSUES.md` aktualisieren.

## Stand je Phase der 2.0-Direktive (28.11.2026)

| Phase | Stand | Details |
|---|---|---|
| 0 Wiederaufnahme | ✅ | Unterbrochene Arbeit (3–4-Team-Layouts) geprüft, committet (`0d243cc`), veröffentlicht. Statusdokumente angelegt. |
| Stechen-System (Direktive §07) | ✅ | Engine-seitig begrenzt: `rules.maxTiebreaks` (Standard 3, 0–9), Zähler `state.stechen` je Insel/Gesamtentscheidung, danach nur Regieentscheidung (`TIEBREAK_LIMIT`); Insel kann nicht doppelt erobert werden; Anzeige auf TV, Smartphone, Regie (Grund, Runde, Rest, Schlussregel); Unit-Test mit wiederholten Gleichständen. |
| 1 Audio Engine | 🟡 weit | **Lizenzierte Musik:** 8 CC0-Titel von OpenGameArt (Lizenz je Seite geprüft, `ASSET_MANIFEST.md`), je Stimmung inkl. neuer Stimmung „Intro“, lautheitsnormalisiert, Schleife mit Crossfade, Spannung öffnet Tiefpass; prozedurale Musik als Vorlauf/Fallback; Laden bei Bedarf + Hintergrund in Showreihenfolge (im Browser geprüft: alle 8 Titel 200). TV: Busse, Kompressor, Hall, Ducking, Cooldown/Stimmenlimit, Ticks letzte 5 s, Beitrittsklang, Joker-Klangfolgen. Smartphones: leise Rückmeldetöne, abschaltbar. Offen: weitere SFX-Bibliothek (z. B. Kenney CC0), Ambience/Publikum. |
| 2 Animation/Game Feel | 🟡 | Szenen-Animationen, Partikel, 3D-Höhepunkte, Qualitätsprofile, Reduced Motion. **Neu: Joker-Inszenierung je Joker** (Zeitkristall: gegenläufige Uhrringe, cyan; Orakel: Wellen, violett; Zweite Chance: Rückspul-Bogen, grün; Doppelkrone: Strahlen + ×2, gold) mit Aufladen → Einschlag → Effekttext aus der Joker-Definition, eigene Partikel und eigener Klang; Profil „Standbild“/Reduced Motion ohne Bewegung. Offen: hochzählende Punkte überall, Screen-Shake-Einstellung, Joker-Animation auf dem Smartphone. |
| 3 Host Command Center | 🟡 Notification Engine ✅ | **Globale Benachrichtigungen** (`apps/admin/notices.ts` rein + `NoticeCenter.tsx`): 5 Prioritäten, Deduplizierung über Ereignisschlüssel, Gruppierung (Beitritte), Auto-Ausblenden unwichtiger Meldungen, Entscheidungskarten bleiben bis erledigt, Historie mit Glocke. Ereignisse: Joker angefragt (Bestätigen/Ablehnen in der Karte) und angewendet, Buzzer (Richtig/Falsch), alle geantwortet (Schließen), Zeit abgelaufen (Auflösen), Gleichstand/Stechen/Entscheidung nötig, Beitritt, Verbindungsverlust/-rückkehr (TV kritisch), Eroberung, Finale, Punktekorrektur, Sieger. **Regie-Leiste:** Hauptaktion fest am unteren Bildschirmrand, Kopfzeile (Pause, Rückgängig, Glocke) fixiert. |
| 4 Island Creator | ✅ Kern | **Insel-Studio** (Regie → Tab „Insel-Studio“, `apps/admin/IslandCreator.tsx`): Karte 16:9 mit ziehbaren Inseln (Maus/Touch, Pfeiltasten), Reiseroute, Reihenfolge ▲▼ (Punkte werden automatisch steigend neu verteilt), Inseln hinzufügen/duplizieren/entfernen, Inspektor (Name, ID, Reich, Truhe, Punkte, Aura, Farbton, Sage), Prüfungen je Insel (Art, Titel, Einleitung, Zeit, Buzzer-Ziel, Aufgabe, Fragen bearbeiten, Reihenfolge), Spielmechanik/Siegbedingungen, Rückgängig/Wiederholen (Strg+Z/Y, Ziehen = 1 Schritt), Live-Prüfung mit deutschen Fundstellen (Fehler/Warnungen, Platzhalter), TV-Vorschau mit echter Atlas-Darstellung, **Entwurf** lokal automatisch gesichert vs. **Veröffentlichen** als Vorlage (nur fehlerfrei), JSON-Import/-Export. **Prozeduraler Generator** (`packages/content/generator.ts`): Seed-reproduzierbar, 2–12 Inseln, Prüfungen je Insel, Arten, Anordnung (Welle/Bogen/verstreut, Mindestabstand), Punktekurven, Zeitfaktor, Zitadellen-Finale, Namen/Sagen/Titel je Reich, eigene Aufgaben und Mehrheitsfragen, Befüllung aus der Fragendatenbank (Themen, Wiederholungsschutz). Unit-Tests (Determinismus, 180 Kombinationen schemagültig, Abstand, Punkte, Verlauf) + E2E (Seed erzeugen, ziehen, rückgängig, veröffentlichen). Offen: Inselgestalt jenseits der 7 Reich-Grafiken (keine eigenen Modelle). |
| 5 Creator Engine (Node-Editor) | ✅ Kern | **Deklaratives Knotenformat** `wolkenkrone-flow` v1 (`packages/content/flow.ts`, Spezifikation `docs/FLOW_FORMAT.md`): Knoten Start/Insel/Prüfung/Entscheidung/Ziel, Verbindungsregeln, Kreisschutz, Übersetzung in Projekte mit knotengenauen Fehlern; Export → Reimport verlustfrei (Unit-Test über alle Vorlagen + generierte Welten); fremde Knotentypen/Code werden abgelehnt. **Ablauf-Editor** (Regie → Tab „Ablauf-Editor“): Bausteine per Drag-and-Drop (oder Klick), Knoten verschieben, Verbindungen ziehen/lösen, Inspektor (Insel, Prüfung inkl. Fragen), Rückgängig/Wiederholen, Live-Prüfung mit Ablaufzusammenfassung, Anordnen, Punkte staffeln, Graph-Import/-Export (auch Vorlagen), Veröffentlichen als Vorlage, Übergabe ins Insel-Studio. **Neue Beispielshow „Sternenfahrt“** (3 Teams, 4 Inseln, 9 Prüfungen, Entscheidung) im Knotenformat verfasst. E2E: Baustein ziehen, Verbindung umhängen, Rückgängig, Veröffentlichen. Offen: Verzweigungen/Bedingungen (die Engine kennt nur lineare Reisen). |
| 6 Team Customization | ✅ Kern | **203 Wappen**: 47 Atlas-Symbole + **156 Symbole aus game-icons.net** (CC BY 3.0, via npm `@iconify-json/game-icons`, Namensnennung auf Startseite und im Abspann, `ASSET_MANIFEST.md`), in Gruppen (Tiere, Fabelwesen, Elemente & Natur, Himmel & Weltraum, Ritter & Wappen, Magie & Mythen, Abenteuer & Spaß), SVG-Sprite nur bei Bedarf geladen (~92 KB gzip), Pixelvergleich gegen Original ≤ 2,5 %. × 4 Schildformen, Zweitfarbe, Motto, Team-Designer mit Suche („Wolf“), Live-Vorschau, Farbprüfung. Offen: Banner/Rahmen/Siegeseffekt/Team-Sound je Team. |
| 7 Cinematics | 🟡 | Intro, Teamvorstellung, Karte, Arena, Eroberung, Belohnung, Finalfreischaltung, Krönung, Abspann. Offen: Timeline-System, Regiekontrolle (Überspringen/Wiederholen). |
| 8 Content Engine | 🟡 Kern ✅ | **Fragendatenbank** `packages/content/bank`: Schema v1 (20 Kategorien, 5 Stufen, Typen Auswahl/Wahr-Falsch/Schätzen/Offen), **426 Fragen, alle automatisch quellgeprüft** (`npm run content:verify`: Wikipedia-Wikitext, Prüfbegriffe, Datum), Auswahl ohne Wiederholung/Dubletten mit Themenmischung + Seed + kontrolliertem Ende, Umwandlung in Prüfungen (Antworten gemischt), JSON/CSV-Import/-Export, Spezifikation `docs/QUESTION_FORMAT.md`. **Fragenmanager** (Regie → Tab „Fragenmanager“): Suche, Filter, Testmodus, Editor mit Live-Validierung (deutsch), eigene Fragen/Fassungen in Firebase (`hosts/{uid}/questions`, Regel + Test), Archivieren, Duplizieren, Dubletten, Import-Bericht. **Show-Editor:** „Fragen aus der Datenbank ziehen“ (Schwierigkeitskurve, Themen, Wiederholungsschutz über Abende). Offen: weitere Fragetypen (Mehrfachauswahl, Reihenfolge, Bild/Audio), Ausbau Richtung 1.000 Fragen. |
| 9 Multiplayer/Sicherheit | ✅ Basis | Host-autoritativ, atomare Multi-Path-Writes, Revisionsregel, einmalige Befehls-IDs, Regeln-getestet, Reconnect. |
| 10 Assets | 🟡 | Pipeline + Manifest; Registry als Code-Module, keine zentrale Asset-Registry-Datei. |
| 11 QA | ✅ fortlaufend | Lint, Typen, 40 Unit-, 10 Regeltests, E2E (TV + Regie + 4 Spieler + Nachzüglerin). |
| 12 Deployment | ✅ | GitHub Actions → Pages, grün. Firebase: Auth ✅, DB ✅, Regeln (ältere Fassung) ✅. |

## Als Nächstes (Reihenfolge laut Direktive §17, an Abhängigkeiten angepasst)

1. (erledigt) Regie-Leiste: Hauptaktion fest am unteren Rand.
2. (weitgehend erledigt) Audio: lizenzierte Musik integriert; offen: zusätzliche CC0-Effekte, Ambience.
3. Joker-Animation auf dem Smartphone, Punkte-Hochzählen (TV-Joker-Inszenierung erledigt).
4. Team-Customization Rest: Banner, Siegeseffekt, Team-Sound.
5. (erledigt) Island Creator + Generator, Node-Editor. **Als Nächstes: Cinematic-Timeline** mit Regiekontrolle, dann zentrale Asset-Registry.
6. (Kern erledigt) Content Engine: weitere Pakete und Fragetypen.
7. Cinematic-Timeline mit Regiekontrolle.

## Letzte Änderungen

Siehe `CHANGELOG.md`.
