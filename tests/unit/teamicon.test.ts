import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ICON_MAX_CHARS, checkSourceFile, cropSource, dataUrlBytes, isValidIconData, panCrop } from '../../packages/ui/teamIcon.js';

test('Team-Icon: quadratischer Ausschnitt, Zoom und Verschiebung bleiben im Bild', () => {
  assert.deepEqual(cropSource(1000, 500, { zoom: 1, x: 0, y: 0 }), { sx: 250, sy: 0, size: 500 });
  assert.deepEqual(cropSource(1000, 500, { zoom: 1, x: -1, y: 0 }), { sx: 0, sy: 0, size: 500 });
  assert.deepEqual(cropSource(1000, 500, { zoom: 2, x: 1, y: 1 }), { sx: 750, sy: 250, size: 250 });
  const clamped = cropSource(800, 600, { zoom: 99, x: 5, y: -5 });
  assert.ok(clamped.size >= 600 / 8 && clamped.sx + clamped.size <= 800 && clamped.sy >= 0);
  // Ziehen nach rechts verschiebt den Ausschnitt nach links (Bild folgt dem Finger).
  const moved = panCrop({ zoom: 1, x: 0, y: 0 }, 1000, 500, 100, 0, 260);
  assert.ok(moved.x < 0 && moved.y === 0);
  assert.equal(panCrop({ zoom: 1, x: 0, y: 0 }, 500, 500, 50, 50, 260).x, 0, 'quadratisch ohne Zoom: nichts zu verschieben');
});

test('Team-Icon: Validierung von Format und Größe', () => {
  const ok = 'data:image/webp;base64,' + 'A'.repeat(400);
  assert.ok(isValidIconData(ok));
  assert.ok(isValidIconData('data:image/jpeg;base64,' + 'QUJD'.repeat(100)));
  assert.ok(!isValidIconData('data:image/png;base64,' + 'A'.repeat(400)), 'PNG wird nicht gespeichert (zu groß)');
  assert.ok(!isValidIconData('data:image/svg+xml;base64,' + 'A'.repeat(400)), 'kein SVG (Skripte)');
  assert.ok(!isValidIconData('data:image/webp;base64,<script>' + 'A'.repeat(400)), 'nur Base64-Zeichen');
  assert.ok(!isValidIconData('data:image/webp;base64,' + 'A'.repeat(ICON_MAX_CHARS)), 'zu groß');
  assert.ok(!isValidIconData(42));
  assert.equal(dataUrlBytes('data:image/webp;base64,QUJD'), 3);
  assert.equal(dataUrlBytes('data:image/webp;base64,QUI='), 2);
  assert.equal(checkSourceFile({ type: 'image/jpeg', size: 3_000_000 }), null);
  assert.equal(checkSourceFile({ type: '', size: 2000, name: 'IMG_1234.HEIC' }), null);
  assert.match(checkSourceFile({ type: 'application/pdf', size: 1000 })!, /Foto/);
  assert.match(checkSourceFile({ type: 'image/png', size: 40 * 1024 * 1024 })!, /zu groß/);
});
