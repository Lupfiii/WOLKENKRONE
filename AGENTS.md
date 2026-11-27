# Arbeitsanweisungen für Codex
- Lies MASTERPLAN.md und die relevanten docs vor Änderungen. Beschlossene Regeln nicht stillschweigend ändern. Offene Regeln als konfigurierbare Defaults kennzeichnen.
- Arbeite in kleinen Vertical Slices. Vor Änderung: Ziel, betroffene Dateien, Akzeptanzkriterien. Danach: Tests, Ergebnis, offene Fehler und nächste Schritte berichten.
- Prüfe OS, Architektur, vorhandene Node-/Git-Versionen und kompatible Abhängigkeiten vor Installation. Keine globalen Installationen oder destruktiven Befehle ohne Zustimmung. Keine Geheimnisse committen.
- TypeScript strict, gemeinsame validierte Schemas, serverseitige Autorität. Clients dürfen keine Punkte, Rollen oder Ergebnisse eigenmächtig setzen. Keine unvalidierten Netzwerkdaten.
- Spiellogik von UI, Rendering, Audio und Persistenz trennen. Keine fest codierten Inselnamen, Punktwerte oder Teamfarben im Core. Versionierte Projekt- und Ereignisschemas.
- Keine Cloud-Abhängigkeit für die Show. Medien lokal; keine unlizenzierte Musik oder Modelle. Keine externen Dienste ohne Freigabe.
- Teste Zustandsübergänge, doppelte Befehle, Wiederverbindung, Speicherung, Rollenrechte und Gleichstände. Führe verfügbare Checks aus; nicht ausgeführte Tests offen nennen.
- Git: kleine nachvollziehbare Commits, keine fremden Änderungen überschreiben, keine History-Rewrites. Dokumentation bei Architekturänderungen aktualisieren.
- Platzhalter deutlich kennzeichnen. Keine erfundenen Testergebnisse. Bei widersprüchlichen Anforderungen nachfragen.
