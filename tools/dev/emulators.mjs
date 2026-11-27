// Startet die Firebase-Emulatoren (Auth + Realtime Database) mit Demo-Projekt und führt optional einen Befehl aus.
// Verwendung:  node tools/dev/emulators.mjs                → Emulatoren starten (LAN-/Entwicklungsbetrieb)
//              node tools/dev/emulators.mjs -- <befehl …>  → Emulatoren starten, Befehl ausführen, beenden
import { spawn } from 'node:child_process';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const separator = process.argv.indexOf('--');
const command = separator >= 0 ? process.argv.slice(separator + 1).join(' ') : '';
const project = process.env.NEXUS_EMULATOR_PROJECT || 'demo-wolkenkrone';
const env = { ...process.env };
if (env.HTTPS_PROXY || env.https_proxy) {
  env.NODE_OPTIONS = `${env.NODE_OPTIONS ?? ''} --require ${resolve(root, 'tools/dev/loopback-no-proxy.cjs')}`.trim();
}
// --lan: Emulatoren auf allen Netzwerkschnittstellen (Smartphones im WLAN, firebase.lan.json), sonst nur 127.0.0.1.
const config = process.argv.includes('--lan') ? ['--config', resolve(root, 'firebase.lan.json')] : [];
const cli = resolve(root, 'node_modules/firebase-tools/lib/bin/firebase.js');
const args = command
  ? [cli, 'emulators:exec', ...config, '--only', 'auth,database', '--project', project, command]
  : [cli, 'emulators:start', ...config, '--only', 'auth,database', '--project', project];
const child = spawn(process.execPath, args, { cwd: root, env, stdio: 'inherit' });
child.on('exit', code => process.exit(code ?? 1));
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => child.kill(signal));
