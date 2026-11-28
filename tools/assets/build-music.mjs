// Musik-Pipeline: CC0-Titel von OpenGameArt (Originale in assets-src/music-oga, nicht im Repository) →
// lautheitsnormalisierte MP3s (−16 LUFS, 112 kbit/s) in packages/audio/music + Metadaten mit Lizenzangaben.
// Aufruf: npm --prefix tools/assets run music
import { execFileSync } from 'node:child_process';
import { mkdirSync, statSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const source = resolve('../../assets-src/music-oga');
const out = resolve('../../packages/audio/music');
mkdirSync(out, { recursive: true });

// Alle Titel: Lizenz CC0 laut Seite (einzige angegebene Lizenz), geprüft am 28.11.2026.
const tracks = [
  { mood: 'lobby', file: 'happy_adveture.mp3', title: 'Happy Adventure (Loop)', author: 'TinyWorlds', page: 'https://opengameart.org/content/happy-adventure-loop' },
  { mood: 'intro', file: 'Adventure Theme Intro.wav', title: 'Adventure Intro Title [Cinematic, Epic]', author: 'nene', page: 'https://opengameart.org/content/adventure-intro-title-cinematic-epic' },
  { mood: 'journey', file: 'the_field_of_dreams.mp3', title: 'The Field Of Dreams', author: 'pauliuw', page: 'https://opengameart.org/content/the-field-of-dreams' },
  { mood: 'tension', file: 'Unexplored short ver.mp3', title: 'Unexplored (short ver.) [Orchestra Music]', author: 'TAD', page: 'https://opengameart.org/content/unexplored-short-ver-orchestra-music' },
  { mood: 'battle', file: 'determined_pursuit_loop.wav', title: 'Determined Pursuit (epic orchestra loop)', author: 'Emma_MA', page: 'https://opengameart.org/content/determined-pursuit-epic-orchestra-loop' },
  { mood: 'triumph', file: 'Victory1_1.mp3', title: 'Victory Theme for RPG', author: 'cynicmusic', page: 'https://opengameart.org/content/victory-theme-for-rpg' },
  { mood: 'finale', file: 'ChoirChordsBassMaster.wav', title: 'Epic Endgame Cinematic', author: 'cynicmusic', page: 'https://opengameart.org/content/epic-endgame-cinematic' },
  { mood: 'credits', file: 'End_Credits_Theme_ogg.ogg', title: 'End Credits Theme', author: 'Cleyton Kauffman', page: 'https://opengameart.org/content/end-credits-theme' },
];

const meta = [];
for (const track of tracks) {
  const target = resolve(out, `${track.mood}.mp3`);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', resolve(source, track.file), '-af', 'loudnorm=I=-16:TP=-1.5:LRA=11', '-ar', '44100', '-ac', '2',
    '-codec:a', 'libmp3lame', '-b:a', '112k', '-map_metadata', '-1', target]);
  const duration = Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', target]).toString().trim());
  meta.push({ ...track, file: `${track.mood}.mp3`, license: 'CC0 1.0', duration: Math.round(duration * 10) / 10, bytes: statSync(target).size });
  console.log(`${track.mood.padEnd(8)} ${(statSync(target).size / 1024).toFixed(0)} KB  ${duration.toFixed(1)} s  ${track.title}`);
}
writeFileSync(resolve(out, 'tracks.ts'), `// Automatisch erzeugt von tools/assets/build-music.mjs – Lizenz aller Titel: CC0 1.0 (OpenGameArt, geprüft 28.11.2026).
export interface MusicTrack { mood: string; file: string; title: string; author: string; page: string; license: string; duration: number; bytes: number }
export const musicTracks: MusicTrack[] = ${JSON.stringify(meta, null, 1)};
`);
