// Kodiert die Fantasy-UI-Soundeffekte für den Browser (MP3, 44,1 kHz, Stereo, VBR ~160 kbit/s).
// Quelle: assets-src/free-fantasy-ui-sounds-audio (lokal). Ziel: packages/audio/sfx. Benötigt ffmpeg im PATH.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, existsSync, rmSync, statSync } from 'node:fs';
import { join, resolve, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const source = join(root, 'assets-src/free-fantasy-ui-sounds-audio');
const out = join(root, 'packages/audio/sfx');
if (!existsSync(source)) throw new Error('Soundpaket fehlt unter ' + source);
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
let total = 0;
for (const file of readdirSync(source).filter(name => name.endsWith('.wav')).sort()) {
  const target = join(out, basename(file, '.wav') + '.mp3');
  // Kein Pegel-Eingriff: Die Dateien sind laut Hersteller bereits auf < −0,3 dBTP gemastert.
  execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', join(source, file), '-codec:a', 'libmp3lame', '-q:a', '2', '-ar', '44100', target]);
  total += statSync(target).size;
  console.log(basename(target), (statSync(target).size / 1024).toFixed(1), 'KiB');
}
console.log('Gesamt', (total / 1024).toFixed(0), 'KiB');
