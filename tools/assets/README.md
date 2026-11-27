# Asset-Pipeline

Erzeugt die eingecheckten Laufzeit-Assets aus den lizenzierten Originalpaketen. Die Originale werden **nicht** ins Repository übernommen (Lizenzbedingungen, öffentliches Repo) und liegen lokal in `assets-src/` (git-ignoriert).

## Erwartete Struktur

```
assets-src/
  CinderUI_v2.0/                   ← Inhalt von CinderUI_v2.0.zip (PNG_4K, PNG_1080p, manifest.json …)
  ZatAmazer_Voxel_Treasure_Pack_32/GLB/…   ← GLB-Ordner aus ZatAmazer_Voxel_Treasure_Pack_32.zip
  Ancient_Dungeon_Kit_FREE/GLB/…    ← GLB-Paket aus 01_FREE_SAMPLE.rar (Cheriat_Ancient_Dungeon_Kit_FREE_GLB.zip)
  free-fantasy-ui-sounds-audio/*.wav
```

## Ausführen

```bash
npm --prefix tools/assets ci
npm run assets            # UI-Sprites, 3D-Modelle und Soundeffekte neu erzeugen
```

Einzeln: `node tools/assets/build-ui.mjs`, `node tools/assets/build-models.mjs`, `node tools/assets/build-audio.mjs` (benötigt `ffmpeg`).

| Skript | Ziel | Verfahren |
|---|---|---|
| `build-ui.mjs` | `packages/ui/sprites/` | Kuratierte Sprites als WebP (2×), Icon-Atlanten, `sprites.ts` mit 9-Slice-Daten |
| `build-models.mjs` | `packages/graphics/models/` | Voxel-Normalen entfernen (Flat-Shading), verschweißen, vereinfachen, Meshopt + Quantisierung, Texturen WebP ≤ 1024 px |
| `build-audio.mjs` | `packages/audio/sfx/` | WAV → MP3 (VBR ~160 kbit/s), kein Pegeleingriff |

Lizenzen und Verwendungszweck: siehe `ASSET_MANIFEST.md`.
