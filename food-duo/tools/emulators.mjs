// Startet die Firebase-Emulatoren (Auth + Firestore) mit dem Demo-Projekt „demo-food-duo“
// und führt optional einen Befehl aus. Demo-Projekte benötigen keine Zugangsdaten und erreichen nie die Cloud.
//   node tools/emulators.mjs                → Emulatoren starten (lokale Entwicklung / Offline-Betrieb)
//   node tools/emulators.mjs -- <befehl …>  → Emulatoren starten, Befehl ausführen, wieder beenden
import { spawn } from 'node:child_process';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const separator = process.argv.indexOf('--');
const command = separator >= 0 ? process.argv.slice(separator + 1).join(' ') : '';
const project = process.env.FOOD_DUO_EMULATOR_PROJECT || 'demo-food-duo';
const env = { ...process.env };
if (env.HTTPS_PROXY || env.https_proxy) {
  // firebase-tools ignoriert NO_PROXY – Loopback-Aufrufe sonst über den Proxy (siehe Kommentar in der Datei).
  env.NODE_OPTIONS = `${env.NODE_OPTIONS ?? ''} --require ${resolve(root, 'tools/loopback-no-proxy.cjs')}`.trim();
}
const cli = resolve(root, 'node_modules/firebase-tools/lib/bin/firebase.js');
const args = command
  ? [cli, 'emulators:exec', '--only', 'auth,firestore', '--project', project, command]
  : [cli, 'emulators:start', '--only', 'auth,firestore', '--project', project];
const child = spawn(process.execPath, args, { cwd: root, env, stdio: 'inherit' });
child.on('exit', code => process.exit(code ?? 1));
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => child.kill(signal));
