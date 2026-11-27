# NEXUS STUDIO · WOLKENKRONE

Interaktive Multiplayer-Gameshow über den Wolken: Zwei (bis vier) Teams erobern in Quiz-, Buzzer-, Schätz- und Live-Challenges schwebende Reiche, setzen Joker ein und kämpfen im Finale um die Wolkenkrone.

| Gerät | Rolle | URL (GitHub Pages) |
|---|---|---|
| Fernseher / Beamer | **Show-Display**: Bühne, Inszenierung, einzige Tonquelle | `https://lupfiii.github.io/WOLKENKRONE/tv/` |
| Laptop / Tablet | **Regie** (Gamemaster Control Center) | `https://lupfiii.github.io/WOLKENKRONE/admin/` |
| Smartphones | **Mitspielen** (Controller, ohne App-Installation) | `https://lupfiii.github.io/WOLKENKRONE/play/` |

Technik: React 19 · TypeScript (strict) · Vite (Multi-Page, statisch) · Firebase Authentication + Realtime Database · three.js (lazy, nur TV) · Web Audio. Kein eigener Server – die Autorität liegt in der Regie (Host-Engine) und in serverseitig geprüften Security Rules. Details: [MASTERPLAN.md](MASTERPLAN.md), [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Schnellstart: lokal ohne Cloud (Emulator)

Voraussetzungen: Node.js 22, Java 17+ (für die Firebase-Emulatoren). Getestet unter Linux x86_64; macOS (auch Intel) wird unterstützt.

```bash
npm ci
```

```bash
npm run dev:local
```

Dann im Browser `http://localhost:5173/admin/?emulator=1` öffnen → **Neues Konto anlegen** → **Im Emulator freischalten** → Show-Vorlage wählen → **Raum anlegen** → **TV öffnen**. Smartphones im selben WLAN öffnen die Regie über die IP des Rechners (die Konsole zeigt sie an), dann zeigt der QR-Code die richtige Adresse.

Der Emulator speichert nichts dauerhaft: Ein Neustart beginnt leer. Für den echten Showabend die Firebase-Variante nutzen.

## Live-Betrieb mit Firebase und GitHub Pages

1. **Firebase einrichten** (einmalig, kostenlos): [docs/FIREBASE_SETUP.md](docs/FIREBASE_SETUP.md) – Authentication, Realtime Database (europe-west1), Regeln, Admin-Freischaltung.
2. **GitHub Pages**: Repository → Settings → Pages → *Source: GitHub Actions*. Jeder Push auf `main` prüft, baut und veröffentlicht automatisch (`.github/workflows/pages.yml`).
3. Showabend: Leitfaden in [docs/SHOW_GUIDE.md](docs/SHOW_GUIDE.md).

Die Firebase-Web-Konfiguration ist öffentlich (kein Geheimnis); geschützt wird über Auth und Regeln. Abweichende Werte lassen sich als Repository-Variablen `VITE_FIREBASE_*` setzen.

## Spielablauf (Kurzfassung)

Lobby → Intro → Teamvorstellung → Weltkarte → je Insel: Inselintro (Doppelkrone möglich) → Prüfungen (Best of Three, Finale Best of Five) → Eroberung mit Flaggenhissung → Belohnungstruhe → nächste Insel … → Finale-Freischaltung → Finale → (bei Gleichstand Entscheidung) → Siegerehrung mit Krönung → Abspann.

- **Prüfungsarten:** Quiz (Trefferquote je Team), Buzzer (erster Druck gewinnt serverseitig, Fehlversuch sperrt das Team), Schätzen (Median je Team), Live-Challenge (Spielleitung entscheidet).
- **Joker** (je Team einmal): Zeitkristall (+30 s), Orakel (50:50 bzw. Hinweis), Zweite Chance (verlorene Prüfung wiederholen), Doppelkrone (Inselpunkte ×2). Anfrage am Smartphone, Freigabe durch die Regie.
- **Regie:** eine Hauptaktion „Weiter: …“, Spickzettel mit Lösungen, Timer (±, Pause), Ergebnis-Korrektur, Punktkorrektur mit Begründung, Rückgängig, Spieler verschieben/entfernen, Lobby sperren, Audio, Aktionsprotokoll, Show-Editor (Teams, Farben, Regeln, JSON-Export/Import).

Spielregeln im Detail: [docs/GAME_DESIGN.md](docs/GAME_DESIGN.md).

## Entwicklung und Prüfung

```bash
npm run lint        # ESLint + Aktualität der Security Rules
npm run check       # TypeScript
npm test            # Unit-Tests der Engine
npm run test:rules  # Security-Rules-Tests (startet Emulatoren)
npm run build       # Typprüfung + Produktionsbuild nach dist/web
npm run test:e2e    # Ende-zu-Ende: TV + Regie + 4 Spieler (startet Emulatoren, braucht Build)
```

Weitere Werkzeuge:

| Befehl | Zweck |
|---|---|
| `npm run emulators` | Nur die Emulatoren (Auth :9099, Database :9000) |
| `npm run rules` | `database.rules.json` aus `tools/rules/build-rules.mjs` erzeugen |
| `npm run assets` | Laufzeit-Assets aus den lokalen Originalpaketen neu erzeugen ([tools/assets/README.md](tools/assets/README.md)) |
| `node --import tsx tools/dev/scene-gallery.ts` | Alle TV-Szenen fotografieren (Emulator + `npx vite preview --port 4173`) |

Screenshots der Tests landen in `.nexus-test-visual/` (nicht versioniert). Ohne GPU läuft der E2E-Test im TV-Profil „Sparsam“; mit `E2E_TV_QUALITY=cinema` werden die 3D-Szenen mitgeprüft.

## Projektstruktur

```
apps/{landing,tv,admin,play,shared}   Oberflächen je Rolle (eigene Vite-Einstiege)
packages/contracts                    Zod-Schemas (Schema 2): Vorlage, Zustand, Befehle, Eingaben
packages/core                         Deterministische Engine + öffentliche Projektion
packages/content                      Show-Vorlagen (7 Reiche, Kurzshow, Testshow)
packages/net                          Firebase: Auth, Host-Runtime, Präsenz, Serverzeit, Eingaben
packages/ui                           Designsystem (Cinder UI, Tokens, Komponenten)
packages/graphics                     Atlas, Partikel, 3D-Szenen (three.js), Inselmotive, Modelle
packages/audio                        Audio-Engine, prozedurale Musik, Soundeffekte
tools/{assets,rules,dev,art}          Asset-Pipeline, Regelgenerator, Emulator-/Galerie-Werkzeuge, Inselrenderer
tests/{unit,rules,e2e}                Testebenen
```

## Lizenzen und Assets

Herkunft, Lizenz und Verwendung aller Assets: [ASSET_MANIFEST.md](ASSET_MANIFEST.md). Die Originalpakete sind nicht im Repository; eingecheckt sind nur für WOLKENKRONE optimierte Laufzeitdateien, deren Weiterverwendung außerhalb des Projekts nicht gestattet ist. UI: Cinder UI by Ashbloom Games.

## Stand

Fortschritt, offene Punkte und Übergabe: [PROGRESS.md](PROGRESS.md).
