# Eigenes Spiel („Custom Game“) – Format und Ablauf

WOLKENKRONE kann beliebige Spiele moderieren, deren eigentliche Mechanik außerhalb stattfindet: Konsolenspiele am selben TV, Brett- und Kartenspiele, Bewegung, Kreatives, moderierte Quizrunden oder komplett frei ausgedachte Spiele. WOLKENKRONE übernimmt Regie, Zeit, Wertung, Stechen, Joker, Inszenierung, Inseleroberung und Belohnung.

## In wenigen Minuten zum eigenen Spiel

1. **Regie → Tab „Spiele-Studio“** → „Neues Spiel“ oder eine Vorlage „Bearbeiten“/„Duplizieren“.
2. Assistent in 6 Schritten mit Live-Vorschau (TV-Karte, Smartphone, Prüfung): Grundlagen → Ablauf → Zeit → Wertung & Sieg → Stechen & Joker → TV, Smartphone & Show. „In Bibliothek speichern“ ist erst bei gültigem Spiel aktiv.
3. **Insel-Studio** → Insel wählen → Prüfung „Art: Eigenes Spiel“ → Spiel aus der Bibliothek wählen. Die Insel erhält eine **Kopie** (Runden und Zeitlimit lassen sich nur für diese Insel anpassen). Dasselbe Spiel kann beliebig vielen Inseln und Shows zugewiesen werden; die Belohnung sind jeweils die Inselpunkte.
4. Show veröffentlichen → Raum anlegen → spielen. Während des Spiels steuert die Regie alles im Panel „Eigenes Spiel“.

## Datenmodell und Ebenen

| Ebene | Ort | Wirkung |
|---|---|---|
| Spieldefinition (wiederverwendbar) | `hosts/{uid}/games/{id}` bzw. Vorlagen `packages/content/games/templates.ts` | Bibliothek; Änderungen wirken **nicht** auf bereits zugewiesene Inseln |
| Inselzuweisung | `trial.kind = "custom"`, `trial.game` (Kopie), `trial.gameRef` | Show-spezifisch, Belohnung = Inselpunkte |
| Laufende Instanz | `challenge.custom` (Runde, Rundensiege, Ansicht, Hinweis, Zug, Ausgeschiedene, manuelle Joker) + `challenge.scores` | Nur während der Prüfung |

Getrennte Wertung: **interner Spielstand** (`challenge.scores`) → **Rundenergebnis** (`questionResults`, `roundWins`) → **Gewinnerentscheidung** (Prüfungssieg) → **Inselbelohnung** (Eroberung – die Engine lässt jede Insel nur einmal erobern) → **globaler Punktestand** (Inselpunkte + protokollierte Korrekturen). Interne Punkte fließen nie direkt in die Gesamtwertung; eine doppelte Belohnung ist ausgeschlossen.

## Schema (Version 1, `packages/contracts/game.ts`)

```json
{ "format": "wolkenkrone-game", "version": 1, "games": [ { "id": "kart-turnier", "version": 1, "name": "…", "category": "konsole", … } ] }
```

| Bereich | Felder |
|---|---|
| Metadaten | `id`, `version`, `name`, `subtitle`, `description`, `rules`, `quickHelp`, `hostNotes` (nie öffentlich), `category`, `icon`, `color`, `accent`, `backdrop`, `durationMin`, `difficulty`, `materials`, `teams {min,max}`, `players` |
| Ablauf `flow` | `model`: single · rounds · bestOf · alternating · simultaneous · elimination · target · event · manual; `rounds`, `target`, `event`, `autoFinish` |
| Zeit `timer` | `mode`: none · countdown · shared · stopwatch · perTeam; `seconds`, `prepSec`, `warnAtSec[]`, `autoEnd` |
| Wertung `scoring` | `mode`: manual · perRound · perAnswer · none; `quick[]` (Schnellknöpfe), `perRound`, `unit`, `criteria[]` |
| Sieg `winner` | `rule`: highest · lowest · fastest · slowest · mostRounds · fewestErrors · placement · target · manual · vote; `secondary` |
| Stechen `tiebreak` | `mode`: none · replayRound · replayGame · question · manual · secondary; `max` (0–5), `final`: host · mostRounds · lots; `question {prompt, answer}` |
| Joker `jokers` | je Joker `auto` · `manual` · `off`, `instructions` (Handlungsanweisung) |
| Smartphone `phone` | `features[]`: rules · score · timer · status · jokers · vote · hints |
| TV `tv` | `view`: intro · rules · scoreboard · ambient · external, `introSec` |
| Inszenierung `av` | `mood` (Musik), `intro` (standard · epic · calm), `particles`, `countdownTicks` |

Abhängigkeiten werden geprüft (z. B. Zielwert bei „Bis zur Zielpunktzahl“, Stechfrage bei Modus „Frage“, Smartphone-Abstimmung bei Gewinnerregel „Abstimmung“). Importierte Dateien sind reine Daten; nichts wird ausgeführt.

## Regeln der Engine (`packages/core/custom.ts`, `engine.ts`)

* Spiel startet in **Bereitschaft**; die Regie startet jede Runde („Runde starten“), Vorbereitungszeit = Countdown.
* **Runde werten**: Rundensieger oder „ohne Sieger“; bei `perRound` gibt es Rundenpunkte. Ende nach Ablaufmodell (z. B. Best of 3: zwei Rundensiege). Mit `autoFinish` wird automatisch ausgewertet, sonst bestätigt die Regie („Spiel auswerten“).
* **Gleichstand**: Zweitkriterium → Stechen nach Modus mit harter Obergrenze → finale Regel (Regie, meiste Rundensiege, Losentscheid aus der Befehls-ID). Keine Endlosschleife möglich (Unit-Test).
* **Joker**: automatisch (z. B. Zeitkristall verlängert den Timer), manuell (Regie erhält Meldung mit Handlungsanweisung und bestätigt; „nicht umgesetzt“ erstattet den Joker zurück) oder gesperrt (nicht anfragbar). Automatik wird herabgestuft, wo sie nicht greifen kann (Zeitkristall ohne Countdown → manuell).
* **Abstimmung**: Smartphones stimmen für ein Team (Index), Stimmen für das eigene Team zählen nicht.
* **Externer Bildschirm**: TV zeigt einen ruhigen Wartebildschirm, Musik pausiert; alle Zustände liegen in Firebase – Reload, Eingangswechsel oder Inaktivität verlieren nichts.

## Grenzen (ehrlich)

* Individuelle Punkte **pro Spieler** werden nicht geführt (nur Teamwerte).
* „Bereitschaft bestätigen“ per Smartphone gibt es nur in der Lobby, nicht je Spiel.
* Eigene Bilder/Musik je Spiel: Auswahl aus vorhandenen Motiven, Stimmungen und Effekten; kein Datei-Upload.
* Der Ablauf-Editor (Knoten) nutzt dieselbe Datenstruktur (`trial.kind = "custom"`), bietet aber keine eigenen Knoten für Runden innerhalb eines Spiels.
