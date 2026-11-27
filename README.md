# NEXUS STUDIO · WOLKENKRONE

Lokaler Prototyp für eine Gameshow mit zwei Teams. Entwickelt und gebaut auf macOS Monterey 12.7.6, Intel x86_64 und Node.js 22.23.5. Alle Befehle im Projektordner ausführen. Die Installation benötigt Zugriff auf die npm-Registry. Der Showbetrieb läuft offline im lokalen Netz.

## Start

```bash
npm ci --cache .npm-cache
npm run dev
```

Für die Show mit einem einzigen lokalen Server und vorab gebauten Browserdateien:

```bash
npm run build
npm start
```

Mit dem **Regieschlüssel aus dem Terminal** Creator und Director öffnen. Standardmäßig wird der Schlüssel bei jedem Serverstart neu erzeugt. Er kann bei Bedarf über die Umgebungsvariable `NEXUS_OPERATOR_KEY` gesetzt werden. Entwicklungs- und Produktionsserver verwenden dieselben Daten und denselben Backend-Port. Jeweils einen Server starten und mit Strg+C beenden.

| Oberfläche | Entwicklung | Produktion |
|---|---|---|
| Creator Studio | [localhost:5173/creator](http://localhost:5173/creator) | [localhost:3000/creator](http://localhost:3000/creator) |
| Director Studio | [localhost:5173/director](http://localhost:5173/director) | [localhost:3000/director](http://localhost:3000/director) |
| Show Screen | [localhost:5173/show](http://localhost:5173/show) | [localhost:3000/show](http://localhost:3000/show) |
| Companion | [localhost:5173/companion](http://localhost:5173/companion) | [localhost:3000/companion](http://localhost:3000/companion) |
| Health | [localhost:5173/health](http://localhost:5173/health) | [localhost:3000/health](http://localhost:3000/health) |

Smartphones mit demselben WLAN verbinden. Die lokale IP des Macs in den Netzwerkeinstellungen ablesen und `http://<Mac-IP>:3000/companion` öffnen. Im Entwicklungsmodus Port 5173 verwenden. Den sechsstelligen Session-Code zeigt Director in der Lobby an. Den Show Screen auf dem Ausgabedisplay öffnen und dort „Vollbild“ wählen. HTTP ist für den Betrieb in einem vertrauenswürdigen lokalen Netz vorgesehen. Keine öffentliche Portfreigabe. Bei Verbindungsproblemen Firewall und WLAN-Client-Isolation prüfen.

## Erste Show

1. **Creator** öffnen. Vorlage auswählen, Namen, Teamfarben, Inselnamen, steigende Punktwerte und Prototyp-Regeln bearbeiten und speichern. „Neue Lobby starten“ übernimmt die gespeicherte Vorlage in eine eigene Sitzung.
2. **Companion** öffnen. Mit Name, Team und Session-Code beitreten und Bereitschaft melden. Beim erneuten Öffnen im selben Browser wird dieselbe Spielerverbindung wiederhergestellt.
3. **Director** öffnen. Intro, Karte und Prüfungen starten. Für jede manuell moderierte Prüfung den Sieger bestätigen. Bei Gleichstand kann die Regie die Prüfung wiederholen. Die Show lässt sich pausieren und fortsetzen.
4. Bei einer Eroberung erscheinen Teamflagge und Inselpunkte auf dem **Show Screen**. Die Regie schaltet die nächste Insel frei. Die Karteninseln lassen sich für Details auswählen. Die letzte Insel ist das Finale. Die Gesamtwertung bestimmt die Siegerehrung.

Die Startvorlage enthält zwei reguläre Inseln mit Best of Three und ein Finale mit Best of Five. Die Defaults sind Avalon (1), Anubis (2) und Himmelszitadelle (3). Eine sichere Mehrheit beendet standardmäßig die Insel. Bei Gesamtgleichstand entscheidet eine separate Prüfung ohne zusätzliche Inselpunkte. Die beiden Optionen lassen sich in Creator ändern. Änderungen greifen beim Start einer neuen Lobby.

## Lokale Daten

Der Server speichert die Projektbibliothek, den aktiven Spielstand, Spielerzuordnungen und das Ereignisprotokoll in `data/studio.json`. Ein Neustart lädt diesen Zustand automatisch. Eine neue Lobby ersetzt die aktive Sitzung und erzeugt einen neuen Session-Code. Zur manuellen Sicherung die Datei bei gestopptem Server kopieren. Reconnect-Tokens werden serverseitig gehasht gespeichert. Das Verzeichnis `data/` ist von Git ausgeschlossen.

## Entwicklung und Prüfung

```bash
npm run check
npm test
npm run build
```

Der Integrationstest verwendet einen temporären Projektunterordner und einen lokalen TCP-Port. Die Module und Zuständigkeiten sind in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) beschrieben.

## Offen

Geräte-Generalprobe mit zwei Smartphones und Beamer, QR-Join, Spielmodule für Quiz/Buzzer/Challenge, Timer und detaillierte Prüfungsphasen, Joker, Audio und Automatisierung. SQLite, Migrationen und automatische Backups folgen. Der Kartenrenderer verwendet lokale CSS-Grafik und eine austauschbare React-Schnittstelle. WebGL/3D, hochwertige Medien, Finalanimation und Hardwaremessungen stehen aus. Creator bietet bisher Vorlagenverwaltung und die Bearbeitung vorhandener Inseln. Visueller Builder, Verwaltung von Prüfungen und Medien sowie getrennte Creator- und Director-Zugänge folgen.
