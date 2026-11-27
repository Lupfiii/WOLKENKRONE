# Systemarchitektur
## Vorgeschlagener Stack
React + TypeScript + Vite; Node.js; Socket.IO; SQLite; Three.js als erster Renderer; Web Audio API; Git. Blender und FFmpeg optional für Assets. Konkrete Versionen nach Hardwareprüfung festlegen. Unreal/andere Renderer später über Adapter, keine Abhängigkeit des Core.

## Monorepo-Zielstruktur
```
apps/{creator,director,show,companion}
packages/{core,contracts,graphics,audio,games,automation}
server/
projects/wolkenkrone/
 tests/
 docs/
```
## Zuständigkeiten
Core: deterministische Regeln und Zustandsmaschine. Server: Rollen, Validierung, Befehlsverarbeitung, Persistenz und Broadcast. Renderer: Szenen aus Zustandsdaten, meldet Abschluss mit Szenen-ID; Timeout/Fallback. Audio: lokale Assets, Mixer, Cues. Game Plugins: versionierte Schnittstelle für Setup, Eingaben, Auswertung, Darstellung und Cleanup. Creator bearbeitet Projektvorlagen, Director aktive Sessions.

## Netzwerk
HTTP für Assets und Projektzugriff, Socket.IO für Befehle und Events. Join per QR-Code mit lokaler URL und Session-Code. Rollen: Admin/Creator, Director, Show (read-only), Player (eigene Eingaben). Server prüft Berechtigungen und Phase. Zufällige Session-/Reconnect-Tokens, Rate Limits, keine öffentlichen Ports. Private Antworten nur an berechtigte Clients; öffentliche Ansicht separat projizieren.

## Protokoll (Entwurf)
Command: id, sessionId, expectedRevision, type, payload. Actor aus authentifizierter Verbindung. Event: id, revision, type, timestamp, payload. Ack: commandId, accepted, revision, errorCode. Server dedupliziert IDs, verarbeitet seriell, speichert atomar und sendet autorisierte Projektionen. Bei Reconnect Snapshot + Revision, danach neue Events. Timer über serverseitige Deadline; Pause speichert Restzeit. Buzzer nach serverseitigem Eingang, Latenzgrenzen transparent, keine behauptete absolute Fairness.

## Zustandsmaschine
Lobby → Intro → Karte → Inselintro → Regeln → Bereitschaft → Countdown → Prüfung → Auswertung → Ergebnis → weitere Prüfung oder Eroberung → Karte → Finale → Siegerehrung → Ende. Pause als übergeordneter Zustand; Regie kann erlaubte Übergänge erzwingen, protokolliert. Animationen blockieren nie unbegrenzt. Session-Abbruch und Wiederaufnahme explizit.

## Rendering
Adapter: loadScene, transition, updateState, playCue, dispose; Fehler liefern Fallback. WebGL-Platzhalter zuerst, später hochwertige glTF-Modelle, LOD, Texturkompression, vorberechnete Sequenzen. 1080p/30 fps als vorläufiges Ziel auf ausgewählter Zielhardware, erst messen. Low-Profil und statische Notfallansicht. MacBook 2015 nicht als AAA-Zielhardware voraussetzen.

## Audio und Automatisierung
Busse Master/Musik/SFX/Sprache/Ambiente, Lautstärke, Mute, Ducking, Crossfade. Adaptive Intensität aus Timer und Spielphase. Audio-Freigabe durch Benutzerinteraktion. Smart Director pro Aktion auto/confirm/manual; reale Ergebnisse bestätigen, automatische Auswertung nur bei geeigneten Spieltypen. Regie-Override hat Vorrang; keine doppelten Timer oder Cues.

## Stand des ersten Entwicklungsauftrags

Der gemeinsame Vite-Einstieg in `apps/web` bündelt vier getrennte Oberflächenmodule. In Entwicklung leitet Vite HTTP-Health und Socket.IO an den Node-Server weiter. In Produktion liefert der Node-Server auch den Vite-Build aus. Beide Betriebsarten verwenden dieselbe Origin für Seiten und Socket.IO. Die Installation nutzt ein gemeinsames npm-Lockfile im Projektordner.

