# Entwicklungsaufträge
## Auftrag 001 — direkt an Codex übergeben
Lies MASTERPLAN.md, AGENTS.md und docs. Prüfe zunächst vorhandene Umgebung und kompatible Versionen; melde Blocker. Erstelle anschließend ein minimales TypeScript-Monorepo mit React/Vite und Node-Server, gemeinsamen Schemas und vier erreichbaren Ansichten (Creator, Director, Show, Companion). Implementiere einen Health-Endpunkt und eine echte Socket-Verbindung mit serverseitigem Demo-Status. Keine AAA-Assets, keine vollständigen Editoren. Dokumentiere exakte lokale Start- und Testbefehle. Führe Build, Typprüfung und Tests aus, sofern möglich. Berichte Änderungen, Ergebnisse und offene Punkte. Keine globale Installation ohne Freigabe.

## Backlog in Reihenfolge
- 002 Core: Zustandsmaschine, zwei Teams, konfigurierbare Inseln/Prüfungen, Best-of-Regeln, Capture und Score; Unit-Tests.
- 003 Persistenz: SQLite-Migrationen, atomare Events/Snapshots, Neustart-Recovery.
- 004 Netzwerk: Rollen, Join-Code, QR, Reconnect, validierte Commands und Projektionen.
- 005 Spiele: Quiz, Buzzer, reale Challenge; Timer und Ergebnisvertrag.
- 006 Show: Karte, Freischaltung, Zoom, Flagge, Finale, Fallback-Renderer.
- 007 Director: Start/Pause/Weiter, Ergebnisbestätigung, Audit-Korrektur, Notfallansicht.
- 008 Companion: Join, Team, Bereitschaft, Buzzer, Antworten, Reconnect.
- 009 Creator: minimale Projektbearbeitung und Validierung; Session-Snapshot.
- 010 Audio/Automation: lokale Demo-Cues, Mixer, ausgewählte Auto-Übergänge.
- 011 End-to-End: kompletter Durchlauf, Ausfalltests, Dokumentation, Release 0.1.

## Definition of Done
Akzeptanzkriterien erfüllt, relevante Tests erfolgreich oder Blocker dokumentiert, keine stillen Regeländerungen, lokale Bedienung dokumentiert, Änderungen reviewbar. Aufgabenstatus erst nach tatsächlicher Implementierung ändern. Auftrag 001 ist implementiert. Die erste Version enthält außerdem Teile der Aufträge 002 bis 004 und 006 bis 009. Der jeweilige Vollumfang bleibt im Backlog.

## Entwicklungsauftrag Cinematic World

Die als „Development Task 002 – Cinematic World“ beauftragte Präsentation ist im Show Screen und in der Regievorschau umgesetzt. Sie liefert die Kartendarstellung aus Backlog 006 und ergänzt die bearbeitbare Sieben-Reiche-Vorlage sowie Grafikprofile. Der frühere Backlog-Eintrag 002 bezeichnet den Spielkern.
