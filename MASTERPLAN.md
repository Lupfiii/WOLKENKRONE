# NEXUS STUDIO · WOLKENKRONE — Masterplan v2.0

Stand: 27.11.2026 · Grundlage: Master Development Directive (Auftrag „NEXUS STUDIO – WOLKENKRONE“) · Vorgängerplan v1.0 vom 26.11.2026 (Git-Stand `0744110`).

**Umsetzungsstand (27.11.2026):** Phasen 1–7 implementiert und automatisiert getestet (Lint, Typen, 12 Unit-, 8 Regel-, E2E-Test mit 6 Geräten). Offen: Firebase-Einrichtung in der Konsole, GitHub-Schreibzugriff/Merge für das Pages-Deployment, Generalprobe auf Zielhardware. Details und Blocker: [PROGRESS.md](PROGRESS.md).

Statuslegende: **[K]** kritisch für eine spielbare Show · **[P]** professionelle Verbesserung · **[O]** optionale Erweiterung.

---

## 0. Beschlussänderungen gegenüber v1.0 (bewusst, nicht stillschweigend)

| Bereich | v1.0 (26.11.) | v2.0 (27.11., Auftraggeber-Direktive) | Begründung |
|---|---|---|---|
| Netzwerk & Autorität | Lokaler Node-Server mit Socket.IO als Autorität | **Firebase Realtime Database**; Autorität = Spielleitungs-Gerät (Host) + **Firebase Security Rules** | Direktive verlangt Firebase und GitHub Pages (statisches Hosting, kein Dauer-Server). |
| Hosting | `npm start` auf dem Show-Laptop | **GitHub Pages** (statisch, Vite Multi-Page-Build) | Direktive §17. |
| Offline-Betrieb | Kern-Anforderung | Bleibt möglich: **Firebase Emulator Suite im LAN** (`npm run lan`) mit identischem Code | Keine zweite Transportschicht pflegen; Regeln gelten auch offline. |
| Speicherung | `data/studio.json` | Room-Zustand in RTDB, Vorlagen gebündelt, eigene Vorlagen als JSON-Export/Import + optional in RTDB des Admins | Persistente Sessions über Geräte hinweg. |
| Rollen | Regieschlüssel aus dem Terminal | **Firebase Auth**: Admin per E-Mail/Passwort + Allowlist `/admins/{uid}` (nur in der Konsole setzbar); Spieler/TV anonym | Clientseitig gewählte Rollen verleihen keine Rechte (§16). |

Unverändert gelten: Adventure-World-Design, Gebietseroberung, lineare Reise mit sequenzieller Freischaltung, steigende Inselpunkte, gleicher Joker-Startbestand mit Einmalnutzung, Best of Three / Finale Best of Five, Flaggenhissung in Teamfarbe, Gesamtsieg nach Inselpunkten, Entscheidungsprüfung bei Gleichstand (konfigurierbar).

Der Socket.IO-Server (`server/`), die alten v1-Verträge und die Creator-Oberfläche werden durch die v2-Architektur ersetzt. Sie bleiben in der Git-Historie (`0744110`) vollständig erhalten. Die Kunst-Pipeline (`tools/art`), die vorgerenderten Inselmotive und der Atlas-Renderer werden weiterverwendet und ausgebaut.

---

## 1. Zusammenfassung des aktuellen Projektzustands (Bestandsanalyse)

**Repository:** `Lupfiii/WOLKENKRONE` (öffentlich), Branches `main` und `claude/wonderful-allen-hu4qtw` auf identischem Stand. 6 Commits vom 27.11.2026. Kein CI-Workflow, keine Pages-Auslieferung („Site not found“ unter `lupfiii.github.io/WOLKENKRONE/`).

**Technik (v0.1):** TypeScript strict, React 19, Vite 6, Node 22, Socket.IO 4, Zod 3. Ein gemeinsamer Vite-Einstieg mit vier Routen (`/creator`, `/director`, `/show`, `/companion`). Baseline am 27.11.: `tsc` grün, 6 Tests grün, Produktionsbuild grün (JS 365 kB / 110 kB gzip).

