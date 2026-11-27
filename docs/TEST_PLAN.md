# Test- und Abnahmeplan (v2)

## Testebenen

| Ebene | Befehl | Inhalt | Stand 27.11.2026 |
|---|---|---|---|
| Lint | `npm run lint` | ESLint (TS, React-Hooks) + Aktualität der Regeln | ✅ grün |
| Typen | `npm run check` | TypeScript strict | ✅ grün |
| Unit | `npm test` | 14 Tests: Vorlagen, komplette 7-Reiche-Reise (28 Punkte, Finale nach 3 Siegen), ungültige Übergänge, Pause/Timer, Quiz-Quote inkl. Duplikat/Spätantwort, Schätz-Median, Buzzer-Sperre/neuer Slot, Best of Three ±vorzeitig, Gleichstände/Stechen, Joker (Fenster, Freigabe, Verfall, Wirkung, Einmalverbrauch), Gesamtgleichstand (Entscheidung/geteilt) + Korrekturen, Projektion ohne Lösungen, Firebase-Rundreise + Determinismus, Regie-Einblendungen (auch in der Pause, Ende bei „Weiter“), Mehrheitsfrage (Auszählung, Duplikat/Spätstimme/ungültige Option, Gleichstand, leere Runde, Firebase-Rundreise) | ✅ 14/14 |
| Regeln | `npm run test:rules` | 9 Gruppen gegen den Database-Emulator: Startprüfung `/ping` (nur lesbar), Raumanlage nur Admin, Revision/Befehls-ID/fremde Admins, Spielerfelder, Lobby-Sperre/Spätbeitritt/Teamwechsel/Rauswurf, Antworten (Slot, einmalig, Frist, Pause, privat), Buzzer atomar + Sperre, Joker-Fenster, Präsenz/TV nur lesend | ✅ 9/9 |
| E2E | `npm run test:e2e` | Kompletter Showabend: TV + Regie + 4 Spieler + entfernte Nachzüglerin, getrennte Browser-Kontexte, Produktionsbuild | ✅ (2D: 92 s, Kino/3D: 155 s) |

### E2E-Szenario (tests/e2e/show.e2e.ts)

Regie-Konto + Emulator-Freischaltung → Raum → TV aktivieren → **unautorisierte Schreibversuche** (anonymes Konto: `public/phase`, Punkte, `/admins` → 401) → 5 Spieler beitreten/bereit, **Präsenz** 5 online → Rauswurf → Intro/Teams/Karte → **Doppelkrone** (Smartphone-Anfrage, Regie-Freigabe, TV-Overlay) → Quiz mit **Doppelklick** (genau 4 Antworten) → Auflösung → Eroberung → Belohnung (Punkte ×2) → **Reload Spieler + TV** (Endzustand ohne Wiederholung) → Buzzer mit **gleichzeitigem Drücken** (genau ein Sieger), Falsch → **Teamsperre**, anderes Team richtig → **Korrektur +3 und Rückgängig** → **Einblendung „Zwischenstand“** auf dem TV + **JSON-Sicherung** (Download, Raum/Phase/Revision geprüft) → Finale-Freischaltung (beendet die Einblendung) → **Pause/Fortsetzen** → **Timer +10 s** → Schätzen → Live-Challenge (Regieentscheid) → **Mehrheitsfrage** (4 Stimmen, Auszählung 3 : 1 auf TV und Smartphones) → Gesamtpunkte gegen manuelle Rechnung → Siegerehrung (TV-Name, Smartphone-Meldung) → Abspann → Protokoll (> 40 Einträge, Undo enthalten) → **keine Konsolen-/Laufzeitfehler**.

## Manuelle Generalprobe (noch ausstehend)

1. Firebase gemäß `docs/FIREBASE_SETUP.md` eingerichtet, Pages-Deployment erfolgreich.
2. Echter Beamer/TV über HDMI, Safari- und Chrome-Vollbild, Ton über TV-Lautsprecher.
3. 6–12 echte Smartphones (iOS/Android) im WLAN, inkl. Bildschirmsperre und App-Wechsel.
4. Intel-Mac als TV-Rechner: Kino-Profil Bildrate beobachten (dynamische Auflösung greift < 30 fps), ggf. „Sparsam“.
5. WLAN-Unterbrechung am TV und an einem Smartphone; Neustart des Regie-Laptops mitten in einer Prüfung.
6. Ganze 7-Reiche-Show mit Zeitmessung; Requisiten der Live-Challenges.

Abnahme: keine verlorenen oder doppelten Punkte, alle Geräte synchron, keine unberechtigten Aktionen möglich, Show vom Intro bis zur Krönung ohne technische Eingriffe durchspielbar.

## Nicht automatisiert getestet

Echte Hardware-Performance (Messung auf Zielhardware), Audio-Ausgabe (Headless ohne Ton), Vollbild-API (Headless), iOS-Safari-Besonderheiten (Wake-Lock, Vibration), Live-Firebase-Projekt (nicht eingerichtet; Tests laufen gegen den Emulator).
