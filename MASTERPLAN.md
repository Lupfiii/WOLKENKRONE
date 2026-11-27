# NEXUS STUDIO — Masterplan v1.0
Stand: 26.11.2026 | Status: Konzept beschlossen, Implementierung ausstehend

## Vision
NEXUS STUDIO ist eine lokal betriebene, modulare Plattform zur Erstellung und Durchführung eigener Gameshows. WOLKENKRONE ist die erste Show. Zwei Teams reisen durch schwebende Königreiche und kämpfen um die Krone. Ziel ist cineastische AAA-Optik, nicht eine garantierte Echtzeit-AAA-Leistung.

## Verbindliche Entscheidungen
| Bereich | Festlegung |
|---|---|
| Design | Adventure World |
| Spielprinzip | Gebietseroberung |
| Welt | Schwebende Inseln, unterschiedliche Königreiche |
| Karte | Lineare gemeinsame Reise, sequenzielle Freischaltung |
| Punkte | Steigende Inselpunktwerte |
| Teams | Zwei feste, konfigurierbare Teams |
| Joker | Gleicher Startbestand, jeder Joker einmalig |
| Inseln | Drei Prüfungen, Best of Three |
| Finale | Fünf Prüfungen, höchster Inselpunktwert |
| Intro | Cineastisches Abenteuer |
| Eroberung | Flaggenhissung in Teamfarbe |
| Regie | Professionelles Director Studio |
| Smartphone | Vollständige Companion-App je Teilnehmer |
| Plattform | Modulare Gameshow Engine |
| Namen | WOLKENKRONE / NEXUS STUDIO |
| Grafik | AAA-Ziel, hybride austauschbare Renderer |
| Speicherung | Lokal, keine Cloud-Pflicht |
| Spiele | Bibliothek, Vorlagen, visueller Builder, Code-Erweiterungen |
| Moderation | Smart Director, manuell/halbautomatisch/automatisch |
| Audio | Audio Studio, adaptive Musik, Sprache, Effekte |
| Workflow | ChatGPT, Codex, Git, lokale Live-Vorschau |
| Strategie | Vertical Slice Development |

## Produktgrenzen
Vier Oberflächen: Creator Studio, Director Studio, Show Screen und Companion. Zentrale autoritative Core Engine. Inhalte und Regeln sind konfigurierbar; neue programmierte Mechaniken benötigen weiterhin Code. Offline-Betrieb im lokalen WLAN; Internet nur optional für Entwicklung und Beschaffung von Medien.

## Erste Zielversion (Vorschlag)
Zwei reguläre Inseln plus Finale, zwei Teams, drei wiederverwendbare Spieltypen (Quiz, Buzzer, reale Challenge), einfache 3D-Platzhalter, lokale Speicherung, echte Geräteverbindung, manuelle Regie und erste Automatik. Ein vollständiger Durchlauf ist wichtiger als Grafikqualität. Kein fertiger AAA-Renderer, kein vollständiger visueller Builder in 0.1.

## Offene Entscheidungen
Inselanzahl und Namen, konkrete Punktwerte, Jokerarten und Anzahl, Umgang mit 2:0, Gleichstand im Gesamtergebnis, Spielerzahl, Moderatorfigur und Stimme, finale Medien, Budget und Zielhardware. Vorgeschlagene Defaults stehen in GAME_DESIGN.md; vor produktiver Nutzung bestätigen. Namens- und Lizenzprüfung ausstehend.

## Dokumentation
AGENTS.md enthält Arbeitsregeln. docs/ enthält Architektur, Game Design, UI Design, Datenmodell, Roadmap, Aufgaben und Tests. README.md beschreibt den Einstieg. Der Umsetzungsstand und die Startbefehle für den ersten ausführbaren Slice stehen in README.md.