**Spielmechanik (v0.1):** Zustände `lobby → intro → map → trial → capture → (decider) → ceremony → end`, Pause-Flag, Best-of-3/5 mit optionaler vorzeitiger Eroberung, Gesamtgleichstand mit Entscheidungsprüfung. Punkte werden aus Eroberungen abgeleitet. Prüfungen sind rein manuell (Regie bestätigt Sieger). Keine Minispiele, kein Timer, keine Joker, kein Buzzer, keine Punktkorrektur, kein Undo.

**Oberflächen:** Show Screen mit cineastischer 16:9-Bühne (Titel, Teambanner, Atlas mit Kamerafahrt, Flaggenhissung, Siegerehrung, Grafikprofile Kino/Sparsam/Standbild). Director mit Weiter/Pause/Sieg-Buttons, QR-Einladung. Companion mit Beitritt/Bereitschaft. Creator mit Vorlagen- und Inszenierungseditor.

**Assets (Bestand):** 7 eigene, prozedural gerenderte Inselmotive (PNG, je ~200 kB) und ein Himmelshintergrund (1,08 MB PNG), reproduzierbar über `tools/art`. Keine Audiodateien, keine Schriften (Systemschriften), keine 3D-Modelle im Browser.

**Neu bereitgestellte Assets (27.11.):** siehe `ASSET_MANIFEST.md` — CinderUI v2.0 (538 UI-Sprites), ZatAmazer Voxel Treasure Pack (32 Modelle, animierte Truhen, Krone), CHERIAT Ancient Dungeon Kit Free (Wand, Kohlenbecken), Free Fantasy UI Sounds (8 SFX).

**Firebase-Projekt `nexus-8bddd` (geprüft 27.11.):** Realtime Database **nicht angelegt** (REST-Antwort 404 für `-default-rtdb` in us-central1 und europe-west1), Firestore **nicht angelegt**, Firebase Authentication **nicht initialisiert** (`CONFIGURATION_NOT_FOUND`). → Einrichtung durch den Projektinhaber erforderlich (Anleitung: `docs/FIREBASE_SETUP.md`).

---

## 2. Technische Architektur (Ziel v2)

```
                ┌──────────────────── GitHub Pages (statisch) ────────────────────┐
                │  /            Startseite (Rollenwahl)                            │
                │  /tv/         Show Display (read-only, zentrale Audioquelle)     │
                │  /admin/      Gamemaster Control Center (Host-Engine)            │
                │  /play/       Player Controller (mobil)                          │
                └───────────────┬─────────────────────────────────────────────────┘
                                │  Firebase JS SDK (Auth + Realtime Database)
                ┌───────────────▼─────────────────────────────────────────────────┐
                │  Firebase Auth: Admin = E-Mail/Passwort + /admins-Allowlist      │
                │                 Spieler/TV = anonym                              │
                │  Realtime Database + Security Rules (Validierung, Rechte, Zeit)  │
                └─────────────────────────────────────────────────────────────────┘
```

**Pakete:**

| Paket | Verantwortung |
|---|---|
| `packages/contracts` | Zod-Schemas v2 (Projekt/Vorlage, Spielzustand, öffentliche Projektion, Eingaben), Typen, Schema-Versionen |
| `packages/core` | Deterministische Engine: Phasen-Graph, Reducer `apply(state, command, ctx)`, Best-of, Joker, Timer, Punkte, Undo-Snapshots, Projektion `toPublic()` (blendet Geheimnisse aus) |
| `packages/net` | Firebase-Anbindung: Konfiguration, Auth, Raumcodes, Host-Runtime (Command → Engine → atomarer Multi-Path-Write), Präsenz, Server-Zeit-Offset, Eingabe-Slots, Emulator-Umschaltung |
| `packages/ui` | Designsystem: Tokens, CinderUI-9-Slice-Komponenten, Icons, Dialoge, Toasts |
| `packages/graphics` | Atlas (2D-Kamera), Partikel (Canvas), 3D-Szenen (three.js, lazy): Truhe, Krone, Münzregen, Dungeon-Arena |
| `packages/audio` | Audio-Engine (Busse, Crossfade, Ducking, Preload), SFX-Mapping, prozedurale Musik |
| `packages/content` | Mitgelieferte Show-Vorlagen (7 Reiche, Kurzshow, Testshow) |
| `apps/{landing,tv,admin,play}` | Oberflächen je Rolle (eigener Vite-Entry → Code-Splitting) |

