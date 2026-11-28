// Erzeugt packages/assets/inventory.json (Pfad + Größe aller ausgelieferten Asset-Dateien).
// Aufruf: npm run assets:registry  ·  Prüfung: tests/unit/assets.test.ts (jede Datei registriert, Inventar aktuell)
import { readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { ASSET_DIRS, ASSET_EXTENSIONS, classify } from '../../packages/assets/registry.js';

const root = resolve(import.meta.dirname, '../..');
export function scan(): { path: string; bytes: number }[] {
  const files: { path: string; bytes: number }[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const full = join(dir, name);
      if (statSync(full).isDirectory()) walk(full);
      else if (ASSET_EXTENSIONS.test(name)) files.push({ path: relative(root, full).split('\\').join('/'), bytes: statSync(full).size });
    }
  };
  for (const dir of ASSET_DIRS) walk(join(root, dir));
  return files.sort((a, b) => a.path.localeCompare(b.path));
}

if (process.argv[1] && import.meta.filename === resolve(process.argv[1])) {
  const files = scan();
  const unknown = files.filter(file => !classify(file.path));
  writeFileSync(join(root, 'packages/assets/inventory.json'), JSON.stringify(files, null, 1) + '\n');
  console.log(`${files.length} Dateien inventarisiert${unknown.length ? `, NICHT registriert: ${unknown.map(file => file.path).join(', ')}` : ''}.`);
  if (unknown.length) process.exitCode = 1;
}