`packages/contracts` validiert Vorlagen, Verbindungsdaten, Befehle, Bestätigungen und Snapshots. `packages/core` enthält die deterministischen Übergänge und leitet Inselpunkte aus Eroberungen ab. `server` entscheidet über Rollen, Sequenz und Persistenz. Creator und Director teilen im Prototyp einen Regieschlüssel. Spieler treten mit Session-Code bei und erhalten ein zufälliges Reconnect-Token. Öffentlich werden der Showzustand und die Summen übertragen. Session-Code, Vorlagenbibliothek und Bereitschaftsübersicht sind der Regie vorbehalten. Eigene Spielerdaten erhält nur der jeweilige Spieler.

Die erste Zustandsmaschine umfasst Lobby, Intro, Karte, manuelle Prüfungen, Eroberung, optionale Entscheidungsprüfung, Siegerehrung und Ende. Pause sperrt die spielbezogenen Übergänge. Die nächste Insel wird erst nach Abschluss der vorherigen sichtbar. Der Server verarbeitet Befehle seriell und sendet nach erfolgreicher Speicherung einen rollenabhängigen Snapshot. Revision und Befehls-ID erlauben die Erkennung veralteter und wiederholter Befehle.

Die lokale Speicherung verwendet im ersten Slice eine versionierte JSON-Datei mit atomarem Ersetzen auf demselben Dateisystem für Zustand und Ereignisprotokoll. Der Betrieb ist auf eine Serverinstanz pro Datendatei ausgelegt. SQLite und Migrationen bleiben Folgeschritte. Die Projektvorlage ist in `projects/wolkenkrone/project.json` hinterlegt, der beim Sitzungsstart kopierte Projektstand wird separat gespeichert.

`packages/graphics` definiert den Kartenrenderer als austauschbare React-Komponente mit einer Szenenprojektion und einem Auswahlereignis. Der CSS-Renderer stellt Inseln, Freischaltung und Teamflaggen dar. Die Show bleibt bei deaktivierten Animationen bedienbar. Ein künftiger WebGL-Renderer kann dieselbe Projektion verwenden. Der erweiterte Adapter für Szenenübergänge und Medien-Cues bleibt Teil der Zielarchitektur.

## Cinematic World

`packages/graphics/Atlas.tsx` projiziert die Inseln des Session-Snapshots auf eine gemeinsame Kartenfläche. Wege, Flaggen und Inselmotive fahren in derselben Kamera mit. Show und Regievorschau verwenden diesen Renderer. Beim Start im Show Screen wirken Vollbild und Grafikprofil lokal. Teamvorstellung, Freischaltung, Eroberung und Krönung folgen ausschließlich dem Serverzustand.

`tools/art/raster.mjs` projiziert Dreiecke mit Tiefenpuffer, gerichteter Beleuchtung und Schattenkarte. `node tools/art/kingdoms.mjs` erzeugt sieben freigestellte PNG-Motive. `node tools/art/sky.mjs` erzeugt den atmosphärischen Hintergrund. Beide Befehle laufen im Projektordner mit Node.js. Im Showbetrieb lädt Vite die vorgerenderten Bilder als versionierte Assets. Der statische Modus verwendet dieselbe Kameraposition und blendet jede neue Phase direkt ein. Der Browser muss keine Geometrie berechnen.

Die zusätzlichen Felder `scenery`, `islands[].accent` und `islands[].position` sind optionale Erweiterungen von Schema 1. Alle alten Realm-Werte bleiben gültig. Für Projekte ohne Grafikfelder bestimmen validierte Standardwerte und eine aus der Inselzahl abgeleitete Anordnung das Bild. Die Bibliothek ergänzt fehlende mitgelieferte Vorlagen anhand ihrer ID. Sie schreibt ihre Ergänzungen mit der nächsten atomaren Speicherung. Bestehende Vorlagen und die aktive Sitzung sind separat versionierte Daten innerhalb derselben Datei.