**Datenfluss:**
1. Admin-Aktion → `Command { id(uuid), type, payload }` → Host-Engine (im Admin-Browser) → neuer `GameState` (rev+1) → **ein** atomarer Multi-Path-Write: `host/state`, `public`, `log/{commandId}`.
2. Regeln erzwingen: nur der Host des Raums schreibt `host` und `public`; `rev` muss exakt um 1 steigen (optimistische Nebenläufigkeit, zwei Admin-Tabs können sich nicht überschreiben); `log/{commandId}` nur einmal (Doppelklick/Wiederholung wird serverseitig verworfen).
3. Spieler schreiben **nur** in eigene, einmal beschreibbare Eingabe-Slots (`answers/{qKey}/{uid}`, `buzz/{bKey}/winner`, `jokerRequests/{id}`, `players/{uid}`). Regeln prüfen Phase, offenes Zeitfenster (`now` vs. `public.challenge.endsAt`), Teamzugehörigkeit, Joker-Bestand.
4. Host liest Eingaben, verrechnet sie über Engine-Commands (Eingaben werden Teil des protokollierten Commands → deterministisch, nachvollziehbar).
5. TV und Spieler abonnieren `public`, `players`, `presence`; Countdown/Timer werden aus Serverzeit (`startsAt`, `endsAt`) und `.info/serverTimeOffset` berechnet.

**Rendering-Entscheidung:** 2D-Bühne (DOM/CSS + Canvas-Partikel) bleibt Basis — robust auf Intel-Macs, Smart-TVs und alten GPUs. three.js wird nur auf dem TV und nur für Höhepunkte (Belohnungstruhe, Finalschlüssel, Krönung, Dungeon-Arena) per dynamischem Import geladen. Jede 3D-Szene hat einen 2D-Fallback (Profil „Sparsam“/„Standbild“, kein WebGL).

---

## 3. Erkannte Probleme (Bestand v0.1)

| # | Problem | Schwere | Lösung in v2 |
|---|---|---|---|
| P1 | Architektur setzt dauerhaft laufenden Node-Server voraus — nicht GitHub-Pages-fähig | K | Firebase + Host-Engine, statischer Build |
| P2 | Ein gemeinsamer Regieschlüssel für Creator/Director, Klartext im Terminal | K | Firebase Auth + Allowlist + Regeln |
| P3 | Keine Minispiele, kein Timer, kein Buzzer, keine Joker | K | Engine v2 mit Quiz, Buzzer, Schätzen, Live-Challenge, Jokern, Timern |
| P4 | Punkte nicht korrigierbar, kein Undo, kein sichtbares Aktionsprotokoll | K | Korrekturen mit Begründung, Undo-Snapshots, Log je Command |
| P5 | Teams fest auf `a`/`b` codiert | P | Teamliste (2–4) im Schema, UI für 2 optimiert |
| P6 | `window.confirm` für destruktive Aktionen | P | Eigene Sicherheitsdialoge |
| P7 | Keine Audio-Engine, keine Musik, keine SFX | P | Audio-Engine + SFX-Paket + prozedurale Musik |
| P8 | Keine Präsenz-/Verbindungsübersicht je Gerät | K | `presence/{uid}` mit `onDisconnect` |
| P9 | Animationen können nach Reload erneut starten | P | One-shot-FX mit Event-ID + Altersgrenze, lokal gemerkt |
| P10 | Kein CI, kein Lint, kein Deployment | K | GitHub Actions: Lint, Typprüfung, Tests, Build, Pages |
| P11 | `sky.png` 1,08 MB, PNG-Motive je ~200 kB | P | WebP-Varianten, Preload, responsive Größen |
| P12 | Browsertest an macOS-Chrome-Pfad gebunden | P | Playwright mit mehreren Kontexten, CI-fähig |
| P13 | Firebase-Projekt nicht eingerichtet (DB/Auth fehlen) | K (Blocker Live) | Setup-Anleitung + In-App-Diagnose; Tests gegen Emulator |

