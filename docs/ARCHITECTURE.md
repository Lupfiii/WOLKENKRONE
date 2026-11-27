# Systemarchitektur (v2)

Stand 27.11.2026. Die v1-Architektur (lokaler Node-/Socket.IO-Server) ist in der Git-Historie (`0744110`) dokumentiert; Begründung des Wechsels in [MASTERPLAN.md §0](../MASTERPLAN.md).

## Überblick

```
GitHub Pages (statisch)          Firebase (Spark, kostenlos)
┌───────────────────────┐        ┌──────────────────────────────────────────┐
│ /tv/    TV-Bühne       │──────▶│ Authentication: anonym (TV/Spieler),     │
│ /admin/ Regie + Host   │◀─────▶│   E-Mail/Passwort + /admins (Regie)      │
│ /play/  Controller     │──────▶│ Realtime Database + Security Rules       │
└───────────────────────┘        └──────────────────────────────────────────┘
```

* **Keine Serverlogik:** Die Engine (`packages/core`) läuft im Browser der Regie (Host-Runtime). Die Security Rules machen den Host zur einzigen Instanz, die Spielzustand schreibt, und validieren alle Spielereingaben serverseitig.
* **Ein Code-Pfad offline:** Im LAN ohne Internet laufen dieselben Seiten gegen die Firebase-Emulatoren (`?emulator=<host>`), inklusive Regeln.

## Pakete

| Paket | Verantwortung | Abhängigkeiten |
|---|---|---|
| `contracts` | Zod-Schemas Schema 2: Projekt/Vorlage, Spielzustand (Firebase-sichere Defaults), Befehle, Eingaben, Präsenz, Protokoll | zod |
| `core` | Reiner Reducer `apply(state, command, ctx)`, Phasen-Graph, `nextAction`, Joker-Fenster, Punkte, `toPublic` | contracts |
| `content` | Mitgelieferte Vorlagen | contracts |
| `net` | Firebase-Init + Emulator, Serverzeit, Pfade, Host-Runtime, Client-API (Präsenz, Beitritt, Antworten, Buzzer, Joker) | firebase, core |
| `ui` | Designsystem (CSS + React-Komponenten), Sprites, Schriften | react |
| `graphics` | Atlas (2D-Kamera), Partikel (Canvas), 3D-Szenen (three.js, dynamischer Import), Inselmotive | three |
| `audio` | Audio-Engine (Busse, Kompressor, Hall, SFX), prozedurale Musik, FX→Klang | – |
| `apps/*` | Oberflächen je Rolle, gemeinsame Hooks | alle |

Abhängigkeitsrichtung: `apps → net/ui/graphics/audio → core → contracts`. Die Engine kennt weder Firebase noch React.

## Datenfluss eines Regiebefehls

1. UI ruft `runtime.dispatch(command)` (serialisiert; Doppelklicks laufen nacheinander und scheitern an der Engine oder an den Regeln).
2. `apply()` erzeugt den neuen Zustand (Serverzeit = `Date.now() + .info/serverTimeOffset`, Befehls-ID = UUID).
3. **Ein** Multi-Path-Update schreibt `host/state` (ohne Projekt), `public` (Projektion), `log/{id}` und `host/history/{rev}`.
4. Regeln prüfen: Schreiber = `meta/hostUid`, `rev` exakt +1, `log/{id}` neu, Protokoll-Revision = öffentliche Revision. Scheitert eine Prüfung, wird nichts geschrieben.
5. TV und Spieler empfangen `public` per Listener; die Regie den Host-Zustand.

## Spielereingaben

| Eingabe | Pfad | Regelprüfung |
|---|---|---|
| Beitritt | `players/{uid}` | Lobby oder Spätbeitritt, Lobby offen, Team existiert, Name 1–24, Felder whitelisted |
| Antwort | `answers/{qkey}/{uid}` | einmalig, `qkey` = aktuelle Frage, Runde offen, nicht pausiert, `startsAt ≤ now ≤ endsAt+1,5 s`, Team = eigenes |
| Buzzer | `buzz/{bkey}/winner` | einmalig (erster gewinnt atomar), Runde offen, Team nicht gesperrt, Name/Team = eigene |
| Joker | `jokerRequests/{id}` | Fenster des eigenen Teams offen (laut `public/teams/{t}/jokers/{j}/open`) |

Die Host-Runtime übersetzt Buzzer und Joker automatisch in Engine-Befehle (`buzzer.claim`, `joker.request`), zählt Antworten (`live/answered`) und schließt Runden bei Zeitablauf. Bei „Auflösen“ liest sie die Antworten (nur Host darf sie lesen) und übergibt sie im Befehl – dadurch bleibt die Auswertung deterministisch und protokolliert.

## Zeit

Countdown und Timer sind absolute Serverzeitpunkte (`startsAt`, `endsAt`). Jeder Client rechnet mit seinem Serverzeit-Offset; Pause speichert die Restzeit, Fortsetzen setzt neue Zielzeiten. Ein kurzer Ausfall der Regie stoppt keinen Countdown.

## Robustheit

* **Reconnect:** Firebase verbindet automatisch neu; Präsenz per `onDisconnect`; anonyme UID bleibt im Browser → gleicher Spieler nach Reload.
* **Wiederherstellung:** Zustand liegt vollständig in der Datenbank; TV setzt nach Reload ohne Klick fort und zeigt bereits gesehene Szenen im Endzustand (Effekt-IDs + Szenenspeicher).
* **Undo:** Ring der letzten 40 Zustände, mehrfach, nie vor den Showbeginn (`epoch`). Wiedergeöffnete Buzzer erhalten einen leeren Slot.
* **Konkurrenz:** Zwei Regiegeräte können sich nicht überschreiben (Revisionsregel); die Meldung fordert zum erneuten Versuch auf.

## Rendering

2D-Bühne (DOM/CSS, Canvas-Partikel) als Basis; three.js nur auf dem TV und nur für Höhepunkte (dynamischer Import). Qualitätsprofile: Kino (3D, alle Effekte), Sparsam (2D), Standbild (keine Bewegung); `prefers-reduced-motion` wird beachtet; 3D senkt bei < 30 fps die Auflösung. Alle Bühnenmaße sind relativ zur Bühnenbreite (`--u`) → gleiche Komposition auf Laptop, Beamer und 4K-TV.

## Audio

Nur das TV spielt Ton. Busse Master/Musik/Effekte, Kompressor, generierter Hall, Ducking bei Fanfaren, Crossfade zwischen Stimmungen, Spannung steigt mit ablaufendem Timer. Die Regie steuert Pegel, Stummschaltung, Stimmung und Einzel-Cues.

## Build und Auslieferung

Vite Multi-Page mit relativer Basis (`./`), eigene Chunks für React, Firebase und three.js, keine Base64-Einbettung. `404.html` leitet Kurzlinks (`/tv/CODE`, `/play/CODE`) weiter. CI/CD: `.github/workflows/pages.yml`.
