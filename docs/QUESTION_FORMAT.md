# Fragenformat (Content Engine, Version 1)

Verbindliche Spezifikation für Fragen der WOLKENKRONE-Datenbank – für Menschen, Tabellenkalkulationen und KI-Systeme, die kompatible Fragen erzeugen sollen. Quelle der Wahrheit ist das Zod-Schema in `packages/content/bank/schema.ts`.

## Datei

```json
{ "format": "wolkenkrone-questions", "version": 1, "exportedAt": "2026-11-28T12:00:00Z", "questions": [ … ] }
```

Ein reines Array von Fragen wird beim Import ebenfalls akzeptiert. CSV: Spalten `id;category;difficulty;type;prompt;options;answer;unit;min;max;accepted;explanation;source_title;source_url;check;asOf;status` (Trennzeichen `;` oder `,`, Mehrfachwerte mit `|`).

## Felder (alle Typen)

| Feld | Pflicht | Regeln |
|---|---|---|
| `id` | ja | 3–64 Zeichen `a-z0-9-`, eindeutig; gleiche ID wie eine eingebaute Frage = eigene Fassung |
| `category` | ja | `allgemeinwissen`, `geografie`, `geschichte`, `natur`, `weltraum`, `wissenschaft`, `koerper`, `technik`, `gaming`, `film`, `musik`, `sport`, `essen`, `kunst`, `mythologie`, `sprache`, `logik`, `kurioses`, `feste`, `bauwerke` |
| `difficulty` | ja | 1 sehr leicht · 2 leicht · 3 mittel · 4 schwer · 5 Experte (Bekanntheit, Detailtiefe, Plausibilität der Alternativen) |
| `type` | ja | `choice`, `truefalse`, `estimate`, `open` |
| `prompt` | ja | 8–240 Zeichen, eindeutig formuliert, Einheit und Bezugszeitpunkt nennen |
| `explanation` | ja | 10–320 Zeichen, kurzer interessanter Zusatzfakt zur Auflösung |
| `sources` | ja | 1–4 × `{ title, url }`, nur `https://`; die erste Quelle wird automatisch geprüft |
| `check` | ja | 1–6 Begriffe, die wörtlich in der ersten Quelle vorkommen und die Lösung belegen |
| `asOf` | bei zeitabhängigen Fakten | `JJJJ`, `JJJJ-MM` oder `JJJJ-MM-TT` |
| `status` | nein | `active` (Standard), `draft`, `archived` |

## Typen

* `choice`: `options` mit 3–4 Einträgen, **der erste ist richtig** (die Reihenfolge wird beim Ausspielen gemischt). Falsche Antworten plausibel, gleich lang und grammatikalisch gleich gebaut; keine versehentlich ebenfalls richtigen Optionen.
* `truefalse`: `answer` = `true`/`false`; `prompt` beginnt idealerweise mit „Wahr oder falsch:“.
* `estimate`: `answer` (Zahl), `min`/`max` (Eingabebereich, `min ≤ answer ≤ max`), optional `unit`.
* `open`: `answer` und `accepted` (gültige Schreibvarianten); bewertet wird mündlich durch die Regie (Buzzer).

## Qualität und Prüfung

1. `npm run content:verify` lädt die erste Quelle (Wikipedia-Wikitext, gedrosselt, Cache) und prüft alle `check`-Begriffe. Ergebnis: `packages/content/bank/verification.ts` (Datum je Frage).
2. Automatisch ausgespielt werden nur Fragen mit bestandener Prüfung. Eigene Fragen der Spielleitung lassen sich beim Befüllen einer Show bewusst zuschalten.
3. Die Unit-Tests prüfen Schema, eindeutige IDs, bestandene Quellprüfung aller eingebauten Fragen und inhaltliche Dubletten (Jaccard über Inhaltswörter ≥ 0,6).
4. Hinweis: Die automatische Prüfung belegt, dass die Schlüsselbegriffe in der Quelle stehen – sie ersetzt kein redaktionelles Lesen. Fehler bitte im Fragenmanager korrigieren (eigene Fassung) oder in `packages/content/bank/packs/*.ts`.

## Neue Inhaltspakete

Datei in `packages/content/bank/packs/` anlegen (Hilfsfunktionen `choice`, `truefalse`, `estimate`, `open` mit Quellenkürzel `de:Artikel` bzw. `en:Article`), in `packs.ts` eintragen, `npm run content:verify` und `npm test` ausführen.