---

## 4. Fehlende Funktionen (Soll laut Direktive) und Zuordnung

| Funktion | Priorität | Phase |
|---|---|---|
| Raumcodes, QR-Beitritt, Auth, Rollenrechte, Echtzeit-Sync, Präsenz, Reconnect, persistente Sessions | K | 2 |
| Spielerbereitschaft, Teamverwaltung (verschieben, entfernen, Lobby sperren) | K | 2–3 |
| Synchronisierte Timer (Serverzeit, absolute Zielzeiten, Pause speichert Restzeit) | K | 2–3 |
| Eindeutige Event-IDs, Doppelaktionsschutz, Transaktionen/optimistische Revision | K | 2 |
| Minispiele: Quiz, Buzzer, Schätzen, Live-Challenge (manuelle Wertung) | K | 3 |
| Joker: Zeitkristall (+30 s), Orakel (50:50/Hinweis), Zweite Chance (Wiederholung), Doppelkrone (doppelte Inselpunkte, Bestätigung durch Spielleitung) | K | 3 |
| Punkte vergeben/korrigieren, Undo (sicher), Spielstand speichern/exportieren | K | 3 |
| TV: Intro, Teamvorstellung, Karte, Insel-Zoom, Minispiel-Intro, Countdown, Eroberung, Belohnung, Finale-Freischaltung, Siegerehrung, Pause/Offline | K/P | 3–5 |
| Admin: Regiepult, Live-Vorschau, Geräteübersicht, Log, Audio-Steuerung, Szenenwechsel, Sicherheitsabfragen | K/P | 3–4 |
| Player: Buzzer, Antworten, Schätzwert, Joker-Auswahl, Live-Feedback, Verbindungsstatus, Wake-Lock, Haptik | K/P | 3–4 |
| Designsystem (Tokens, Komponenten, Zustände) | P | 4 |
| 3D-Höhepunkte, Partikel, Audio, Musik | P | 5 |
| Gebietsauswahl durch Spieler (nicht-lineare Reise) | O | 6+ (konfigurierbar, Standard: linear gemäß Beschluss) |
| Abstimmungen als eigener Minispieltyp | O | 6+ |
| Mehr als zwei Teams in der Show-Inszenierung | O | Engine bereit, UI-Feinschliff später |

---

## 5. Designstrategie

**Leitidee:** „Geschmiedetes Gold über leuchtenden Wolken.“ Die Bühne zeigt eine helle, atmosphärische Himmelswelt (bestehende Inselmotive, Wolken, Lichtstrahlen). Alle Bedien- und Info-Elemente sind dunkle, geschmiedete Platten mit Goldrand (CinderUI), die wie Insignien eines Königshofs wirken. Glut/Ember-Akzente nur für Aktion und Spannung; Teamfarben tragen Banner, Flaggen und Punktestände.

