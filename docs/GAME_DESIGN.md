# WOLKENKRONE — Game Design (v2, implementiert)

Grundsatz unverändert: lineare gemeinsame Reise über schwebende Reiche, Gebietseroberung, steigende Inselpunkte, Best of Three (Finale Best of Five), Flaggenhissung in Teamfarbe, Gesamtsieg nach Inselpunkten. Alle Werte stammen aus der Vorlage (`packages/content`) und sind in der Regie bzw. per JSON änderbar – nichts davon ist in der Engine fest codiert.

## Ablauf und Phasen

| Phase | Inhalt | Weiter mit |
|---|---|---|
| LOBBY | Beitritt, Teamwahl, Bereitschaft, QR-Code | INTRO |
| INTRO / TEAM_INTRO | Cineastische Eröffnung, Teambanner | WORLD_MAP |
| WORLD_MAP | Atlas mit Route, Flaggen, Punktwerten | ISLAND_INTRO |
| ISLAND_INTRO | Kamerafahrt, Inselkarte; Joker-Fenster *Doppelkrone* | CHALLENGE_INTRO |
| CHALLENGE_INTRO | Prüfungsarena, Regelrolle | CHALLENGE_ACTIVE |
| CHALLENGE_ACTIVE | Countdown (Teilphase bis `startsAt`), Fragen/Timer | CHALLENGE_RESULT |
| CHALLENGE_RESULT | Pokal, Best-of-Stand; Joker-Fenster *Zweite Chance* | nächste Prüfung / TERRITORY_CAPTURE |
| TERRITORY_CAPTURE | Flaggenhissung | REWARD |
| REWARD | Schatztruhe, Punktgewinn | WORLD_MAP / FINAL_UNLOCK / Wertung |
| FINAL_UNLOCK | Königstruhe mit Schlüssel, Portal | ISLAND_INTRO (Finale) |
| TIEBREAK | Gleichstand nach dem Finale | Entscheidungsprüfung → WINNER_REVEAL |
| WINNER_REVEAL | Trommelwirbel, Krönung, Rangliste | GAME_OVER |
| GAME_OVER | Schatzkammer, Abspann | (Neue Show im Raum) |

Pause ist ein übergeordnetes Flag: sperrt Spielbefehle und Eingaben, friert Timer ein.

## Prüfungsarten

| Art | Eingabe | Wertung je Frage | Prüfungssieg |
|---|---|---|---|
| Quiz | Antwort A–D je Person (einmalig) | höhere Trefferquote (richtige / aktive Teammitglieder) gewinnt; gleich → kein Punkt | mehr Fragenpunkte; Gleichstand → Summe der Quoten; sonst unentschieden |
| Buzzer | erster Druck (serverseitig atomar) | Regie wertet richtig (+1) / falsch (Team gesperrt, Buzzer öffnet für andere) | zuerst `target` Treffer bzw. mehr Treffer |
| Schätzen | Zahl je Person | Median des Teams, geringste Abweichung gewinnt | mehr Fragenpunkte |
| Live-Challenge | – (vor Ort) | – | Regie entscheidet |
| Mehrheitsfrage | Stimme A–D je Person (einmalig, geheim, ohne Absprache) | Die Mehrheit **aller** gültigen Stimmen gilt als richtig (Gleichstand: alle gleichauf liegenden Optionen); höherer Anteil an Mehrheitsstimmen im Team gewinnt; gleich oder keine Stimmen → kein Punkt | wie Quiz |

Aktive Teammitglieder = nicht entfernt und online oder mit Antwort. Späte Antworten (nach Schließen) zählen nicht; die Regeln lehnen Antworten nach Fristende ab.

## Insel- und Gesamtwertung

* Gewinnmarke `⌊n/2⌋ + 1` Siege bei n Prüfungen. Vorzeitige Eroberung (Standard an) beendet die Insel bei sicherer Mehrheit; sonst wird ausgespielt (übrige Prüfungen ohne Einfluss).
* Unentschiedene Prüfung: zählt für niemanden; Regie kann wiederholen (Ergebnis annulliert) oder den Sieger festlegen.
* Keine Mehrheit nach allen Prüfungen: Stechen (letzte Prüfung erneut) oder Inselvergabe durch die Regie.
* Punkte = Summe der eroberten Inselpunkte (Doppelkrone ×2) + protokollierte Korrekturen.
* Gesamtgleichstand: Entscheidungsprüfung (ohne zusätzliche Punkte, nur punktgleiche Teams) oder „geteilte Krone“ (konfigurierbar).

## Joker (je Team, Standard je 1×)

| Joker | Fenster | Wirkung |
|---|---|---|
| Zeitkristall | offene Runde mit laufendem Timer | +30 s (konfigurierbar) |
| Orakel | offene Runde | Quiz: zwei falsche Antworten verschwinden (nur für das Team); Schätzen: Bereich ±25 %; sonst Hinweis der Regie |
| Zweite Chance | direkt nach einer verlorenen Prüfung (nicht im Stechen) | Ergebnis annulliert, Prüfung wird wiederholt |
| Doppelkrone | Inselintro (Finale nur, wenn erlaubt) | Erobert das Team die Insel, zählen deren Punkte doppelt |

Anfrage per Smartphone → Regie bestätigt oder lehnt ab (optional automatische Freigabe). Anfragen verfallen, sobald ihr Fenster schließt. Jeder Einsatz erzeugt eine Joker-Animation auf dem TV.

## Mitgelieferte Vorlagen

| Vorlage | Reiche | Prüfungen | Dauer (Richtwert) |
|---|---|---|---|
| WOLKENKRONE · 7 Reiche | Avalon (1) · Anubis (2) · Sakura (3) · Asgard (4) · Xibalba (5) · Olympus (6) · Himmelszitadelle (7, Finale) | 6 × 3 + 5 + Entscheidung | 2,5–3,5 h |
| WOLKENKRONE · Kurzshow | Avalon (1) · Asgard (2) · Himmelszitadelle (3) | 3 + 3 + 5 | 60–90 min |
| Testshow | 3 Kurzinseln, alle Prüfungsarten | 1 + 1 + 3 | 5 min (Tests) |

Fragen sind thematisch je Reich und auf Richtigkeit geprüft; Live-Challenges brauchen einfache Requisiten (siehe SHOW_GUIDE).

## Offene Gestaltungsentscheidungen (konfigurierbare Defaults)

Nicht-lineare Gebietsauswahl durch Spieler (ändert die beschlossene feste Inselreihenfolge – nur nach Freigabe des Auftraggebers), Moderatorfigur/Stimme.

**Drei oder vier Teams** (eigene Shows): Engine, Regeln und alle TV-Szenen unterstützen bis zu vier Teams; Lobby (2 × 2 Karten), Teamvorstellung, Punkteleiste und Auflösung passen ihr Layout automatisch an (geprüft mit der Szenengalerie, `--teams 3|4`). Die Standardvorlagen bleiben bei zwei Teams.

Die **Mehrheitsfrage** (`kind: "vote"`) steht seit 27.11.2026 für eigene Shows zur Verfügung (JSON-Import/Vorlage); die Standardvorlagen bleiben unverändert, die Testshow nutzt sie als dritte Finalprüfung. Das Orakel ist bei Mehrheitsfragen nicht einsetzbar (es gibt keine vorab bekannte Lösung). Bei sehr ungleichen Teamgrößen hat das größere Team mehr Einfluss auf die Mehrheit – Teams daher ausgeglichen besetzen.
