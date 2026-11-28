import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { ASSETS, PACKS, attributions, classify, credits, packSummary } from '../../packages/assets/registry.js';
import { scan } from '../../tools/assets/build-registry.js';
import { musicTracks } from '../../packages/audio/music/tracks.js';

test('Asset-Registry: jede ausgelieferte Datei ist registriert und das Inventar ist aktuell', () => {
  const files = scan();
  const unknown = files.filter(file => !classify(file.path)).map(file => file.path);
  assert.deepEqual(unknown, [], 'Nicht registrierte Dateien – Regel in packages/assets/registry.ts ergänzen');
  const inventory = JSON.parse(readFileSync('packages/assets/inventory.json', 'utf8')) as { path: string; bytes: number }[];
  assert.deepEqual(inventory, files, 'Inventar veraltet – npm run assets:registry ausführen');
  assert.equal(ASSETS.length, files.length);
});

test('Asset-Registry: Lizenzangaben vollständig, Pflicht-Namensnennungen im Abspann', () => {
  for (const pack of Object.values(PACKS)) {
    assert.ok(pack.name && pack.author && pack.source && pack.license, pack.id);
    if (pack.attributionRequired) {
      assert.ok(pack.attribution, `${pack.id}: Pflicht-Namensnennung fehlt`);
      assert.ok(credits().some(([, text]) => text.includes(pack.author.split(',')[0])), `${pack.id}: nicht im Abspann`);
      assert.ok(attributions().includes(pack.attribution!));
    }
  }
  // Jedes Paket mit Dateien ist im Manifest dokumentiert.
  const manifest = readFileSync('ASSET_MANIFEST.md', 'utf8');
  for (const { pack, files } of packSummary()) if (files) assert.ok(manifest.includes(pack.author.split(',')[0]) || manifest.includes(pack.name.split(' ')[0]), `${pack.id} fehlt im ASSET_MANIFEST.md`);
  // Musik: jede Datei hat Titel-Metadaten mit CC0 und Quellseite.
  const music = ASSETS.filter(asset => asset.kind === 'music');
  assert.equal(music.length, musicTracks.length);
  for (const track of musicTracks) { assert.equal(track.license, 'CC0 1.0'); assert.match(track.page, /^https:\/\/opengameart\.org\//); }
});