* **Typografie:** Cinzel (Titel, Inschriften), Lora (Erzähltexte, Fragen), Inter (Bedienelemente, Zahlen). Alle lokal als WOFF2 (SIL OFL).
* **Farben:** Leere `#08070a/#17141b/#26212b`, Gold `#fff0c4/#e6c98a/#b58d49/#7a5a2c`, Glut `#ffc266/#ff8a2b/#e2521a`, Himmel `#101b28/#192d3a/#2e4a5c`, Text `#e9e2d6`/gedämpft `#a39cab`. Teamfarben aus der Vorlage, mit Kontrastprüfung.
* **Formen:** gefaste Ecken (Clip-Path), 9-Slice-Rahmen, Rauten als Wiederholungsmotiv (Pips, Marker). Keine generischen Glas-Karten.
* **Bewegung:** Ein-/Ausblendungen 240–600 ms, Kamerafahrten 1,2–2,4 s, Spannungsaufbau mit Verzögerung statt Geschwindigkeit. `prefers-reduced-motion` und Profil „Standbild“ werden respektiert.
* **TV-Regeln:** keine Bedienelemente außer einmaliger Aktivierung und versteckter Bildschirmoptionen; Lesbarkeit auf 3 m (Mindestschrift 2,2 vh).
* **Smartphone-Regeln:** nur phasenrelevante Bedienelemente, Touch-Ziele ≥ 56 px, Daumenzone unten, Kontrast ≥ 4,5:1.

---

## 6. Multiplayer-Architektur

**Wahl: Firebase Realtime Database** (nicht Firestore), weil: eingebaute Präsenz (`onDisconnect`, `.info/connected`), Server-Zeit-Offset (`.info/serverTimeOffset`), Regeln mit Serverzeit `now`, niedrige Latenz für viele kleine Schreibvorgänge, ein JSON-Baum pro Raum, im kostenlosen Spark-Tarif ausreichend (100 gleichzeitige Verbindungen).

**Autorität:** Keine Cloud Functions (Blaze-Tarif, kostenpflichtig → nicht ohne Zustimmung). Stattdessen:
* Die **Host-Engine** läuft im Admin-Browser und ist die einzige Instanz, die Spielzustand schreibt. Die Regeln erzwingen das (`meta/hostUid === auth.uid`).
* **Spielereingaben** sind serverseitig validierte, einmal beschreibbare Slots. Erste Buzzer-Eingabe gewinnt atomar auf dem Server (`!data.exists()`), unabhängig vom Host.
* **Zeit:** Alle Fristen sind absolute Serverzeitpunkte; Antworten nach `endsAt` lehnt die Datenbank ab.
* **Konkurrenz:** `rev`-Regel (genau +1) verhindert verlorene Updates zweier Admin-Tabs; `log/{commandId}` (einmalig) verhindert doppelte Ausführung.
* **Ausfall des Admin-Geräts:** Zustand bleibt in der DB; nach Reload setzt der Host exakt fort. Eingaben gehen nicht verloren (Slots), Timer laufen serverzeitbasiert weiter.

**Raumcodes:** 6 Zeichen aus `ABCDEFGHJKLMNPQRSTUVWXYZ23456789` (≈ 1,07 Mrd.), Kollisionsprüfung per Regel (`!data.exists()`), Beitritts-URL `…/play/?room=CODE` als lokal erzeugter QR-Code.

**Zustandsmaschine (adaptiert aus §10):**

```
LOBBY → INTRO → TEAM_INTRO → WORLD_MAP → ISLAND_INTRO → CHALLENGE_INTRO → CHALLENGE_ACTIVE → CHALLENGE_RESULT
      ↑                                                     ↑                                   │
      │                                                     └──────── nächste Prüfung ◄─────────┤
      │                                         TERRITORY_CAPTURE ◄── Insel entschieden ◄───────┘
      │                                                │
      │                                             REWARD → WORLD_MAP (nächste Insel) │ FINAL_UNLOCK → ISLAND_INTRO (Finale)
      │                                                └─ nach Finale: TIEBREAK (bei Gleichstand) → CHALLENGE_* → WINNER_REVEAL
      └──────────── Neue Show ◄──────────── GAME_OVER ◄── WINNER_REVEAL
```

