import { networkInterfaces } from 'node:os';
import { createServer } from 'node:http';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { readFileSync, createReadStream, statSync } from 'node:fs';
import { resolve, extname, sep } from 'node:path';
import { Server, type Socket } from 'socket.io';
import { ackSchema, authSchema, commandSchema, type Ack, type View } from '../packages/contracts/index.js';
import { createSession, score, transition } from '../packages/core/index.js';
import { newCode, newId, openStore } from './store.js';

const hash = (value: string) => createHash('sha256').update(value).digest('hex');

export function createNexus(file: string, operatorKey: string) {
  const seed: unknown = JSON.parse(readFileSync('projects/wolkenkrone/project.json', 'utf8'));
  const atlas: unknown = JSON.parse(readFileSync('projects/wolkenkrone/atlas.json', 'utf8'));
  const store = openStore(file, atlas, [atlas, seed]);
  let state = store.state;
  const root = resolve('dist/web');
  const mime: Record<string, string> = {
    '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png',
  };
  const routes = ['/', '/creator', '/director', '/show', '/companion'];
  const http = createServer((req, res) => {
    const path = req.url?.split('?')[0] ?? '/';
    if (path === '/health') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true, version: 1 }));
      return;
    }
    const asset = resolve(root, '.' + (routes.includes(path) ? '/index.html' : path));
    if (!asset.startsWith(root + sep) || !mime[extname(asset)] || !statSync(asset, { throwIfNoEntry: false })?.isFile()) {
      res.writeHead(404);
      res.end('Nicht gefunden. Für die Produktion zuerst npm run build ausführen.');
      return;
    }
    res.writeHead(200, { 'Content-Type': mime[extname(asset)], 'X-Content-Type-Options': 'nosniff' });
    createReadStream(asset).on('error', () => res.destroy()).pipe(res);
  });
  const io = new Server(http, {
    maxHttpBufferSize: 32_768,
    allowRequest: (req, callback) => {
      try {
        const origin = req.headers.origin;
        callback(null, !origin || new URL(origin).host === req.headers.host);
      } catch {
        callback(null, false);
      }
    },
  });
  function lanAddresses() {
    const interfaces = Object.entries(networkInterfaces()).sort(([a], [b]) =>
      Number(b === 'en0') - Number(a === 'en0'));
    return interfaces.flatMap(([, addresses]) => (addresses ?? [])
      .filter(address => address.family === 'IPv4' && !address.internal)
      .map(address => address.address));
  }
  function snapshot(socket: Socket): View {
    const player = state.players[socket.data.playerHash];
    const operator = socket.data.operator === true;
    const { ready, ...session } = state.session;
    return {
      version: 1, session: { ...session, ready: {} }, scores: score(state.session),
      role: operator ? 'operator' : player ? 'player' : 'viewer',
      ...(operator ? { projects: state.projects, lanAddresses: lanAddresses(), joinCode: state.code, session: { ...session, ready } } : {}),
      ...(player ? { player: { name: player.name, team: player.team, ready: ready[player.id] ?? false } } : {}),
    };
  }
  const joinAttempts = new Map<string, { count: number; until: number }>();
  io.on('connection', socket => {
    const auth = authSchema.safeParse(socket.handshake.auth);
    if (auth.success) {
      const { operatorKey: key, playerToken } = auth.data;
      socket.data.operator = !!key && timingSafeEqual(Buffer.from(hash(key)), Buffer.from(hash(operatorKey)));
      if (playerToken) socket.data.playerHash = hash(playerToken);
    }
    socket.emit('snapshot', snapshot(socket));
    let timeWindow = 0;
    let requests = 0;
    socket.on('command', (input: unknown, respond: unknown) => {
      if (typeof respond !== 'function') return;
      const send = (ack: Ack) => respond(ackSchema.parse(ack));
      const reject = (error: string) => send({ accepted: false, revision: state.session.revision, error });
      if (Date.now() > timeWindow) {
        timeWindow = Date.now() + 1000;
        requests = 0;
      }
      if (++requests > 12) return reject('Zu viele Befehle.');
      const parsed = commandSchema.safeParse(input);
      if (!parsed.success) return reject('Ungültiger Befehl.');
      const { id, sessionId, action, expectedRevision } = parsed.data;
      const player = state.players[socket.data.playerHash];
      const operator = socket.data.operator === true;
      if (action.type === 'ready' ? !player : action.type !== 'join' && !operator) return reject('Keine Berechtigung.');
      const actor = action.type === 'join' ? 'join' : action.type === 'ready' ? player.id : 'operator';
      const duplicate = state.events.find(event => event.sessionId === sessionId && event.id === id);
      if (duplicate) {
        if (duplicate.actor !== actor || action.type === 'join') return reject('Befehls-ID wurde bereits verwendet.');
        return send({ accepted: true, revision: state.session.revision });
      }
      if (sessionId !== state.session.id || expectedRevision !== state.session.revision) {
        socket.emit('snapshot', snapshot(socket));
        return reject('Spielstand aktualisiert. Aktion bitte prüfen und erneut ausführen.');
      }
      let next = structuredClone(state);
      let playerToken: string | undefined;
      try {
        switch (action.type) {
          case 'join': {
            if (player || operator || next.session.phase !== 'lobby') throw new Error('Beitritt ist nur in der Lobby möglich.');
            const now = Date.now();
            for (const [address, entry] of joinAttempts) {
              if (entry.until <= now) joinAttempts.delete(address);
            }
            const address = socket.handshake.address;
            const entry = joinAttempts.get(address) ?? { count: 0, until: now + 60_000 };
            if (entry.count >= 20) throw new Error('Zu viele Beitrittsversuche. Warte eine Minute.');
            if (action.code !== next.code) {
              entry.count++;
              joinAttempts.set(address, entry);
              throw new Error('Der Session-Code stimmt nicht.');
            }
            playerToken = randomBytes(32).toString('hex');
            next.players[hash(playerToken)] = { id: newId(), name: action.name, team: action.team };
            break;
          }
          case 'ready':
            if (next.session.phase !== 'lobby') throw new Error('Bereitschaft ist nur in der Lobby änderbar.');
            next.session.ready[player.id] = action.value;
            break;
          case 'save':
            if (next.projects.some(project => project.id === action.project.id)) {
              next.projects = next.projects.map(project => project.id === action.project.id ? action.project : project);
            } else next.projects.push(action.project);
            break;
          case 'new': {
            if (!['lobby', 'end'].includes(next.session.phase) && !action.confirmed) throw new Error('Bitte das Beenden der laufenden Show bestätigen.');
            const project = action.projectId === undefined ? next.session.project : next.projects.find(item => item.id === action.projectId);
            if (!project) throw new Error('Projekt nicht gefunden.');
            next = { ...next, session: createSession(newId(), project), code: newCode(state.code), players: {} };
            break;
          }
          default:
            next.session = transition(next.session, action);
        }
      } catch (error) {
        return reject(error instanceof Error ? error.message : 'Befehl abgelehnt.');
      }
      if (action.type !== 'new') next.session.revision++;
      next.events.push({
        version: 1, id, sessionId, revision: action.type === 'new' ? expectedRevision + 1 : next.session.revision,
        actor, type: action.type, timestamp: new Date().toISOString(),
        ...(action.type === 'result' ? { resultTeam: action.team } : {}),
      });
      try {
        store.save(next);
      } catch (error) {
        console.error('Speichern fehlgeschlagen', error);
        return reject('Spielstand konnte nicht gespeichert werden.');
      }
      state = next;
      if (playerToken) socket.data.playerHash = hash(playerToken);
      send({ accepted: true, revision: state.session.revision, playerToken });
      for (const client of io.sockets.sockets.values()) client.emit('snapshot', snapshot(client));
    });
  });
  return { http, io };
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename)) {
  const key = process.env.NEXUS_OPERATOR_KEY || randomBytes(16).toString('hex');
  const { http } = createNexus('data/studio.json', key);
  const dev = process.argv.includes('--dev');
  http.listen(3000, dev ? '127.0.0.1' : '0.0.0.0', () => {
    console.log('NEXUS STUDIO · ' + (dev ? 'http://localhost:5173' : 'http://localhost:3000'));
    console.log('Regieschlüssel · ' + key);
  });
}
