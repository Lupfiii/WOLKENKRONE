# Music Engine & Rhythm Gameplay 2.0

Stand 01.12.2026. Alle Zahlen stammen aus tatsächlich ausgeführten Läufen in der Entwicklungsumgebung
(Werkzeuge in `tools/charts/*-eval.ts`, Tests in `tests/engine.test.ts`).

## 1. Analyse-Engine (`src/analysis/engine.ts`)

Rein in TypeScript, ohne Modelle oder Server – läuft auf dem iPhone im Browser (≈ 2,7 s je 2:30-Song in Node auf
x86; auf dem iPhone geschätzt 4–10 s, mit Fortschrittsanzeige und Abbruch).

| Stufe | Verfahren |
|---|---|
| Vorverarbeitung | Mono, Halbband-Dezimierung auf 22–24 kHz |
| STFT | Hann 512, Hop 128 (≈ 5,4 ms), 56 log. Bänder 30 Hz–11 kHz, Chroma |
| Trennung | **Harmonic-Percussive Source Separation** (Median über Zeit ±80 ms bzw. Frequenz ±4 Bänder, Wiener-Masken) |
| Ereignisse | Getrennter Spektralfluss je Klasse: **Kick** (perkussiv < 150 Hz), **Snare/Clap** (perkussiv 160–450 Hz + 1,5–5 kHz), **Hi-Hat** (perkussiv > 6,5 kHz), **Bass** (harmonisch 40–220 Hz), **Melodie/Gesang** (harmonisch 220 Hz–4 kHz, bandweiser Fluss erfasst auch Tonhöhenwechsel) |
| Peaks | Adaptive Schwelle (gleitender Median × k + δ), Mindestabstand je Klasse, parabolische Subframe-Interpolation, Latenzkorrektur je Klasse |
| Holds | Sustain-Messung harmonischer Ereignisse (Pegel bleibt über ½ Spitze) |
| Konturen | Tonhöhen-Schwerpunkt des harmonischen Spektrums → Spurwechsel folgen der Melodie |
| Tempo | Autokorrelation + Oktav-/Triolen-Hypothesen + Tempo-Prior, Feinsuche ±0,6 BPM |
| Beats | **Beat-Tracking per dynamischer Programmierung** (Ellis), Tempo-Map bei anhaltenden Tempowechseln (> 3 % über 2 Blöcke) |
| Takt-Eins | Chroma-/Energie-Novelty auf Beat- und Taktebene |
| Struktur | Energie je Takt → Intro, Strophe, **Build-up**, **Drop**, **Break**, Outro; **stille Passagen** |

KI-/ML-Verfahren (z. B. Demucs, Spleeter, madmom-RNNs, Essentia-TensorFlow) wurden geprüft und verworfen: Modelle
von 30–300 MB, WebAssembly/WebGPU-Laufzeit und Minuten an Rechenzeit pro Song sind auf dem iPhone in einer PWA nicht
praktikabel und widersprechen dem Offline-/Speicherziel. Die klassische DSP-Kette erreicht die unten gemessene
Genauigkeit in Sekunden.

### Messung gegen Ground Truth (13 Songs, deren Noten exakt bekannt sind; `npx tsx tools/charts/engine-eval.ts`)

| Klasse | Recall (≤ 30 ms) | Precision | Median-Zeitversatz |
|---|---|---|---|
| Hi-Hat | 98 % | 94 % | −0,1 ms |
| Snare/Clap | 88 % | 91 % | 0,0 ms |
| Kick | 73 % | 72 % | +0,9 ms |
| Melodie/Gesang | 54 % | 74 % | −0,1 ms |
| Bass | 51 % | 73 % | +0,3 ms |
| Tempo | **13/13 exakt** | | |

Niedriger Recall bei Melodie/Bass betrifft vor allem gebundene (Legato-)Töne ohne Anschlag; für Beatmaps ist die
Precision entscheidend, weil nur die prägnantesten Ereignisse zu Pads werden.

## 2. Beatmap-Engine (`src/core/chartgen.ts`, `src/analysis/candidates.ts`)

