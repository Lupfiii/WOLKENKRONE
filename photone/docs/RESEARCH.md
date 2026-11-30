# Recherche, Analyse und Entscheidungen

Stand 30.11.2026. Die meisten Fachseiten waren aus der Entwicklungsumgebung nicht abrufbar (Netzwerk-Allowlist);
Websuche war möglich. Unbestätigte Details sind als solche markiert.

## 1. Vorbild „Beatstar – Touch Your Music“ (Space Ape Games)

Belegt (App-Store-Beschreibung, Spielerguides, Community-Datenbanken):
- Spielprinzip: im Takt **tippen, wischen und halten**; Ziel ist ein möglichst fehlerfreier Durchlauf.
- Bewertungsstufen u. a. **Perfect+** und **Perfect**; ein **Multiplikator** steigt mit aufeinanderfolgenden Perfect/Perfect+-Treffern
  und fällt bei Serienbruch; Obergrenze je Schwierigkeit (genannt: ×4 auf Hard, ×5 auf Extreme).
- Charts mit linker, mittlerer und rechter Spur; Schwierigkeiten u. a. Normal, Hard, „Deluxe“-Varianten.
- Freischaltung von Songs und Fortschritt (im Original mit Wartezeiten/Monetarisierung – hier bewusst nicht übernommen).

Nicht bestätigt (keine Quelle erreichbar): exakte Zeitfenster, Sternschwellen, Lebens-/Fail-System, Spuranzahl auf Extreme.
→ Eigene, dokumentierte Regeln (`src/core/rules.ts`), alle als konfigurierbare Defaults.

## 2. Eigene Spielregeln (Designentscheidungen)

| Bereich | PHOTONE |
|---|---|
| Spuren | 3 (Engine unterstützt 3–5) |
| Zeitfenster | PERFECT+ ±32 ms · PERFECT ±68 ms · GOOD ±115 ms; Ghost-Taps außerhalb werden ignoriert |
| Notentypen | Tap, Hold (früh loslassen = Bruch, Toleranz ~12 % der Länge, mind. 140 ms), Swipe (4 Richtungen, Nachbarspur-Toleranz), Hold mit Abschluss-Swipe, Akkorde (max. 2 Finger) |
| Punkte | Basis 100/90/50/0 × Multiplikator × RUSH-Faktor; Hold-Ticks je ¼ Beat + Abschlussbonus |
| Multiplikator | +1 Stufe je 8–12 perfekte Treffer; GOOD = −1 Stufe; MISS = ×1. Max ×2/×3/×4/×5 (Leicht…Extrem) |
| PHOTON RUSH | Prisma-Ladung durch PERFECT+ (4,5 %) / PERFECT (2,5 %), MISS −12 %; voll → 16 Beats ×2 Punkte |
| Leben | 8/6/5/4 je Schwierigkeit; Miss/Hold-Bruch −1; +1 nach 16–30 Treffern in Folge; 0 = gescheitert (Training: No-Fail) |
| Sterne | 30/50/70/85/95 % der per Simulation exakt berechneten Höchstpunktzahl |
| Dyn. Schwierigkeit | Abschnittsenergie steuert Notendichte; **Flow-Modus** wechselt alle 4 Takte zwischen den Charts aller Stufen nach Leistung |

## 3. Plattform: iOS Safari / PWA

- **Web Audio & Stummschalter:** Ab iOS 17 `navigator.audioSession.type = 'playback'` (Standard „ambient“ wird stummgeschaltet).
  Regressionen in 17.0/17.2–17.3 dokumentiert (WebKit-Bugs 261554, 264473) → zusätzlich Fallback über stilles `<audio>`.
- **Autoplay:** AudioContext nur nach Nutzergeste → Titelbildschirm „Tippen zum Starten“; vor dem Fortsetzen nach einer
  Unterbrechung erneut `resume()` in einer Geste (Pause-Menü).
- **Unterbrechungen:** Zustand `interrupted` (Safari-spezifisch) / `suspended`, `visibilitychange`, `pagehide` → automatische Pause,
  Holds werden großzügig abgeschlossen, Spielstand sofort gespeichert.
- **Bildrate:** Safari begrenzt `requestAnimationFrame` standardmäßig auf 60 Hz (Feature-Flag „Prefer Page Rendering Updates near 60fps“;
  PWAs folgen laut WebKit-Bug 272226 den System-Flags). → Timing strikt framerate-unabhängig; Rendering skaliert bis 120 Hz.
- **Latenz:** Touch-Zeitstempel (`event.timeStamp`) statt Framezeit; Audio-Uhr über `getOutputTimestamp()` (enthält gemeldete
  Ausgabelatenz), Restlatenz per Kalibrierung (Audio-Offset) und visuellem Feinabgleich.
- **Audioformat:** MP3 (LAME V2, 44,1 kHz). Grund: dekodierbar in WebKit *und* Chromium (Tests). Encoder-Delay wird zur Laufzeit
  mit einer identisch kodierten Klick-Probe gemessen (`public/audio/sync-probe.mp3`) und kompensiert.
- **Speicher:** dekodierter Song ≈ 55 MB (Float32 Stereo) → es wird immer nur ein Song gehalten; Menü-Vorschauen sind eigene 22-s-Clips.

## 4. Musik: Quellen und Entscheidung

Geprüft wurden freie Quellen (CC0/CC-BY-Archive). Externe Musikseiten waren aus der Umgebung nicht erreichbar, und fremde
Aufnahmen hätten nur über Onset-Analyse gemappt werden können. **Entscheidung: alle Songs selbst komponieren und per Code
synthetisieren** (eigene DSP-Engine, `tools/music`). Vorteile: lizenzrechtlich eindeutig (CC0), Beatmaps aus exakt denselben
Notendaten (sample-genaue Synchronität), reproduzierbar.

## 5. BPM-Erkennung, Onset-Detektion, Beatmap-Generierung

- **Onsets:** log-komprimierter Spektralfluss (Hann-Fenster, FFT 1024/2048), adaptive Schwelle, Subframe-Interpolation,
  empirische Latenzkorrektur (0,78 × Fensterlänge; Unit-Test mit Klickspuren, Fehler < 6 ms).
- **Tempo:** Autokorrelation der Onset-Hüllkurve → Hypothesen inkl. Oktav-/Triolenfehler (×2, ×½, ×1,5, ×⅔, …) → Bewertung
  über bassbetonte Rastertreffer + Tempo-Prior → Feinsuche ±0,6 BPM. Ergebnis auf allen 13 Songs exakt (siehe TESTING.md).
- **Beatmaps (eingebaute Songs):** aus Kompositionsdaten; je 4-Takt-Phrase folgt der Chart der führenden Stimme (Lead/Vocal),
  Akzente → Swipes, lange Töne → Holds, Melodiekontur → Spurwechsel; Dichte nach Abschnittsenergie; Spielbarkeitsregeln
  (max. 2 Finger, keine Noten in gehaltenen Spuren, ≥ 125 ms zwischen Noten derselben Spur, Mindestabstände je Stufe).
- **QA:** jede Note wird gegen Onsets im *kodierten* MP3 geprüft: 94–100 % liegen ≤ 20 ms an einem hörbaren Ereignis.