* `COUNTDOWN` ist die zeitbasierte Teilphase von `CHALLENGE_ACTIVE` (`now < startsAt`); dadurch muss kein Gerät den Übergang auslösen und ein kurzer Host-Ausfall stoppt keinen Countdown.
* `ISLAND_SELECTION` heißt `ISLAND_INTRO` (lineare Reise gemäß Beschluss); eine optionale Spielerwahl bleibt [O].
* `JOKER_PHASE` ist kein blockierender Zustand, sondern ein Zeitfenster je Joker-Typ (z. B. Doppelkrone in `ISLAND_INTRO`, Zeitkristall in `CHALLENGE_ACTIVE`). Aktivierungen erzeugen eine Joker-Animation.
* `FINAL_ACTIVE` = `CHALLENGE_*` der Finalinsel (Best of Five) mit Finalinszenierung.
* `PAUSE` ist ein übergeordnetes Flag; Timer speichern die Restzeit.

Erlaubte Übergänge und Befehlsrechte stehen als Tabelle im Code (`packages/core/phases.ts`) und werden getestet.

---

## 7. Firebase-Datenmodell (Realtime Database)

```
/admins/{uid}: true                                  ← nur Konsole/Admin-SDK
/hosts/{uid}/projects/{projectId}: { json, updatedAt }  ← eigene Vorlagen des Admins
/rooms/{CODE}/
   meta:      { hostUid, createdAt, schemaVersion: 2, title }
   public:    { rev, phase, paused, teams{}, islands[], scores{}, challenge{}, timer{}, jokers{}, fx{}, audio{}, … }   ← TV/Spieler lesen
   host/state:{ rev, …vollständiger GameState inkl. Lösungen… }                                                         ← nur Host
   host/history/{rev}: GameState (Undo, begrenzt)
   log/{commandId}: { rev, type, actor, summary, at }   ← einmalig, nur Host
   players/{uid}: { name, teamId, ready, joinedAt, kicked? }
   presence/{uid}: { online, role, lastSeen, name? }
   answers/{questionKey}/{uid}: { v, at }              ← einmalig, Fenster per Regel
   buzz/{buzzKey}/winner: { uid, teamId, at }          ← erster gewinnt (atomar)
   buzz/{buzzKey}/attempts/{uid}: at
   jokerRequests/{requestId}: { uid, teamId, jokerId, at }
```

Schema-Versionierung: `meta.schemaVersion` und `GameState.schemaVersion`; Projekte tragen `schemaVersion: 2`. Ältere v1-Vorlagen werden beim Import migriert (Inseln/Teams übernommen, Prüfungen ergänzt).

---

## 8. Sicherheitskonzept

1. **Authentifizierung:** Admin per E-Mail/Passwort. Autorisierung ausschließlich über `/admins/{uid} === true` (Regel `.write: false` → nur in der Firebase-Konsole setzbar). Spieler und TV anonym.
2. **Default deny:** Wurzel `.read/.write: false`. Jede Lese-/Schreibberechtigung ist pfadgenau.
3. **Host-Bindung:** Raum anlegen nur mit Admin-Allowlist; danach schreibt nur `meta/hostUid` in `public`, `host`, `log`.
4. **Spielerrechte:** nur eigener Datensatz (`players/{auth.uid}`), Felder whitelisted (`$other: false`), Namenslänge 1–24, Team muss existieren, Teamwechsel nur in der Lobby, `kicked` nur Host, Beitritt nur in Lobby (oder bei erlaubtem Spätbeitritt) und nicht bei gesperrter Lobby.
5. **Eingaben:** einmalig, mit `at === now`, nur im offenen Fenster und für die aktuelle Frage/Buzzer-Runde, nur durch Teammitglieder; Antworten sind nur für Host und Absender lesbar (keine Spickgefahr).
6. **Geheimnisse:** Lösungen/Schätzwerte stehen nur in `host/state`; `public` enthält sie erst nach der Auflösung (Projektion `toPublic()` mit Test).
7. **TV:** liest nur; schreibt ausschließlich die eigene Präsenz.
8. **Konkurrenz & Duplikate:** `rev`-Regel und einmalige Command-IDs (siehe §6).
9. **Konfiguration:** Firebase-Web-Konfiguration ist öffentlich (kein Geheimnis, Schutz über Regeln). Keine Service-Account-Schlüssel im Repo; Regel-Deployment über Firebase CLI lokal oder optional per GitHub-Secret. Keine Analytics/Tracking-Einbindung (Datenschutz).
10. **Grenzen:** Ohne Cloud Functions kann ein böswilliger *Admin* den eigenen Raum beliebig verändern — das ist beabsichtigt (Spielleitung hat volle Kontrolle). App Check wird empfohlen, sobald die Domain fest ist ([O]).

