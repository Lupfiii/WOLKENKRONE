# KNOWN_ISSUES — WOLKENKRONE

Stand 28.11.2026. Nur tatsächlich beobachtete oder belegte Punkte.

| # | Bereich | Beschreibung | Auswirkung | Abhilfe / Status |
|---|---|---|---|---|
| 1 | Firebase-Regeln | Im Projekt ist eine ältere Fassung von `database.rules.json` ohne `/ping` veröffentlicht. | Je Seitenaufruf ein harmloser 401 in der Browser-Konsole; Region wird nicht zwischengespeichert. | Aktuelle `database.rules.json` in der Konsole veröffentlichen (oder Secret `FIREBASE_SERVICE_ACCOUNT` für automatisches Deployment). **Ohne Neuveröffentlichung scheitert außerdem das Speichern eigener Fragen und eigener Spiele** (neue Knoten `hosts/{uid}/questions` und `hosts/{uid}/games`) **sowie das Speichern von Team-Icons** (neue Knoten `rooms/{code}/teamIcons` und `rooms/{code}/settings`); eingebaute Fragen und das Befüllen von Shows funktionieren trotzdem. |
| 2 | Firebase Auth | `lupfiii.github.io` fehlt in den autorisierten Domains. | Kein Einfluss auf anonyme/E-Mail-Anmeldung; relevant für spätere OAuth-Anbieter. | In der Konsole ergänzen. |
| 3 | Assets | Lizenz des ZatAmazer Voxel Treasure Pack liegt nur als Entwurf vor. | Rechtliche Unsicherheit für öffentliche Bereitstellung der abgeleiteten GLB-Modelle. | Rechte durch Auftraggeber bestätigen (`ASSET_MANIFEST.md` §6). |
| 4 | Audio | (erledigt 28.11.) 8 lizenzierte CC0-Titel integriert; Klang nur headless geprüft (Laden/Dekodieren), keine Hörprobe auf Zielgerät. | – | Generalprobe. |
| 5 | Tests | Nicht auf echten Geräten (iOS Safari, Android, Beamer, Intel-Mac) geprüft; Audio nur headless. | Unbekannte Gerätebesonderheiten. | Generalprobe nach `docs/TEST_PLAN.md`. |
| 6 | Regie | Stechen-Wiederholungen während einer laufenden Prüfung („Prüfung wiederholen“ im Regie-Eingriff) zählen bewusst nicht als Stechen. | Regie kann eine laufende Runde beliebig neu starten (beabsichtigt, kein Automatismus). | – |
| 7 | Teams | (erledigt 28.11.) Wappenbibliothek mit 156 game-icons.net-Symbolen ergänzt. | – | – |
| 8 | Content | Automatische Quellprüfung belegt nur, dass die Schlüsselbegriffe im Quellartikel stehen; sie ersetzt kein redaktionelles Lesen. | Einzelne Formulierungen können trotz bestandener Prüfung ungenau sein. | Im Fragenmanager prüfen/korrigieren; weitere Pakete ergänzen. |
| 9 | Eigenes Spiel | Punkte je Spieler, Bereitschaft je Spiel und eigene Medien-Uploads sind nicht umgesetzt (siehe `docs/CUSTOM_GAMES.md`). | Wertung nur auf Teamebene. | Bei Bedarf nachrüsten. |
