# PHOTONE Studio – Songproduktion

Alle Songs von PHOTONE sind **Eigenkompositionen**, die vollständig per Code synthetisiert werden
(keine Samples, keine fremden Aufnahmen). Dadurch sind sie lizenzfrei (CC0) und die Beatmaps liegen
sample-genau auf der Musik, weil sie aus denselben Notendaten erzeugt werden.

```
tools/music/
  dsp.ts          Oszillatoren (PolyBLEP), Filter (SVF/Biquad), Hall (FDN), Delay, Chorus, Kompressor, Limiter, LUFS
  instruments.ts  Instrumente (Drums, Bässe, Synths, Klavier, E-Piano, Gitarre, Stimme, FX)
  theory.ts       Notennamen, Skalen, Akkorde, Stimmführung
  song.ts         Song-DSL (Song, Track: hits/melody/chords/bass/arp/roll/...)
  mix.ts          Spureffekte, Sidechain, Busse, Auto-Gain-Staging, Mastering (Lautheit + Limiter)
  render.ts       CLI: rendert songs/*.ts -> public/songs/<id>/{audio,preview}.mp3 + tools/charts/events/<id>.json
  songs/<id>.ts   ein Song pro Datei (Default-Export: compose(): Song)
```

## Arbeitsablauf je Song

```bash
npx tsx tools/music/render.ts <id>      # rendert (~40–90 s)
npx tsx tools/charts/build.ts <id>      # erzeugt Charts (Leicht/Normal/Schwer/Extrem) -> public/songs/<id>/song.json
npx tsx tools/charts/qa.ts <id>         # Sync-, Tempo- und Spielbarkeitsprüfung gegen das echte MP3
ffmpeg -loglevel error -y -i public/songs/<id>/audio.mp3 -lavfi "showspectrumpic=s=1400x500:legend=0:scale=log:fscale=log" /tmp/<id>.png   # Spektrogramm ansehen
```

## Song-Gerüst

Siehe `songs/velvet-circuit.ts` als Referenz.

```ts
import { Song } from '../song';
import { kick, clap, hat, subBass, supersaw } from '../instruments';

export default function compose(): Song {
  const s = new Song({ id, title, artist, genre, blurb, palette: ['#..', '#..', '#..'], cover: { motif, seed },
                       unlockLevel, previewBar, levels: [easy, normal, hard, extreme] },
                     { bpm, bars, seed, lufs: -10.5 });
  s.section('Intro', 0, 0.3).section('Drop', 32, 1) ...;   // Energie 0..1 steuert Chartdichte und Visuals
  const k = s.track('kick', 'kick', kick({...}), { gain: 0, fx: {...} });
  k.hits('x...x...x...x...', 0, 32);
  ...
  return s;
}
```

### Track-Methoden (Takte sind 0-basiert, `toBar` exklusiv)

| Methode | Zweck |
|---|---|
| `hits(pattern, fromBar, toBar, {p, v, steps, len, pan})` | 16 Schritte/Takt (mehrtaktige Pattern erlaubt). `X` Akzent (wird im Chart oft zum Swipe), `x` 0.92, `o` 0.68, `-` Ghost 0.42, `.` Pause |
| `melody(bar, "A4:2 C5:2 E5:4! r:2 ^D5:2 [C5,E5]:4 A4:2-")` | Dauern in 16teln. `!` Akzent, `-` leise, `^` Glide, `r` Pause, `[..]` Akkord, `@a`/`@ao` Vokal (nur `vox`; Reihenfolge `D6:8!@a`) |
| `chords(fromBar, toBar, ['Am7','F*2','G*0.5'], {rhythm, lo, hi, size, gap, v})` | Akkordfolge mit automatischer Stimmführung. `*n` = Takte. Rhythmus: `x` Anschlag, `_` halten |
| `bass(fromBar, toBar, prog, 'r_..r_.r..r_.o.5', {octave, glide})` | `r` Grundton, `o` Oktave, `5` Quinte, `3` Terz, `7` Septime, `b` Halbton darunter |
| `arp(fromBar, toBar, prog, {rate, mode, octaves, lo, hi})` | `rate` in 16teln, `mode` up/down/updown/random/pattern |
| `roll(fromBar, toBar, {stages:[4,8,16,32], v0, v1})` | Snare-/Clap-Wirbel für Builds |
| `add(beat, dur, pitch, v, extra)`, `clear(fromBeat, toBeat)`, `map(fromBar, toBar, fn)` | Einzelnoten, Lücken, Variationen |

