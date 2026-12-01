// MP3/Audio -> Mono-PCM über ffmpeg (nur Node-Werkzeuge).
import { execFileSync } from 'node:child_process';

export function decodeMono(file: string, sr = 44100): Float32Array {
  const buf = execFileSync('ffmpeg', ['-loglevel', 'error', '-i', file, '-ac', '1', '-ar', String(sr), '-f', 'f32le', '-'], { maxBuffer: 1 << 30 });
  return new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4);
}