---

## 9. Asset-Strategie

* Originalpakete werden **nicht** ins öffentliche Repository übernommen (Lizenzen untersagen die Weitergabe als Einzeldateien). Eingecheckt werden nur optimierte Laufzeit-Ableitungen der tatsächlich verwendeten Assets, erzeugt durch reproduzierbare Skripte in `tools/assets/` aus einem lokal abgelegten, per `.gitignore` ausgeschlossenen Ordner `assets-src/`.
* Formate: UI-Sprites → WebP (1×/2×); 3D → GLB mit Meshopt-Kompression und Quantisierung, Texturen WebP ≤ 1024 px; Audio → MP3 (universelle Dekodierung); Schriften → WOFF2.
* Jede kritische Funktion hat einen prozeduralen Fallback (2D-Szene, synthetische Klänge, CSS-Rahmen), sodass ein fehlendes Asset nie das Spiel blockiert.
* Musik: Kein lizenziertes Musikmaterial vorhanden → prozedurale, selbst erzeugte Musik (Web Audio). Konkreter Ersatzbedarf in `ASSET_MANIFEST.md`.
* Lizenzen, Herkunft und Verwendungszweck je Asset: `ASSET_MANIFEST.md`.

---

## 10. Implementierungsphasen

| Phase | Inhalt | Ergebnis / Abnahme |
|---|---|---|
| 1 | Analyse, Masterplan, Asset-Beschaffung, Sicherung | Dieser Plan, `PROGRESS.md`, `ASSET_MANIFEST.md`, Baseline grün |
| 2 | Verträge v2, Engine v2, Firebase-Schicht, Regeln, Raumcodes, Präsenz, Reconnect | Unit- und Regeltests grün; Raum anlegen/beitreten im Emulator |
| 3 | Spielablauf komplett auf TV/Admin/Player | Durchlauf Lobby → Finale → Siegerehrung im Emulator mit 6 Geräten |
| 4 | Designsystem und UI-Politur | Konsistente Komponenten, Responsive, Barrierearmut |
| 5 | Assets, 3D-Höhepunkte, Animationen, Audio | Truhe, Krone, Münzen, Arena, SFX, Musik, Joker-Animationen |
| 6 | Performance, Sicherheit, Fehlertoleranz, automatisierte Tests | E2E mit Reconnect, Doppelklicks, unautorisierten Zugriffen |
| 7 | CI/CD, GitHub Pages, Doku, Abschluss-QA | Workflow grün, Seite erreichbar (nach Merge auf `main`) |

---

## 11. Teststrategie

* **Unit (node:test + tsx):** Phasen-Graph, alle Befehle in erlaubten/verbotenen Phasen, Best-of-3/5 inkl. vorzeitiger Eroberung, Gleichstände (Prüfung, Gesamt), Joker-Fenster und Einmalverbrauch, Doppelkrone, Timer-Pause/Fortsetzung, Punktkorrekturen, Undo, Projektion ohne Geheimnisse, Vorlagen-Validierung.
* **Regeln (Firebase Emulator + @firebase/rules-unit-testing):** Nicht-Admin kann keinen Raum anlegen; Spieler kann `public`/`host`/fremde Spieler nicht schreiben; Antwort nach Frist/doppelt/fremde Frage abgelehnt; Buzzer bei geschlossener Runde/zweiter Buzz abgelehnt; `rev`-Konflikt abgelehnt; doppelte Command-ID abgelehnt; TV kann nur Präsenz schreiben.
* **End-to-End (Playwright + Emulator + Produktionsbuild):** 1 TV, 1 Admin, 4 Spieler in unabhängigen Browser-Kontexten; gleichzeitige Buzzer; Reload eines Spielers und des TV; Mehrfachklicks; ungültige Eingaben; Joker; Eroberung; Timer; Finale; Siegerehrung; Screenshots.
* **Manuell (Generalprobe):** echte Smartphones im WLAN, Beamer/TV, Safari-Vollbild, Audio-Freigabe, Bildrate auf Zielhardware (Intel-Mac).

