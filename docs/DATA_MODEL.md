# Datenmodell (Realtime Database, Schema 2)

Quelle der Wahrheit je Raum ist `rooms/{CODE}/host/state` (nur Host). TV und Spieler lesen ausschließlich die abgeleitete Projektion `rooms/{CODE}/public`. Typen: `packages/contracts`; Regeln: `database.rules.json`.

```
admins/{uid}: true                                    nur Konsole; Allowlist der Spielleitung
hosts/{uid}/projects/{id}: { json, updatedAt }        eigene Vorlagen (JSON, Schema 2)
hosts/{uid}/rooms/{CODE}: createdAt                   Raumliste der Spielleitung
rooms/{CODE}/
  meta:        { hostUid, createdAt, schemaVersion: 2, title }
  public:      PublicState (rev, phase, teams, islands, trial, challenge, timer, fx, audio, overlay?, …)
  host/state:  GameState ohne Projekt (rev, phase, Ergebnisse, Eroberungen, Joker, Timer, …)
  host/project: Projekt (Vorlage inkl. Lösungen)
  host/history/{rev}: frühere GameStates (Undo, max. 40)
  log/{commandId}: { rev, type, actor: host|system, summary, at }
  live/answered/{qkey}: Anzahl
  players/{uid}: { name, teamId, ready, joinedAt, kicked? }
  presence/{uid}: { online, role: tv|player|host, lastSeen }
  answers/{qkey}/{uid}: { v, t, at }
  buzz/{bkey}/winner: { uid, teamId, name, at }   ·   buzz/{bkey}/attempts/{uid}: at
  jokerRequests/{id}: { uid, teamId, jokerId, name, at }
```

## Versionierung und Migration

* `schemaVersion: 2` in Projekt, Zustand und `meta`. v1-Daten (lokale Datei `data/studio.json`) werden nicht automatisch übernommen; v1-Vorlagen (nur Inseln/Teams) lassen sich bei Bedarf manuell in eine Schema-2-JSON überführen und im Regie-Import laden.
* Firebase entfernt leere Arrays/Objekte und `null`; die Schemas setzen beim Lesen Defaults (Unit-Test „Firebase-Rundreise“).

## Integrität

| Eigenschaft | Umsetzung |
|---|---|
| Eindeutige Ereignisse | `log/{commandId}` einmalig (Regel), UUID je Befehl |
| Keine verlorenen Updates | `rev` exakt +1 für `public` und `host/state`; Protokoll-Revision muss passen |
| Punkte genau einmal | Punkte werden aus Eroberungen + Korrekturen abgeleitet, nie inkrementell gespeichert |
| Joker einmalig | Verbrauch im Host-Zustand; Anfrage nur bei offenem Fenster (Regel + Engine) |
| Antworten/Buzzer einmalig | `!data.exists()` je Slot; neue Slot-Schlüssel je Frage/Runde (aus der Befehls-ID) |
| Mehrheitsfrage | Stimmen nutzen dieselben Antwort-Slots (`v` = Optionsindex); die Auszählung (`tally`, `majority`) entsteht erst bei der Auflösung im Host und steht dann in `questionResults` bzw. `public/challenge/reveal` |
| Datenschutz | Antworten nur für Host und Absender lesbar; keine Lösungen in `public` vor Auflösung |
