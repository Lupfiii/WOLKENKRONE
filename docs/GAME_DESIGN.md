# WOLKENKRONE — Game Design
## Ablauf
Lobby mit zwei festen Teams, Namen/Farben/Wappen und Spielern. Cineastisches Intro, gemeinsame lineare Reise. Inseln bleiben verborgen/gesperrt bis zur Freischaltung. Jede normale Insel hat drei Prüfungen; Sieger des Best of Three erobert das Gebiet, Flagge bleibt sichtbar, gesamte Inselpunkte werden einmalig vergeben. Finale mit fünf Prüfungen und höchstem Punktwert; Gesamtsieger nach Summe der Inselpunkte, nicht automatisch Finalgewinner.

## Vorschlagsdefaults (nicht beschlossen)
Prototyp: Avalon (1 Punkt), Anubis (2), Himmelszitadelle (3). Bei 2:0 dritte Prüfung überspringen; optional als Ausstellung ohne Einfluss. Finale Best of Five, bei drei Siegen beendet. Gesamtgleichstand durch separate Entscheidungsprüfung ohne zusätzliche Inselpunkte. Gleichstand einer Prüfung: Wiederholung oder Regieentscheid nach vorher definierten Regeln. Punktwerte müssen konfigurierbar und ansteigend sein. Finale soll spannend bleiben; ein Comeback ist nicht garantiert.

## Joker
Gleicher Bestand pro Team, einmalige Verwendung je Joker. Vorschläge: Zusatzzeit, Hinweis, Wiederholung (nur kompatible Spiele). Anzahl, Wirkung, Aktivierungsfenster, Konfliktregeln und Berechtigungen offen. Keine automatische Doppelpunktregel ohne Bestätigung. Jokerverbrauch serverseitig atomar.

## Spielbibliothek
Quiz (Fragen, Optionen, richtige Antwort, Zeit, Rundenzahl), Buzzer (Freigabe, erster akzeptierter Eingang, Regieentscheidung), reale Challenge (Regeln, Timer, manuelle Siegerbestätigung). Später Schätzen, Gedächtnis, Musik, Labyrinth, Teamwork. Spielinterne Punkte getrennt von Inselpunkten. Jede Prüfung liefert eindeutigen Sieger oder definierten Tie-Status.

## Game Creator
Vorlagen und konfigurierbare Bausteine: Intro, Regeln, Medien, Timer, Eingabe, Auswertung, Ergebnis. Visueller Builder später mit validiertem Ablaufgraph. Eigene Code-Plugins nur vertrauenswürdig lokal installieren, keine beliebigen Skripte aus Projektimporten ausführen.

## Weltvorschläge
Avalon (Mittelalter), Anubis (Ägypten), Sakura (Japan), Asgard (nordisch), Xibalba (Maya), Olympus (Griechenland), Himmelszitadelle (Finale). Namen, Anzahl und kulturelle Gestaltung noch nicht final. Keine Inselzahl im Core festlegen.
