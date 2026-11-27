# UI und visuelle Identität (v2)

**Leitidee:** „Geschmiedetes Gold über leuchtenden Wolken.“ Helle, atmosphärische Himmelsbühne (eigene Inselmotive, Nebel, Lichtstrahlen) mit dunklen, goldgerahmten Schmiedeplatten (Cinder UI) als Bedien- und Informationsebene. Glut-Akzente für Aktion und Spannung, Teamfarben für Banner, Flaggen, Punkte.

## Designsystem (`packages/ui`)

| Bereich | Festlegung |
|---|---|
| Farben | Leere `#08070a–#3a3241`, Gold `#fff0c4/#e6c98a/#b58d49/#7a5a2c`, Glut `#ffc266/#ff8a2b/#e2521a`, Himmel `#e4eef3–#0e1a26`, Text `#ede6da`/`#ada6b5`, Status ok/warn/danger/info |
| Schrift | Cinzel (Titel, Inschriften), Lora (Fragen, Erzähltext), Inter (Bedienung, Zahlen tabellarisch) – lokal, OFL |
| Abstände | 4/8/12/16/24/32/48/64 px |
| Bewegung | `--wk-ease-out/-in-out/-spring`, Dauern 120–1600 ms; `prefers-reduced-motion` reduziert alles |
| Rahmen | 9-Slice per Pseudo-Element (`.wk-frame::before`) aus Cinder-Sprites, skaliert über `--s` (TV ≈ Bühnenbreite/2133, Regie 0,52, Smartphone 0,5) |
| Formen | Gefaste Ecken, Rauten (Wappen, Pips, Optionsbuchstaben), keine generischen Glaskarten |

**Komponenten:** `Button` (Glut = Primär, Eisen = Sekundär, Geist = Tertiär, Mini für dichte Listen; Zustände normal/hover/pressed/focus/disabled/busy), `IconButton`, `Panel` (Fenster, Kopfzeile, Glut, Gold, Einlage, Dialog, Toast), `Ribbon`, `Titlebar`, `Divider`, `Icon` (72 Glyphen, Gold/Weiß/einfärbbar), `TeamCrest`, `Bar`, `Pips`, Formularelemente, `Dialog` + `useUi().confirm` (Sicherheitsabfragen), Toasts.

## Show-Display (TV)

16:9-Bühne, alle Maße relativ zur Breite (`--u`), lesbar auf 3 m. Keine Bedienelemente außer einmaliger Aktivierung und ausblendender Bildschirmoptionen (Grafikprofil, Vollbild, Tontest). Szenen je Phase (siehe GAME_DESIGN), Overlays für Joker, Buzzer, Richtig/Falsch, Punktkorrektur, Pause und Verbindungsverlust. Punktetafel mit Wappen, Gebietswimpeln und Punktzahl.

## Regie

Dichtes, ruhiges Pult: Kopfzeile (Raum, Phase, Live, Revision, TV öffnen, Pause, Rückgängig), links Reiseroute + Punkte, Mitte Live-Vorschau + **eine** Hauptaktion + Prüfungssteuerung (Spickzettel, Timer, Buzzer-Wertung, Ergebnis) + Joker, rechts Einladung (QR) + Spieler + Geräte, unten Audio, Protokoll, Show-Editor, Show-Steuerung. Destruktive Aktionen immer mit Dialog. Responsiv bis Tablet/Smartphone (Hauptaktion klebt unten).

## Controller (Smartphone)

Nur phasenrelevante Elemente, Touch-Ziele ≥ 56 px, Daumenzone unten, Teamfarbe als Grundton. Beitritt (Code/QR, Name, Teamkarten), Bereitschaft, Antworttafeln A–D, Schätzfeld mit Zahlentastatur, großer Buzzer in Teamfarbe, Timer-Orb, Jokerfach (Seltenheitsrahmen je Joker), Ergebnis- und Siegeransichten, Offline-Hinweis, Wake-Lock, Haptik statt Ton.

## Inszenierung und Animation

Kamerafahrt und Zoom im Atlas, Flaggenhissung, Pergament-Entrollen, Countdown-Zahlen, Joker-Kartenflip, Konfetti/Goldstaub (Canvas), 3D-Höhepunkte (Truhe öffnet sich mit Münzregen, Königstruhe mit Schlüssel und Portal, Krone sinkt aufs Kissen, kreisende Gebietsschlüssel, Dungeon-Arena mit Feuerschalen, Schatzkammer). Nach Reload/Reconnect zeigt das TV bereits gesehene Szenen im Endzustand.
