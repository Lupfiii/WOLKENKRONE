# Ablaufformat (Creator Engine, „wolkenkrone-flow“ Version 1)

Shows lassen sich als Knotengraph beschreiben, im **Ablauf-Editor** (Regie → Tab „Ablauf-Editor“) per Drag-and-Drop bauen und als Datei austauschen. Quelle der Wahrheit: `packages/content/flow.ts` (Zod-Schemas, `compileFlow`, `projectToFlow`).

```json
{ "format": "wolkenkrone-flow", "version": 1,
  "settings": { "id": "meine-show", "name": "…", "teams": [ … ], "jokers": [ … ], "rules": { … }, "scenery": { … } },
  "nodes": [ { "id": "start", "type": "start", "x": 40, "y": 40 }, { "id": "insel-1", "type": "island", "x": 300, "y": 40, "data": { …Insel ohne trials… } }, … ],
  "edges": [ { "from": "start", "to": "insel-1" }, … ] }
```

## Knoten und erlaubte Verbindungen

| Knoten | Daten | Ausgänge |
|---|---|---|
| `start` | – | genau eine Insel |
| `island` | Insel (Schema 2, ohne `trials`) | nächste Insel **oder** `end`; zusätzlich die erste Prüfung |
| `trial` | Prüfung (Schema 2: quiz, buzzer, estimate, challenge, vote) | nächste Prüfung derselben Insel |
| `decider` | Prüfung für den Gesamtgleichstand | `end` |
| `end` | – (Krönung) | – |

Regeln beim Übersetzen: genau ein Start und ein Ziel; eindeutige Route ohne Kreise; jede Insel mit mindestens einer Prüfung; keine losen Inseln/Prüfungen; danach volle Prüfung mit dem Projektschema (z. B. steigende Inselpunkte – im Editor „Punkte staffeln“). Fehler werden dem verursachenden Knoten zugeordnet.

## Garantien

* `compileFlow(projectToFlow(p))` ergibt wieder `p` (Unit-Test über alle Vorlagen und generierte Welten).
* Importierte Dateien sind reine Daten: unbekannte Knotentypen/Felder werden abgelehnt, Texte werden nie als HTML/JS ausgeführt.
* Der Editor akzeptiert beim Import auch Show-Vorlagen (Schema 2) und wandelt sie in einen Graph um.

## Beispielshow

„Sternenfahrt“ (`packages/content/shows/sternenfahrt.ts`): 3 Teams, 4 Inseln, 9 Prüfungen, Entscheidungsprüfung – im Knotenformat verfasst, Wissensfragen per ID aus der quellgeprüften Datenbank.
