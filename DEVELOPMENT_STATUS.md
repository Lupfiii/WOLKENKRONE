# DEVELOPMENT_STATUS — WOLKENKRONE 2.0

Lebendes Statusdokument. **Nach jedem Entwicklungsabschnitt aktualisieren.** Eine neue Session beginnt hier, liest dann `PROGRESS.md` (Übergabe/Historie), `MASTERPLAN.md` (Architektur/Beschlüsse) und `KNOWN_ISSUES.md`.

Stand: 28.11.2026 · Branch `claude/wonderful-allen-hu4qtw` = `main` (Fast-Forward) · Live: https://lupfiii.github.io/WOLKENKRONE/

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
| 1 Audio Engine | 🟡 Ausbau begonnen | TV: Busse (Musik/SFX), Kompressor, Hall, Stimmungen je Phase mit Crossfade, prozedurale Musik, Ducking, Spannung nach Restzeit, Event-Cues über Fx-IDs (keine Doppelwiedergabe nach Reload), **neu:** Cooldown je Klang (120 ms) + Stimmenlimit (24), Ticks in den letzten 5 s, Beitrittsklang in der Lobby. **Smartphones neu:** leise prozedurale Rückmeldetöne (Tippen, gesendet, Buzzer, Joker, „du bist dran“, Erfolg/Misserfolg, Sieg), pro Gerät abschaltbar, nie für den Stand nach Reconnect, keine Musik. Offen: weitere Kanäle (Ambience/Publikum/Sprache), recherchierte CC0-Musik/Stems. |
| 2 Animation/Game Feel | 🟡 | Szenen-Animationen, Partikel, 3D-Höhepunkte, Qualitätsprofile, Reduced Motion. **Neu: Joker-Inszenierung je Joker** (Zeitkristall: gegenläufige Uhrringe, cyan; Orakel: Wellen, violett; Zweite Chance: Rückspul-Bogen, grün; Doppelkrone: Strahlen + ×2, gold) mit Aufladen → Einschlag → Effekttext aus der Joker-Definition, eigene Partikel und eigener Klang; Profil „Standbild“/Reduced Motion ohne Bewegung. Offen: hochzählende Punkte überall, Screen-Shake-Einstellung, Joker-Animation auf dem Smartphone. |
| 3 Host Command Center | 🟡 Notification Engine ✅ | **Globale Benachrichtigungen** (`apps/admin/notices.ts` rein + `NoticeCenter.tsx`): 5 Prioritäten, Deduplizierung über Ereignisschlüssel, Gruppierung (Beitritte), Auto-Ausblenden unwichtiger Meldungen, Entscheidungskarten bleiben bis erledigt, Historie mit Glocke. Ereignisse: Joker angefragt (Bestätigen/Ablehnen in der Karte) und angewendet, Buzzer (Richtig/Falsch), alle geantwortet (Schließen), Zeit abgelaufen (Auflösen), Gleichstand/Stechen/Entscheidung nötig, Beitritt, Verbindungsverlust/-rückkehr (TV kritisch), Eroberung, Finale, Punktekorrektur, Sieger. **Regie-Leiste:** Hauptaktion fest am unteren Bildschirmrand, Kopfzeile (Pause, Rückgängig, Glocke) fixiert. |
| 4 Island Creator | 🔴 offen | Heute: Show-Editor (Teams, Regeln, JSON-Import/Export, Vorlagen). Visueller Editor/Generator fehlt. |
| 5 Creator Engine (Node-Editor) | 🔴 offen | Datengetriebene Shows per Zod-Schema existieren (3 Vorlagen); Node-Editor fehlt. |
| 6 Team Customization | 🟡 | **Neu:** 47 Wappensymbole (lizenzierter Cinder-UI-Atlas) × 4 Schildformen (Raute, Wappenschild, Medaillon, Sechseck) = 188 Kombinationen, Zweitfarbe (Verlauf), Motto (Teamvorstellung TV), Team-Designer mit Live-Vorschau, Symbolsuche und Farbprüfung (Kontrast ≥ 3 : 1 zum TV-Hintergrund, Lab-Abstand ≥ 25 zwischen Teams). Wappen überall einheitlich (TV, Smartphone, Regie). Offen: ≥ 100 *eigene* Symbole (neue Grafiken nötig), Banner/Rahmen/Siegeseffekt/Team-Sound. |
| 7 Cinematics | 🟡 | Intro, Teamvorstellung, Karte, Arena, Eroberung, Belohnung, Finalfreischaltung, Krönung, Abspann. Offen: Timeline-System, Regiekontrolle (Überspringen/Wiederholen). |
| 8 Content Engine | 🔴 offen | 7 Reiche, ~70 Fragen in 5 Typen (Quiz, Buzzer, Schätzen, Live, Mehrheitsfrage). Fragenmanager/Datenbank fehlt. |
| 9 Multiplayer/Sicherheit | ✅ Basis | Host-autoritativ, atomare Multi-Path-Writes, Revisionsregel, einmalige Befehls-IDs, Regeln-getestet, Reconnect. |
| 10 Assets | 🟡 | Pipeline + Manifest; Registry als Code-Module, keine zentrale Asset-Registry-Datei. |
| 11 QA | ✅ fortlaufend | Lint, Typen, 20 Unit-, 9 Regeltests, E2E (TV + Regie + 4 Spieler + Nachzüglerin). |
| 12 Deployment | ✅ | GitHub Actions → Pages, grün. Firebase: Auth ✅, DB ✅, Regeln (ältere Fassung) ✅. |

## Als Nächstes (Reihenfolge laut Direktive §17, an Abhängigkeiten angepasst)

1. (erledigt) Regie-Leiste: Hauptaktion fest am unteren Rand.
2. **Audio-Ausbau** (Kanäle, Prioritäten/Cooldowns, Smartphone-Feedback-Sounds, Lizenz-recherchierte Assets).
3. Joker-Animation auf dem Smartphone, Punkte-Hochzählen (TV-Joker-Inszenierung erledigt).
4. Team-Customization Rest: eigene Symbolgrafiken (≥ 100), Banner, Siegeseffekt.
5. **Island Creator** + Generator mit Seeds, darauf **Node-Editor**.
6. **Content Engine** mit Fragenmanager und geprüften Fragenpaketen (Quellen je Frage).
7. Cinematic-Timeline mit Regiekontrolle.

## Letzte Änderungen

Siehe `CHANGELOG.md`.