Akkordqualitäten: `'' maj m dim aug sus2 sus4 5 6 m6 7 maj7 m7 mmaj7 m7b5 dim7 add9 madd9 9 m9 maj9 7sus4 m11`, Slash-Akkorde `C/E`.

### Instrumente (`instruments.ts`)

* **Drums:** `kick`, `hardKick` (Hardstyle), `snare`, `clap`, `hat` (`decay` 0.04 geschlossen … 0.3 offen), `cymbal` (`ride: true` für Ride), `tom` (Tonhöhe = Note), `shaker`, `rim`, `chipNoise`
* **Bässe:** `subBass`, `sawBass`, `acidBass` (303), `reeseBass` (DnB), `wobbleBass` (`mod` = LFO-Zyklen pro Beat je Note), `fmBass`, `pluckString` (Karplus-Strong, auch E-Bass)
* **Synths/Keys:** `supersaw`, `stab`, `pluck`, `squareLead`, `chipPulse`, `chipTri`, `fmEP` (Rhodes), `bell`, `organ`, `piano`, `pad`, `vox` (Formant-Stimme)
* **Gitarre:** `pluckString` + Spureffekt `amp: { gain: 8..30 }` (Verzerrer + Box). Powerchords als `[E3,B3,E4]`, Palm-Mute über `tag: 'mute'` bzw. `pluckString({ mute: true })`
* **FX:** `riser`, `downlifter`, `impact`, `reverseCymbal`

### Spureffekte (`fx`)

`hp, lp, eq[], drive, amp, crush, comp, chorus, width, sidechain (0..1), scRelease (Beats), reverb (Send 0..1), delay (Send 0..1), autoLp/autoHp ([Beat, Hz][]), volAuto ([Beat, dB][]), gate {rate, depth}`.
Busse pro Song: `s.reverb({decay, damp, size, predelayMs})`, `s.delay({beats, feedback})`.

### Mix: Auto-Gain-Staging

Jede Spur wird nach ihrer **Rolle** automatisch auf eine Ziel-Lautheit (K-gewichtet, nur aktive Passagen) gebracht
(`ROLE_TARGET` in `mix.ts`: kick −14, bass −16.5, snare −17.5, clap −18.5, lead −17.5, vocal −18, guitar −18.5,
keys −20.5, chords −21, arp −22.5, pad −24, hat −27, perc −28, cymbal −26, fx −24).
`gain` in `s.track(...)` ist eine **Korrektur in dB relativ zu diesem Ziel** (typisch −6 … +3).
Der Master wird auf `lufs` (Standard −10.5 LUFS integriert, Lo-Fi ≈ −12.5) bei −1 dBFS Peak normiert.

## Charts

Die Charts entstehen automatisch (`src/core/chartgen.ts`): pro 4-Takt-Phrase folgt der Chart der Quelle mit dem
höchsten Gewicht (`lead`/`vocal` = 1, Drums 0.7, bass/arp/keys/guitar 0.6, chords/pad 0.4, sonst 0.2).
Eigene Gewichte: `s.track(..., { chart: { weight: 0.9 } })`. Akzente (`X`, `!`), Crashes und Impacts erzeugen Swipes,
lange Töne Holds; die Melodiekontur bestimmt die Spurwechsel. Abschnittsenergie (0..1) skaliert die Notendichte.

## Qualitätskriterien

* Länge 2:00–2:50, Intro mit rhythmischem Element (erste Noten nach ≤ 8 s), klare Steigerung (Build → Drop), Variation statt Copy-Paste.
* **Nur Originalmelodien** – keine Nachbildung bekannter Songs.
* QA: Tempo korrekt erkannt, ≥ 90 % der Noten ≤ 20 ms an Onsets, keine Spielbarkeitsfehler. LUFS ≈ Ziel, Peak ≤ −1 dBFS.
* Spektrogramm prüfen: keine leeren Lücken, Arrangement erkennbar, Höhen vorhanden.
