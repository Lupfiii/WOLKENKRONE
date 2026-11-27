// Lokaler Komplettbetrieb ohne Cloud: Firebase-Emulatoren (Auth + Realtime Database) und Vite-Entwicklungsserver.
// Aufruf: npm run dev:local  → http://localhost:5173/?emulator=1  (im LAN: http://<IP>:5173/?emulator=1)
import { spawn } from 'node:child_process';
import { networkInterfaces } from 'node:os';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const lan = Object.values(networkInterfaces()).flat().filter(item => item && item.family === 'IPv4' && !item.internal).map(item => item.address);
const children = [
  spawn(process.execPath, [resolve(root, 'tools/dev/emulators.mjs'), '--lan'], { cwd: root, stdio: 'inherit' }),
  spawn(process.execPath, [resolve(root, 'node_modules/vite/bin/vite.js'), '--host'], { cwd: root, stdio: 'inherit' }),
];
setTimeout(() => {
  console.log('\nWOLKENKRONE lokal:');
  console.log('  Regie:   http://localhost:5173/admin/?emulator=1');
  for (const address of lan) console.log(`  LAN:     http://${address}:5173/?emulator=1   (Smartphones im selben WLAN)`);
  console.log('  Im Emulator legt „Konto anlegen“ + „Im Emulator freischalten“ eine Spielleitung an.\n');
}, 4000);
const stop = code => { for (const child of children) child.kill(); process.exitCode = code; };
for (const child of children) child.on('exit', code => stop(code ?? 0));
process.on('SIGINT', () => stop(0));
process.on('SIGTERM', () => stop(0));