* **Jedes Pad = ein erkanntes Ereignis.** Kandidaten werden nur auf das Raster eingerastet, wenn sie innerhalb von ⅓
  Rasterschritt liegen; leere Raster-Positionen erzeugen nie Pads. Pausen enthalten keine Kandidaten.
* **Genre-Profile:** *drive* (Techno, Hardstyle, House, EDM, DnB – Kick/Bass führen), *vocal* (Pop, Rock, Indie –
  Melodie/Gesang führt), *balanced*; Wahl über Genre-Tag bzw. perkussiven Anteil.
* **Musikalische Bedeutung:** je 4-Takt-Phrase führt die stärkste Stimme; Dichte folgt der Abschnittsenergie
  (Drops dicht, Breaks luftig).
* **Pad-Typen:** Holds nur auf gemessenem Sustain; **Swipes nur auf starken Akzenten** (gleichzeitige kräftige Ereignisse,
  Crashes, Drop-Beginn) mit Mindestabstand 16/8/4/2 Beats; Hold-Swipes nur, wenn der Ton in einen Akzent/Abschnitt mündet;
  **Doppel-Pads nur auf den stärksten Akzenten** (Abstand 16/6/3 Beats). Kein Zufall bei Typen oder Spuren.
* **Spurwahl:** Melodiekontur → Spurwechsel; gleiche Tonhöhe in schneller Folge → Triller zwischen Nachbarspuren;
  Balance über gleitendes Fenster; Jack-Schutz ≥ 125 ms.
* **Pattern-System:** Takte mit identischem Rhythmus erhalten dieselbe Spurfolge (1. Wiederholung identisch,
  2. gespiegelt, …) – wiedererkennbar und dennoch abwechslungsreich.

## 3. Qualitätskontrolle (`src/core/chartquality.ts`)

Bewertet Sync zu unabhängig erkannten Onsets, Relevanz (Stärke-Perzentil), Rasterkonsistenz, Dichte/Spitzen,
Spielbarkeit, Pads in Pausen, Spurdominanz, Monotonie, Vielfalt, schnelle Weit-Sprünge → Punktzahl 0–100.
Unter 80 Punkten werden bis zu 5 Varianten (Dichte, Mindeststärke, Variante) erzeugt und die beste gewählt.

Ergebnisse eingebaute Songs (Referenz = Onsets des **MP3**, unabhängig von den Kompositionsdaten): 52 Charts,
Punktzahl 89–100 (Bericht `tools/charts/quality-report.json`).

**Blindtest Import** (`npx tsx tools/charts/import-eval.ts`): jedes MP3 wie ein fremder Song nur aus dem Audio
analysiert und gechartet → 92–100 % der Pads liegen ≤ 30 ms an einer echten Note der Komposition, Tempo 13/13 exakt.

## 4. Synchronisation

* Zeitreferenz ist die Audio-Hardware-Uhr (`getOutputTimestamp`), jede Berührung wird mit ihrem Event-Zeitstempel bewertet.
* **Display-Latenzkompensation:** Die Pad-Position wird für den Zeitpunkt berechnet, an dem das Bild sichtbar wird
  (gemessenes Bildintervall voraus), nicht für den Renderzeitpunkt.
* Audio-/Touch-Latenz: Kalibrierung (Metronom-Tippen + visueller Abgleich) und **automatische Nachkalibrierung**
  (gedämpft, max. ±15 ms je Runde, nur bei ≥ 60 gleichmäßigen Treffern; abschaltbar).
* Drift-Schutz: gefilterte Abbildung Performance-Uhr → Audio-Uhr, harte Neusynchronisierung > 40 ms, monotone Darstellung;
  nach Pausen wird die Quelle exakt an der Pausenposition neu eingeplant.

## 5. Grenzen und was nur ein Spieltest zeigen kann

Automatisch geprüft: zeitliche Lage, Spielbarkeit, Dichte, Struktur, Vielfalt. **Nicht automatisch prüfbar:** ob sich
ein Chart „richtig“ anfühlt, ob die gewählte Stimme die intuitiv erwartete ist, ob Swipes an den gefühlt passenden
Stellen liegen. Das erfordert Spieltests auf dem iPhone.
