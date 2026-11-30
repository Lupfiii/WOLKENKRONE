# Song- und Beatmap-Format (`photone.song`, Version 1)

Eine Songdatei (`song.json`) enthält Metadaten, Timing und alle Schwierigkeitsgrade. Zeiten von Noten sind **Beats**,
nicht Sekunden – die Tempo-Map rechnet um. Validierung: `validateSongFile()` in `src/core/types.ts` (wird bei jedem Laden,
Import und Speichern ausgeführt; Daten aus Netz/Datei/IndexedDB gelten als unvertrauenswürdig).

```jsonc
{
  "format": "photone.song",
  "version": 1,
  "meta": {
    "id": "velvet-circuit",            // ^[a-z0-9][a-z0-9-]{0,63}$
    "title": "Velvet Circuit", "artist": "Satin Arcade", "genre": "House",
    "bpm": 124, "durationSec": 158.0,
    "audio": "audio.mp3",              // relativ zur song.json; eigene Songs: IndexedDB-Schlüssel "audio:<id>"
    "preview": "preview.mp3", "previewStartSec": 77.5,
    "palette": ["#ff4f9a", "#6c3bff", "#ffd36e"],
    "cover": { "motif": "rings", "seed": 124 },   // generatives, animiertes Cover
    "license": "CC0 1.0 – …", "credits": "…", "unlockLevel": 0, "custom": false
  },
  "timing": {
    "offsetSec": 0.12,                 // Audiozeit (s), an der Beat 0 liegt
    "tempo": [{ "beat": 0, "bpm": 124 }],  // stückweise konstant, aufsteigend, erster Punkt bei Beat 0
    "beatsPerBar": 4
  },
  "sections": [{ "beat": 0, "name": "Intro", "energy": 0.25 }],   // Energie 0..1: Visuals, Chartdichte
  "charts": [
    {
      "id": "easy" | "normal" | "hard" | "extreme",
      "level": 1..15, "lanes": 3,
      "notes": [
        { "b": 16,   "lane": 1, "type": "tap" },
        { "b": 18,   "lane": 0, "type": "hold",  "len": 2 },
        { "b": 21,   "lane": 2, "type": "hold",  "len": 1.5, "dir": "right" },   // Hold mit Abschluss-Swipe
        { "b": 23.5, "lane": 1, "type": "swipe", "dir": "up" }
      ]
    }
  ]
}
```

## Katalog (`songs/index.json`, `photone.catalog` v1)

Liste aller eingebauten Songs mit Metadaten und Stufen je Schwierigkeit (für die Bibliothek ohne Laden aller Charts).

## Paket (`.photone`, Editor-Export)

ZIP mit `song.json` (Format wie oben, `meta.custom = true`) und der Original-Audiodatei. Beim Import werden Größe,
Format, Validierung und eindeutige ID geprüft.

## Spielstand (`photone.save`)

`localStorage` (`photone.save` + automatische Backup-Kopie `photone.save.backup`), versioniertes Profil (`PROFILE_VERSION`)
mit Migration (`migrateProfile`), Export/Import als JSON über die Einstellungen.
