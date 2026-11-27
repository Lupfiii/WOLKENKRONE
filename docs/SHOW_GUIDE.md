# Regie-Leitfaden für den Showabend

## Aufbau (30 Minuten vorher)

| Gerät | Aktion |
|---|---|
| TV / Beamer + Laptop (HDMI) | `…/tv/?room=CODE` öffnen (in der Regie „TV öffnen“) → **Show starten** (aktiviert Ton und Vollbild). Ruhemodus/Bildschirmschoner des Laptops ausschalten, Lautstärke am TV einstellen, „Ton testen“ in den Bildschirmoptionen (Zahnrad, erscheint bei Mausbewegung). |
| Regie (Laptop/Tablet) | Anmelden → Show anlegen → Raumcode notieren. Live-Vorschau zeigt das TV-Bild. |
| Smartphones | QR-Code auf dem TV scannen oder `…/play/` + Raumcode. Name + Team wählen → „Ich bin bereit“. |
| Requisiten | Je nach Vorlage (Live-Challenges): Pappbecher, Toilettenpapier, Essstäbchen + Gummibärchen, Augenbinde, Papier, Münzen. |

**Prüfen:** Regie → „Geräte“ zeigt *TV verbunden* und alle Smartphones. Spielerliste zeigt alle Namen mit grünem Punkt.

**Grafikprofil:** Auf schwacher Hardware (älterer Intel-Mac, Smart-TV-Browser) in den Bildschirmoptionen „Sparsam“ wählen (2D statt 3D). Die 3D-Szenen senken bei Ruckeln automatisch die Auflösung.

## Ablauf

Die große Schaltfläche **„Weiter: …“** führt immer zum nächsten sinnvollen Schritt; ihre Beschriftung sagt, was passiert. Alles Weitere erscheint nur, wenn es gebraucht wird.

1. **Lobby** – warten, bis alle bereit sind; optional „Lobby sperren“.
2. **Intro → Teams → Weltkarte** – je ein Klick, das TV inszeniert.
3. **Inselintro** – Teams können jetzt die *Doppelkrone* anfragen (erscheint als Anfrage im Joker-Modul → Bestätigen/Ablehnen).
4. **Prüfungsvorstellung** → **Prüfung starten** (Countdown 3-2-1 auf allen Geräten).
   - *Quiz/Schätzen:* Antworten kommen auf den Smartphones; Zähler „x / y geantwortet“. „Antworten schließen“ (oder Zeitablauf) → **Auflösen** → nächste Frage → **Prüfungsergebnis zeigen**.
   - *Buzzer:* Frage vorlesen (Spickzettel zeigt Frage und Lösung). Wer zuerst drückt, erscheint groß auf dem TV → **Richtig** / **Falsch** (Falsch sperrt das Team, der Buzzer öffnet für die anderen).
   - *Live-Challenge:* Timer läuft auf dem TV; danach Sieger-Team anklicken.
   - *Mehrheitsfrage:* Alle stimmen geheim und **ohne Absprache** ab. „Abstimmung schließen“ → **Stimmen auszählen**: Das TV zeigt die Stimmverteilung, die Mehrheit gilt als richtig.
   - Joker *Zeitkristall* und *Orakel* können Teams während offener Runden anfragen.
5. **Ergebnis** – bei Bedarf „Korrektur: Team …“. Verlierer können die *Zweite Chance* anfragen.
6. **Eroberung → Belohnung** – Flagge, Truhe, Punkte.
7. Nach der vorletzten Insel: **Finale freischalten** → Finale (Best of Five).
8. **Gesamtwertung** → Krönung → **Show beenden** (Abspann).

## Eingriffe und Notfälle

| Situation | Vorgehen |
|---|---|
| Falsch geklickt | **Rückgängig** (mehrfach möglich, nie vor den Showbeginn). Spielereingaben bleiben gespeichert. |
| Punkte stimmen nicht | Punkte → **Korrigieren** (+/−, Grund ist Pflicht und steht im Protokoll). |
| Prüfung unentschieden | Hauptaktion „Prüfung wiederholen“ oder „Regie-Eingriff → Sieg …“. Ohne Mehrheit nach allen Prüfungen: Stechen oder „… erobert“. |
| Pause nötig | **Pause** (Timer frieren ein, Smartphones zeigen „Pause“). **Fortsetzen** stellt die Restzeit wieder her. |
| Smartphone weg/abgestürzt | Seite neu öffnen – gleicher Browser = gleiche Person, Stand bleibt. Neues Gerät: neu beitreten (bei erlaubtem Spätbeitritt). |
| TV/Laptop abgestürzt | `…/tv/?room=CODE` neu öffnen. Der laufende Stand erscheint sofort, ohne bereits gezeigte Animationen zu wiederholen. Ton nach einem Klick. |
| Regie-Laptop abgestürzt | Auf beliebigem Gerät anmelden → Raum öffnen. Spielstand, Protokoll und Timer laufen weiter. |
| Person stört | Spieler → **Entfernen** (kann nichts mehr eingeben). „Zulassen“ macht es rückgängig. |
| Zeit drängt | Show-Steuerung → **Zur Siegerehrung springen** (aktueller Punktestand zählt). |
| Zwischenstand, Karte oder Pausenbild zeigen | **Szene einblenden** → *Zwischenstand*, *Weltkarte* oder *Logo / Pausenbild* (auch während der Pause). Ein zweiter Klick oder **Ausblenden** beendet die Einblendung; das nächste „Weiter“ ebenfalls. |
| Spielstand sichern | Show-Steuerung → **Spielstand sichern (JSON)**: lädt Spielstand, Spieler und Revision als Datei herunter (Nachweis bei Streitfällen, Backup vor riskanten Eingriffen). |
| Internet fällt aus | Geräte zeigen „Verbindung wird wiederhergestellt“; Firebase synchronisiert automatisch nach. Für Orte ohne Internet: lokaler Emulator-Betrieb (README). |

## Nach der Show

„Neue Show im Raum“ startet erneut mit denselben Spielern; „Raum schließen“ löscht alle Daten des Raums – vorher bei Bedarf **Spielstand sichern (JSON)**. Eigene Inhalte über „Show bearbeiten → JSON exportieren/als Vorlage speichern“ sichern.
