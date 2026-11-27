# Datenmodell und lokale Speicherung
SQLite als vorgeschlagene lokale Datenbank; Medien als Dateien mit relativen Pfaden. Projektvorlage und Session strikt getrennt. Schema-Version und Migrationen. Keine Cloud-Synchronisation vorgesehen.

| Entität | Wesentliche Felder |
|---|---|
| Project | id, name, schemaVersion, settings, updatedAt |
| TeamTemplate | id, projectId, name, color, emblemAssetId |
| Island | id, projectId, order, name, points, isFinal, sceneId |
| GameTemplate | id, type, pluginVersion, config, rules |
| Trial | id, islandId, order, gameTemplateId |
| Asset | id, relativePath, mime, hash, license |
| Session | id, projectSnapshot, status, phase, revision, activeIsland, activeTrial, deadline |
| Player | id, sessionId, teamId, displayName, tokenHash |
| TrialResult | sessionId, trialId, winnerTeamId, status |
| Capture | sessionId, islandId, winnerTeamId, awardedPoints |
| JokerUse | sessionId, teamId, jokerId, trialId, usedAt |
| Event | sessionId, revision, commandId, actorId, type, payload, createdAt |
| AutomationRule | projectId, action, mode, parameters |

Unique constraints: session+island capture, session+trial result, session+team+joker use, session+revision, session+commandId. Scores aus Capture und protokollierten Korrekturen ableiten. Transaktion für Event und Snapshot. Wiederherstellung nach Neustart; aktive Timer standardmäßig pausieren und Regie bestätigen lassen (Vorschlag). Lokale Backups vor Migration und in konfigurierbaren Intervallen; Wiederherstellung testen. Medienpfade auf Projektverzeichnis begrenzen. Keine echten Spielerdaten in Testfixtures.

## Erweiterung für Cinematic World

Projektversion 1 akzeptiert optionale Darstellungsdaten. Jede Insel hat einen Motivschlüssel. Optional sind Kartenkoordinaten in Prozent, Lichtfarbe und eine Farbtonverschiebung in Grad. `scenery` bündelt das Bildprofil, die Schmuckfarbe, die Kameradauer und Vergrößerung, die Dauer von Teamauftritt und Flaggenhissung sowie Stärke und Zyklus der Atmosphäre. Die gemeinsamen Verträge begrenzen Zahlenbereiche und validieren Farbwerte.

Der Server ergänzt fehlende mitgelieferte Vorlagen anhand ihrer IDs in der Projektbibliothek. Beim nächsten regulären Speichervorgang werden sie mitgesichert. Der aktive Session-Snapshot bleibt an die beim Sitzungsstart gewählten Inseln, Teams, Regeln und Darstellungsdaten gebunden. Fehlen Darstellungsfelder aus älteren Versionen, verwendet der Renderer die Grafikvorgaben und berechnet Kartenpositionen aus der Reihenfolge.
