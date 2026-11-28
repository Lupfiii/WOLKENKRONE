// Erzeugt database.rules.json (Firebase Realtime Database Security Rules) aus lesbaren Bausteinen.
// Aufruf: node tools/rules/build-rules.mjs   ·   Prüfung im CI: node tools/rules/build-rules.mjs --check
// Grundsatz: alles verboten, außer pfadgenau erlaubt. Rollen werden nie vom Client gewählt:
//  - Admin = Eintrag /admins/{uid} === true (nur in der Firebase-Konsole setzbar)
//  - Host  = /rooms/{code}/meta/hostUid (nur ein Admin kann einen Raum anlegen)
//  - Spieler = /rooms/{code}/players/{uid} (Beitritt nur in der Lobby bzw. bei erlaubtem Spätbeitritt)
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const target = resolve(dirname(fileURLToPath(import.meta.url)), '../../database.rules.json');
const and = (...parts) => parts.map(part => `(${part})`).join(' && ');
const or = (...parts) => parts.map(part => `(${part})`).join(' || ');

const room = "root.child('rooms').child($code)";
const pub = path => `${room}.child('public/${path}')`;
const signedIn = 'auth != null';
const isAdmin = "root.child('admins').child(auth.uid).val() === true";
const validCode = '$code.matches(/^[A-HJ-NP-Z2-9]{6}$/)';
/** Host laut bestehendem Raum (für Lesen und Einzel-Schreibvorgänge). */
const isHost = and(signedIn, `${room}.child('meta/hostUid').val() === auth.uid`);
/** Host laut künftigem Zustand (Raumanlage und Multi-Path-Updates, Meta-Regel verhindert Übernahme). */
const isHostAfter = levels => and(signedIn, isAdmin, `newData${'.parent()'.repeat(levels)}.child('meta/hostUid').val() === auth.uid`);
const player = uid => `${room}.child('players').child(${uid})`;
const activePlayer = and(signedIn, `${player('auth.uid')}.child('teamId').exists()`, `!${player('auth.uid')}.child('kicked').exists()`);
const playerTeam = `${player('auth.uid')}.child('teamId').val()`;
const playerName = `${player('auth.uid')}.child('name').val()`;
const notPaused = `${pub('paused')}.val() !== true`;
const revStep = node => or(
  `!${node}.exists() && newData.child('rev').val() === 1`,
  `${node}.exists() && newData.child('rev').val() === ${node}.child('rev').val() + 1`,
);
const only = fields => ({ $other: { '.validate': false }, ...Object.fromEntries(fields.map(([name, rule]) => [name, { '.validate': rule }])) });

