// Bewertet die Takt-Eins-Erkennung (Editor) an den eingebauten Songs mit bekannter Taktlage.  npx tsx tools/charts/downbeat-eval.ts
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { onsetEnvelope, estimateTempo, downbeatOffset } from '../../src/analysis/audio';
const dir = new URL('../../public/songs', import.meta.url).pathname;
let ok = 0, n = 0;
for (const id of readdirSync(dir).filter(d => !d.endsWith('.json'))) {
  const song = JSON.parse(readFileSync(`${dir}/${id}/song.json`, 'utf8'));
  const buf = execFileSync('ffmpeg', ['-loglevel', 'error', '-i', `${dir}/${id}/audio.mp3`, '-ac', '1', '-ar', '44100', '-f', 'f32le', '-'], { maxBuffer: 1 << 29 });
  const pcm = new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4);
  const oe = await onsetEnvelope(pcm, 44100, { hop: 256, size: 1024 });
  const est = estimateTempo(oe);
  const db = downbeatOffset(oe, est.bpm, est.offsetSec, 4);
  const spb = 60 / song.meta.bpm;
  const beatPos = ((((db - song.timing.offsetSec) / spb) % 4) + 4) % 4;
  const good = Math.min(beatPos, 4 - beatPos) < 0.15;
  n++; if (good) ok++;
  console.log(id.padEnd(22), est.bpm, 'downbeat at beat', beatPos.toFixed(2), good ? 'OK' : 'FALSCH');
}
console.log(`${ok}/${n} richtig`);