Nicht ausgeführte Tests werden in `PROGRESS.md` offen benannt.

---

## 12. Deployment-Strategie

* GitHub Actions Workflow `.github/workflows/pages.yml`: Checkout → Node 22 (npm-Cache) → Java 21 (Emulator) → `npm ci` → `npm run lint` → `npm run check` → `npm test` → Regel- und E2E-Tests im Emulator → `npm run build` (Base `/WOLKENKRONE/`) → `upload-pages-artifact` → `deploy-pages` (nur `main`).
* Rechte: `contents: read`, `pages: write`, `id-token: write`; Umgebung `github-pages`; `concurrency` gegen parallele Deployments.
* Routing: Vite Multi-Page (`/`, `/tv/`, `/admin/`, `/play/`) → Direktaufrufe funktionieren ohne Server-Rewrite; `404.html` leitet unbekannte Pfade auf die Startseite.
* Firebase-Konfiguration: öffentliche Web-Konfiguration im Code mit Überschreibung per `VITE_FIREBASE_*` (GitHub-Variablen). Datenbank-URL per `VITE_FIREBASE_DATABASE_URL` (Standard: europe-west1-Instanz).
* Regeln: `database.rules.json` + `firebase.json`; Deployment per `npx firebase-tools deploy --only database` (Anleitung) — optionaler Workflow-Job, wenn ein Service-Account-Secret hinterlegt ist.
* Der Pages-Deploy erfolgt nach Merge auf `main` (Umgebungsschutz von `github-pages`).

---

## 13. Prioritäten und Abhängigkeiten

1. Verträge v2 → Engine v2 (Unit-Tests) → Firebase-Schicht + Regeln (Regeltests) → Oberflächen → E2E.
2. Designsystem vor UI-Feinschliff; Asset-Pipeline vor 3D-Szenen; Audio-Engine vor Musik-Cues.
3. Firebase-Konsole (Projektinhaber): DB anlegen, Auth aktivieren, Regeln deployen, Admin-UID freischalten → Voraussetzung für den Live-Betrieb, **nicht** für Entwicklung/Tests (Emulator).
4. Merge auf `main` → Voraussetzung für das Pages-Deployment.

---

## 14. Abnahmekriterien (Präsentationsfähigkeit)

| Kriterium | Nachweis |
|---|---|
| Lobby kann erstellt werden | E2E: Admin legt Raum an, Code + QR sichtbar |
| Spieler treten per Smartphone bei | E2E: 4 Kontexte treten bei, Teams/Bereitschaft synchron |
| TV ist korrekt verbunden | E2E: TV zeigt Lobby, Präsenz beim Admin sichtbar |
| Gamemaster steuert die Show | E2E: alle Phasen per Admin-Befehl |
| Alle Geräte bleiben synchron | E2E: Phase/Punkte auf allen Kontexten identisch |
| Minispiele vollständig durchführbar | E2E: Quiz, Buzzer, Schätzen, Live-Challenge |
| Punkte und Gebiete korrekt | Unit + E2E: Summen gegen manuelle Rechnung |
| Joker funktionieren | Unit + E2E: Anfrage, Freigabe, Wirkung, Einmalverbrauch |
| Verbindungsabbrüche abgefangen | E2E: Reload Spieler/TV, Präsenz offline/online |
| Vollständiger Abend inkl. Finale | E2E: Durchlauf bis `GAME_OVER` |
| Design professionell & konsistent | Screenshots, Designsystem-Doku |
| Keine kritischen Sicherheitsprobleme | Regeltests grün, Review |
| Produktionsbuild erfolgreich | CI |
| Über GitHub Pages erreichbar | Nach Merge auf `main` + Firebase-Einrichtung |
