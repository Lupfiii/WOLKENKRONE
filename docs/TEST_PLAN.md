# Test- und Abnahmeplan
Unit: Best of Three/Five, Punktvergabe genau einmal, Gleichstand, Jokerverbrauch, erlaubte Übergänge, Timerpause. Integration: ungültige Rollen/Befehle, doppelte Command-ID, veraltete Revision, private Antworten, Wiederverbindung, SQLite-Rollback, Neustart. UI: Touch, 16:9, Vollbild, reduzierte Bewegung, Audio-Freigabe. Performance: Framezeit, Speicher, Asset-Ladezeit auf realer Zielhardware messen. Keine behaupteten Benchmarks ohne Messung.

## Generalprobe 0.1
1. Server starten, Projekt öffnen, Session erzeugen.
2. Zwei Smartphones per QR verbinden, Teams zuweisen, Show Screen auf zweitem Display öffnen.
3. Intro und erste Insel starten, Quiz/Buzzer/Challenge spielen, Sieger bestätigen.
4. Doppelte Eingabe senden: keine doppelte Wertung. Spieler trennen und wieder verbinden.
5. Insel erobern, Flagge/Punkte auf allen Geräten prüfen. Zweite Insel freischalten.
6. Server kontrolliert neu starten; gespeicherten Stand wiederherstellen, Timer prüfen.
7. Finale und Siegerehrung durchführen, Gesamtsieger gegen manuelle Rechnung prüfen.
8. Regie-Override, Pause, Notfallansicht und lokale Sicherung testen.

Abnahme: keine verlorenen oder doppelten Punkte, konsistente Zustände, keine unberechtigten Aktionen, vollständiger Ablauf ohne Internet. Die Geräte-Generalprobe steht aus.

## Prüfstand Auftrag 001

Auf macOS Monterey 12.7.6 (Intel) mit Node.js 22 waren Typprüfung und Produktionsbuild erfolgreich. Drei automatisierte Tests decken Spielphasen, Best-of-Regeln, Pause, Gleichstände, Rollen, doppelte und veraltete Befehle, Live-Snapshots, Wiederverbindung, Projektvorlagen und Neustart ab. HTTP- und Socket-Smoke-Tests waren auf beiden Betriebsports erfolgreich. Visuelle Abnahme im Browser, Tests mit echten Smartphones und Beamer sowie Performance-Messungen stehen aus.

## Prüfstand Cinematic World

Auf Monterey 12.7.6 (Intel) mit Node 22.23.5 wurden Typprüfung, Vite-Produktionsbuild, Serverbuild und sechs automatisierte Tests ausgeführt. Die Tests decken zusätzlich das Einlesen eines alten laufenden Spielstands, das Ergänzen der Vorlagenbibliothek, ungültige Grafikparameter und die vollständige Sieben-Reiche-Reise ab.

Der lokale Chrome-Abnahmetest verwendet einen eigenen Server mit temporärer Datendatei. Er öffnet den gebauten Show Screen bei 1440 × 810, startet die Präsentation, wechselt das Profil, lädt die Seite neu und verfolgt echte Regiebefehle über Socket.IO. Er prüft zwei Teamauftritte, die Zahl freigeschalteter Inseln, die Eroberung, das Hochformat bei 390 × 844 und den Gesamtsieg. Die Screenshots dokumentieren sieben Stationen vom Titel bis zur Krönung. Der Lauf erfolgt im Headless-Modus mit deaktivierter GPU. Die Beamerabnahme, reale WLAN-Smartphones, Safari-Vollbild und die Messung der Bildrate auf dem Ausgabegerät stehen aus.