const rules = {
  rules: {
    '.read': false,
    '.write': false,
    // Leerer, öffentlich lesbarer Knoten für die Startprüfung der Apps: 200 = Regeln veröffentlicht, 401 = Standardregeln.
    ping: { '.read': true },
    admins: {
      $uid: { '.read': and(signedIn, 'auth.uid === $uid') },
    },
    hosts: {
      $uid: {
        '.read': and(signedIn, 'auth.uid === $uid', isAdmin),
        '.write': and(signedIn, 'auth.uid === $uid', isAdmin),
        projects: {
          $pid: {
            '.validate': and("$pid.matches(/^[a-z0-9][a-z0-9-]{0,47}$/)", "newData.hasChildren(['json', 'updatedAt'])",
              "newData.child('json').isString()", "newData.child('json').val().length < 400000", "newData.child('updatedAt').val() === now"),
          },
        },
        rooms: { $code: { '.validate': and(validCode, 'newData.isNumber()') } },
        // Eigene Fragen der Spielleitung (Fragenmanager): JSON je Frage, Inhalt wird clientseitig per Schema geprüft.
        questions: {
          $qid: {
            '.validate': and("$qid.matches(/^[a-z0-9][a-z0-9-]{2,63}$/)", "newData.hasChildren(['json', 'updatedAt'])",
              "newData.child('json').isString()", "newData.child('json').val().length < 8000", "newData.child('updatedAt').val() === now"),
          },
        },
        // Spielebibliothek „Eigenes Spiel“: JSON je Spieldefinition (clientseitig per Schema v1 geprüft).
        games: {
          $gid: {
            '.validate': and("$gid.matches(/^[a-z0-9][a-z0-9-]{2,47}$/)", "newData.hasChildren(['json', 'updatedAt'])",
              "newData.child('json').isString()", "newData.child('json').val().length < 20000", "newData.child('updatedAt').val() === now"),
          },
        },
        $other: { '.validate': false },
      },
    },
    rooms: {
      $code: {
        // Nur der Host darf seinen Raum vollständig löschen.
        '.write': and(signedIn, "data.child('meta/hostUid').val() === auth.uid", '!newData.exists()'),
        meta: {
          '.read': signedIn,
          '.write': and(signedIn, isAdmin, validCode, or('!data.exists()', "data.child('hostUid').val() === auth.uid")),
          '.validate': and("newData.hasChildren(['hostUid', 'createdAt', 'schemaVersion', 'title'])", "newData.child('hostUid').val() === auth.uid",
            "newData.child('schemaVersion').val() === 2", "newData.child('createdAt').isNumber()", "newData.child('title').isString()",
            "newData.child('title').val().length <= 48"),
        },
        public: {
          '.read': signedIn,
          '.write': isHostAfter(1),
          '.validate': and("newData.hasChildren(['rev', 'phase', 'schemaVersion', 'teams'])", "newData.child('rev').isNumber()", revStep('data')),
        },
        host: {
          '.read': isHost,
          '.write': isHostAfter(1),
          project: { '.validate': "newData.hasChildren(['schemaVersion', 'id', 'name', 'teams', 'islands'])" },
          state: {
            '.validate': and("newData.hasChildren(['rev', 'phase'])", revStep('data'),
              "newData.child('rev').val() === newData.parent().parent().child('public/rev').val()"),
          },
          history: { $rev: { '.validate': "$rev.matches(/^[0-9]{1,9}$/)" } },
          $other: { '.validate': false },
        },
        log: {
          '.read': isHost,
          $cmd: {
            '.write': and(isHostAfter(2), '!data.exists()'),
            '.validate': and('$cmd.matches(/^[0-9a-f-]{36}$/)', "newData.hasChildren(['rev', 'type', 'actor', 'summary', 'at'])",
              "newData.child('at').val() === now", "newData.child('summary').isString()", "newData.child('summary').val().length <= 160",
              "newData.child('rev').val() === newData.parent().parent().child('public/rev').val()"),
          },
        },
        live: {
          '.read': signedIn,
          '.write': isHost,
          answered: { $qkey: { '.validate': and('newData.isNumber()', 'newData.val() >= 0', 'newData.val() <= 1000') } },
          $other: { '.validate': false },
        },
        // Team-Icons (Fotos als Data-URL, ≤ 150 KB Ziel, harte Grenze 210.000 Zeichen): Host immer,
        // Teammitglieder nur für das eigene Team und nur gemäß Richtlinie (Standard: nur in der Lobby).
        teamIcons: {
          '.read': signedIn,
          $team: {
            '.write': and(signedIn, `${room}.child('meta').exists()`, '$team.matches(/^[a-d]$/)', `${room}.child('public/teams').child($team).exists()`, or(
              isHost,
              and(activePlayer, `${playerTeam} === $team`, or(
                `${room}.child('settings/iconPolicy').val() === 'members'`,
                and(or(`!${room}.child('settings/iconPolicy').exists()`, `${room}.child('settings/iconPolicy').val() === 'lobby'`), `${pub('phase')}.val() === 'LOBBY'`),
              )),
            )),
            '.validate': "newData.hasChildren(['data', 'by', 'at', 'v'])",
            ...only([
              ['data', and('newData.isString()', 'newData.val().length >= 100', 'newData.val().length <= 210000',
                or("newData.val().beginsWith('data:image/webp;base64,')", "newData.val().beginsWith('data:image/jpeg;base64,')"))],
              ['by', 'newData.val() === auth.uid'],
              ['at', 'newData.val() === now'],
              ['v', and('newData.isNumber()', 'newData.val() >= 1', 'newData.val() <= 1000000')],
            ]),
          },
        },
        settings: {
          '.read': signedIn,
          '.write': isHost,
          iconPolicy: { '.validate': and('newData.isString()', "newData.val().matches(/^(members|lobby|host)$/)") },
          $other: { '.validate': false },
        },
        players: {
          '.read': signedIn,
          $uid: {
            '.write': and(signedIn, `${room}.child('meta').exists()`, or(
              isHost,
              and('auth.uid === $uid', "!data.child('kicked').exists()", or(
                'data.exists()',
                and(or(`${pub('phase')}.val() === 'LOBBY'`, `${pub('lateJoin')}.val() === true`), `${pub('lobbyLocked')}.val() !== true`),
              )),
            )),
            '.validate': "newData.hasChildren(['name', 'teamId', 'ready', 'joinedAt'])",
            ...only([
              ['name', and('newData.isString()', 'newData.val().length >= 1', 'newData.val().length <= 24',
                or('!data.exists()', 'data.val() === newData.val()', `${pub('phase')}.val() === 'LOBBY'`, isHost))],
              ['teamId', and('newData.isString()', `${room}.child('public/teams').child(newData.val()).exists()`,
                or('!data.exists()', 'data.val() === newData.val()', `${pub('phase')}.val() === 'LOBBY'`, isHost))],
              ['ready', 'newData.isBoolean()'],
              ['joinedAt', and('newData.isNumber()', or(and('data.exists()', 'newData.val() === data.val()'), and('!data.exists()', 'newData.val() === now')))],
              ['kicked', and(isHost, 'newData.isBoolean()')],
            ]),
          },
        },
        presence: {
          '.read': signedIn,
          $uid: {
            '.write': and(signedIn, 'auth.uid === $uid', `${room}.child('meta').exists()`),
            '.validate': and("newData.hasChildren(['online', 'role', 'lastSeen'])",
              or("newData.child('role').val() !== 'host'", `${room}.child('meta/hostUid').val() === auth.uid`)),
            ...only([
              ['online', 'newData.isBoolean()'],
              ['role', "newData.isString() && newData.val().matches(/^(tv|player|host)$/)"],
              ['lastSeen', 'newData.val() === now'],
            ]),
          },
        },
        answers: {
          $qkey: {
            '.read': isHost,
            $uid: {
              '.read': and(signedIn, 'auth.uid === $uid'),
              '.write': and('auth.uid === $uid', '!data.exists()', activePlayer,
                `${pub('challenge/qkey')}.val() === $qkey`, `${pub('challenge/open')}.val() === true`, notPaused,
                `now >= ${pub('challenge/startsAt')}.val() - 500`, `now <= ${pub('timer/endsAt')}.val() + 1500`),
              '.validate': "newData.hasChildren(['v', 't', 'at'])",
              ...only([
                ['v', and('newData.isNumber()', 'newData.val() >= -1000000000000', 'newData.val() <= 1000000000000')],
                ['t', `newData.val() === ${playerTeam}`],
                ['at', 'newData.val() === now'],
              ]),
            },
          },
        },
        buzz: {
          '.read': signedIn,
          $bkey: {
            // Host darf eine Buzzer-Runde leeren (z. B. nach „Rückgängig“).
            '.write': and(isHost, '!newData.exists()'),
            winner: {
              '.write': and('!data.exists()', activePlayer,
                `${pub('challenge/bkey')}.val() === $bkey`, `${pub('challenge/open')}.val() === true`, notPaused,
                `now >= ${pub('challenge/startsAt')}.val() - 250`, `now <= ${pub('timer/endsAt')}.val() + 500`,
                `${room}.child('public/challenge/locked').child(${playerTeam}).val() !== true`),
              '.validate': "newData.hasChildren(['uid', 'teamId', 'name', 'at'])",
              ...only([
                ['uid', 'newData.val() === auth.uid'],
                ['teamId', `newData.val() === ${playerTeam}`],
                ['name', `newData.val() === ${playerName}`],
                ['at', 'newData.val() === now'],
              ]),
            },
            attempts: {
              $uid: {
                '.write': and('auth.uid === $uid', '!data.exists()', activePlayer, `${pub('challenge/bkey')}.val() === $bkey`),
                '.validate': 'newData.val() === now',
              },
            },
            $other: { '.validate': false },
          },
        },
        jokerRequests: {
          '.read': signedIn,
          $req: {
            '.write': or(
              and('!data.exists()', activePlayer, notPaused,
                `${room}.child('public/teams').child(${playerTeam}).child('jokers').child(newData.child('jokerId').val()).child('open').val() === true`),
              and(isHost, '!newData.exists()'),
            ),
            '.validate': and('$req.matches(/^[A-Za-z0-9_-]{6,40}$/)', "newData.hasChildren(['uid', 'teamId', 'jokerId', 'name', 'at'])"),
            ...only([
              ['uid', 'newData.val() === auth.uid'],
              ['teamId', `newData.val() === ${playerTeam}`],
              ['jokerId', 'newData.isString() && newData.val().matches(/^(time|oracle|second|double)$/)'],
              ['name', `newData.val() === ${playerName}`],
              ['at', 'newData.val() === now'],
            ]),
          },
        },
        $other: { '.validate': false },
      },
    },
  },
};

const json = JSON.stringify(rules, null, 2) + '\n';
if (process.argv.includes('--check')) {
  const current = readFileSync(target, 'utf8');
  if (current !== json) { console.error('database.rules.json ist veraltet: node tools/rules/build-rules.mjs ausführen.'); process.exit(1); }
  console.log('database.rules.json ist aktuell.');
} else {
  writeFileSync(target, json);
  console.log('database.rules.json geschrieben.');
}
