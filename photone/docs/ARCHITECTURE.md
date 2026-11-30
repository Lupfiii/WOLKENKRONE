# Architektur

## Schichten

```
┌───────────────────────────── UI (Preact, src/ui) ─────────────────────────────┐
│ Titel · Menü · Bibliothek · Songdetail · Spiel · Ergebnis · Profil · Erfolge   │
│ Einstellungen · Kalibrierung · Training · Flow · Tutorial · Editor (lazy)      │
│ store.ts: Observable-Store, Navigation (Stapel), Toasts (Warteschlange), Dialog │
└───────┬──────────────────────────────┬───────────────────────────┬────────────┘
        │                              │                           │
┌───────▼────────┐   ┌─────────────────▼───────────────┐   ┌──────▼──────────────┐
│ src/game        │   │ src/audio                        │   │ src/data             │
│ GameController  │──▶│ AudioEngine (1 Kontext, iOS)     │   │ save.ts (localStorage│
│ GameRenderer    │   │ SongPlayer (Audio-Uhr, Pause)    │   │  + Backup, Export)   │
│ Background(GL)  │   │ Sfx (synthetisiert), Preview     │   │ catalog.ts (Fetch,   │
│ TouchInput      │   │ ContextClock (Kalibrierung)      │   │  Validierung, Cache) │
└───────┬────────┘   └──────────────────────────────────┘   │ idb.ts (eigene Songs)│
        │                                                   └─────────────────────┘
┌───────▼─────────────────────── src/core (DOM-frei, Unit-Tests) ───────────────────────┐
│ types.ts (Format v1 + Validierung) · tempo.ts · chart.ts · rules.ts · session.ts      │
│ chartgen.ts · progression.ts · settings.ts            src/analysis: FFT/Onsets/Tempo   │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

Spiellogik (Regeln, Bewertung, Punkte) ist vollständig von Darstellung, Audio und Persistenz getrennt. Die
`GameSession` erhält semantische Gesten (`press/swipe/release`) mit Songzeit und liefert Ereignisse an Renderer/SFX.

## Zeitmodell

1. `SongPlayer.play(from)` plant den `AudioBufferSourceNode` zu einer ctx-Zeit ein (negativer Start = Vorlauf fürs Intro).
2. Jeder Frame: `sync()` liest `getOutputTimestamp()` (Paar aus ctx-Ausgabezeit und `performance.now()`), filtert Jitter
   (gleitender Abgleich, harte Korrektur bei > 40 ms).
3. `songTime(perfMs)` bildet jeden Zeitpunkt (Frame oder Touch-Zeitstempel) auf die hörbare Songzeit ab.
4. Bewertungszeit = Songzeit − Audio-Offset (Kalibrierung); Darstellungszeit = Bewertungszeit − visueller Offset,
   monoton geglättet. Auto-Miss erst nach GOOD-Fenster + 45 ms Gnadenfrist (Eingaben werden im Event-Handler sofort,
   mit ihrem eigenen Zeitstempel verarbeitet).
5. Decoder-Versatz (MP3-Encoder-Delay) wird beim Start mit einer Klick-Probe gemessen und beim Abspielen kompensiert.

## Rendering

- **Hintergrund:** WebGL-Fragment-Shader (Aurora, Lichtstrahlen, Sterne, Perspektivgitter, RUSH-Regenbogen) in halber
  Auflösung, Uniforms aus AnalyserNode (Bass/Mitten/Höhen), Beat-Phase und Abschnittsenergie. Fallback: CSS-Verlauf.
- **Spielfeld:** Canvas 2D mit DPR-Begrenzung je Qualitätsstufe; perspektivische Projektion (Holds als Trapeze);
  alle Glows/Noten/Texte sind vorgerenderte Sprites; Partikel aus Objekt-Pool (keine Allokationen pro Frame).
- **Menüs:** DOM/CSS (Glas-Flächen, Übergänge), animierte generative Cover über einen gemeinsamen, gedrosselten Ticker,
  der während des Spiels pausiert.

## Persistenz und Robustheit

- Spielstand: versioniert, Migration/Validierung jedes Felds, Backup-Kopie, sofortiges Speichern nach jeder Runde und bei
  `visibilitychange/pagehide`, Export/Import.
- Eigene Songs: IndexedDB (`songs`, `audio`), strikte Validierung beim Laden.
- Service Worker: Precache der App-Shell (versioniert), Songs/Previews Cache-first (`photone-songs-v1`), Katalog Network-first.
- Speicher: genau ein dekodierter Song im Cache (`releaseSongAudio`), LRU(4) für Vorschauen, Partikel-Pool, Listener-Abbau
  in `GameController.destroy()`; E2E-Langzeittest misst den JS-Heap über mehrere Songs.

## Offline-Werkzeuge

- `tools/music`: eigene DSP (PolyBLEP-Oszillatoren, TPT-SVF, Biquads, FDN-Hall, Ping-Pong-Delay, Chorus, Kompressor,
  Lookahead-Limiter, LUFS-Messung), ~30 Instrumente, Song-DSL, Mixer mit Auto-Gain-Staging, Mastering auf Ziel-LUFS.
- `tools/charts`: Chart-Erzeugung aus Kompositionsdaten, QA gegen das kodierte MP3.
- `tools/pwa`: Icons/Startbilder (Playwright-Rendering), Service-Worker-Generierung.
- `tools/e2e`: Playwright-Suite inkl. In-Page-Spielbot (echte PointerEvents zur exakten Audiozeit).
