// Host-Runtime: läuft im Browser der Spielleitung und ist die einzige Instanz, die Spielzustand schreibt.
// Jeder Befehl → Engine → EIN atomarer Multi-Path-Write (Zustand, öffentliche Projektion, Protokoll, Undo-Historie).
// Die Security Rules erzwingen: nur der Host, Revision exakt +1, Befehls-ID nur einmal.
import {
  get, onChildAdded, onValue, ref, remove, serverTimestamp, set, update, type Unsubscribe,
} from 'firebase/database';
import {
  buzzClaimSchema, gameStateSchema, jokerRequestSchema, playerSchema, presenceSchema, projectSchema,
  type AnswerInput, type Command, type GameState, type Player, type Presence, type Project, type TeamId,
} from '../contracts/index.js';
import { EngineError, apply, createGame, currentIsland, currentTrial, toPublic } from '../core/index.js';
import { serverNow, startClock } from './clock.js';
import { explainError, firebase } from './firebase.js';
import { newId, newRoomCode, paths } from './paths.js';
import type { Backup } from './restore.js';
import { planRestore } from './restore.js';

export interface DispatchResult { ok: boolean; error?: string; code?: string }
export const HISTORY_DEPTH = 40;

const clean = <T>(value: T): T => JSON.parse(JSON.stringify(value));
const stored = (state: GameState) => { const { project: _project, ...rest } = state; return clean(rest); };

export class HostRuntime {
  state?: GameState;
  project?: Project;
  players: Record<string, Player> = {};
  presence: Record<string, Presence> = {};
  private chain: Promise<unknown> = Promise.resolve();
  private subscriptions: Unsubscribe[] = [];
  private watchers = new Map<string, { key: string; stop: Unsubscribe }>();
  private closeTimer?: ReturnType<typeof setTimeout>;
  private countTimer?: ReturnType<typeof setTimeout>;
  private stateListeners = new Set<(state: GameState) => void>();
  private noticeListeners = new Set<(message: string) => void>();

  constructor(readonly code: string, readonly uid: string) {}

  /** Legt einen neuen Raum mit eindeutigem Code an (Kollision → neuer Versuch). */
  static async createRoom(project: Project, uid: string): Promise<string> {
    startClock();
    const { db } = firebase();
    const parsed = projectSchema.parse(project);
    for (let attempt = 0; attempt < 6; attempt++) {
      const code = newRoomCode();
      const state = createGame(parsed, code, serverNow());
      state.rev = 1; state.epoch = 1;
      const id = newId();
      try {
        await update(ref(db), {
          [paths.meta(code)]: { hostUid: uid, createdAt: serverTimestamp(), schemaVersion: 2, title: parsed.name },
          [paths.public(code)]: clean(toPublic(state)),
          [paths.hostState(code)]: stored(state),
          [paths.hostProject(code)]: clean(parsed),
          [`${paths.log(code)}/${id}`]: { rev: 1, type: 'create', actor: 'host', summary: `Raum ${code} angelegt · ${parsed.name}`, at: serverTimestamp() },
          [`${paths.hostRooms(uid)}/${code}`]: serverTimestamp(),
        });
        return code;
      } catch (error) {
        if (attempt === 5) throw new Error(explainError(error), { cause: error });
      }
    }
    throw new Error('Kein freier Raumcode gefunden.');
  }

  async start() {
    startClock();
    const { db } = firebase();
    const projectSnap = await get(ref(db, paths.hostProject(this.code)));
    if (!projectSnap.exists()) throw new Error('Raum nicht gefunden oder keine Berechtigung.');
    this.project = projectSchema.parse(projectSnap.val());
    this.subscriptions.push(onValue(ref(db, paths.hostProject(this.code)), snapshot => {
      if (snapshot.exists()) this.project = projectSchema.parse(snapshot.val());
    }));
    this.subscriptions.push(onValue(ref(db, paths.hostState(this.code)), snapshot => {
      if (!snapshot.exists() || !this.project) return;
      const parsed = gameStateSchema.safeParse({ ...snapshot.val(), project: this.project });
      if (!parsed.success) { this.notice('Gespeicherter Zustand ist ungültig: ' + parsed.error.issues[0]?.message); return; }
      this.state = parsed.data;
      this.sync(parsed.data);
      for (const listener of this.stateListeners) listener(parsed.data);
    }));
    this.subscriptions.push(onValue(ref(db, paths.players(this.code)), snapshot => {
      const players: Record<string, Player> = {};
      snapshot.forEach(child => { const parsed = playerSchema.safeParse(child.val()); if (parsed.success && child.key) players[child.key] = parsed.data; });
      this.players = players;
    }));
    this.subscriptions.push(onValue(ref(db, paths.presence(this.code)), snapshot => {
      const presence: Record<string, Presence> = {};
      snapshot.forEach(child => { const parsed = presenceSchema.safeParse(child.val()); if (parsed.success && child.key) presence[child.key] = parsed.data; });
      this.presence = presence;
    }));
    // Joker-Anfragen der Spieler: in Engine-Befehle übersetzen und den Slot anschließend leeren.
    this.subscriptions.push(onChildAdded(ref(db, paths.jokerRequests(this.code)), snapshot => {
      const raw = snapshot.val() as Record<string, unknown> | null;
      const parsed = jokerRequestSchema.safeParse({ ...raw, id: snapshot.key });
      void (async () => {
        if (parsed.success) {
          const result = await this.dispatch({ type: 'joker.request', request: parsed.data }, 'system');
          // Doppelte Anfragen (mehrfach getippt) still verwerfen – die erste ist bereits vorgemerkt.
          if (!result.ok && result.code !== 'DUPLICATE') this.notice(`Joker-Anfrage von ${parsed.data.name} abgelehnt: ${result.error}`);
        }
        await remove(snapshot.ref).catch(() => undefined);
      })();
    }));
  }

  stop() {
    for (const stop of this.subscriptions) stop();
    for (const watcher of this.watchers.values()) watcher.stop();
    this.subscriptions = []; this.watchers.clear();
    clearTimeout(this.closeTimer); clearTimeout(this.countTimer);
  }

  onState(listener: (state: GameState) => void) { this.stateListeners.add(listener); if (this.state) listener(this.state); return () => { this.stateListeners.delete(listener); }; }
  onNotice(listener: (message: string) => void) { this.noticeListeners.add(listener); return () => { this.noticeListeners.delete(listener); }; }
  private notice(message: string) { for (const listener of this.noticeListeners) listener(message); }

  private enqueue<T>(task: () => Promise<T>): Promise<T> {
    const run = this.chain.then(task, task);
    this.chain = run.catch(() => undefined);
    return run;
  }

  /** Führt einen Engine-Befehl aus. Serialisiert: Befehle werden nacheinander auf dem jeweils neuesten Stand angewendet. */
  dispatch(command: Command, actor: 'host' | 'system' = 'host'): Promise<DispatchResult> {
    return this.enqueue(async () => {
      const base = this.state;
      if (!base) return { ok: false, error: 'Spielstand wird noch geladen.' };
      const id = newId();
      let next: GameState;
      try {
        next = apply(base, command, { now: serverNow(), id, actor });
      } catch (error) {
        if (error instanceof EngineError) return { ok: false, error: error.message, code: error.code };
        throw error;
      }
      delete next.restoredFrom;
      return this.commit(base, next, id, command.type, summarize(base, next, command), actor);
    });
  }

  /** Bequeme Ausführung der „Weiter“-Aktion aus nextAction(); Auflösungen sammeln Antworten automatisch ein. */
  async run(type: Command['type']): Promise<DispatchResult> {
    if (type === 'question.reveal') return this.reveal();
    if (['advance', 'pause', 'resume', 'question.open', 'question.close', 'question.next', 'trial.finish', 'trial.replay', 'timer.toggle', 'show.finish'].includes(type)) {
      return this.dispatch({ type } as Command);
    }
    return { ok: false, error: 'Dieser Schritt braucht eine Auswahl in der Regie.' };
  }

  /** Liest alle Antworten der aktuellen Frage (nur Host darf sie lesen) und wertet sie über die Engine aus. */
  async reveal(): Promise<DispatchResult> {
    const state = this.state;
    const qkey = state?.challenge?.questionKey;
    let answers: AnswerInput[] = [];
    if (state && qkey) {
      const snapshot = await get(ref(firebase().db, paths.answers(this.code, qkey)));
      snapshot.forEach(child => {
        const value = child.val() as { v?: unknown; t?: unknown; at?: unknown };
        if (child.key && typeof value?.v === 'number' && typeof value.t === 'string' && typeof value.at === 'number' && ['a', 'b', 'c', 'd'].includes(value.t)) {
          answers.push({ uid: child.key, teamId: value.t as TeamId, value: value.v, at: value.at });
        }
      });
      answers = answers.filter(answer => !this.players[answer.uid]?.kicked).slice(0, 400);
    }
    return this.dispatch({ type: 'question.reveal', answers, teamSizes: this.teamSizes(answers) });
  }

  /** Aktive Teamgröße: nicht entfernte Spieler, die online sind oder geantwortet haben. */
  teamSizes(answers: AnswerInput[] = []): Partial<Record<TeamId, number>> {
    const sizes: Partial<Record<TeamId, number>> = {};
    const answered = new Set(answers.map(answer => answer.uid));
    for (const [uid, player] of Object.entries(this.players)) {
      if (player.kicked) continue;
      if (!this.presence[uid]?.online && !answered.has(uid)) continue;
      sizes[player.teamId] = (sizes[player.teamId] ?? 0) + 1;
    }
    return sizes;
  }

  /** Stellt den vorherigen Stand wieder her (mehrfach möglich, nie vor den Showbeginn). */
  undo(): Promise<DispatchResult> {
    return this.enqueue(async () => {
      const current = this.state;
      if (!current || !this.project) return { ok: false, error: 'Spielstand wird noch geladen.' };
      const target = (current.restoredFrom ?? current.rev) - 1;
      if (target < (current.epoch ?? 1)) return { ok: false, error: 'Nichts mehr rückgängig zu machen.' };
      const snapshot = await get(ref(firebase().db, paths.history(this.code, target)));
      if (!snapshot.exists()) return { ok: false, error: 'Dieser Stand ist nicht mehr gespeichert.' };
      const parsed = gameStateSchema.safeParse({ ...snapshot.val(), project: this.project });
      if (!parsed.success) return { ok: false, error: 'Gespeicherter Stand ist ungültig.' };
      const id = newId();
      const next: GameState = { ...parsed.data, restoredFrom: target, epoch: current.epoch, lastCommand: { id, type: 'undo', at: serverNow() } };
      const extra: Record<string, unknown> = {};
      // Ein wieder geöffneter Buzzer braucht einen leeren Slot.
      if (next.challenge?.stage === 'open' && next.challenge.buzzKey) extra[paths.buzz(this.code, next.challenge.buzzKey)] = null;
      return this.commit(current, next, id, 'undo', `Rückgängig: zurück auf Stand ${target}`, 'host', extra);
    });
  }

  /** Spielt eine JSON-Sicherung in diesen Raum ein (angehalten; Rückgängig geht nicht davor zurück). */
  restore(backup: Backup): Promise<DispatchResult> {
    return this.enqueue(async () => {
      const current = this.state;
      if (!current) return { ok: false, error: 'Spielstand wird noch geladen.' };
      const plan = planRestore(backup, this.code, current.rev, serverNow());
      const id = newId();
      const next: GameState = { ...plan.state, lastCommand: { id, type: 'state.restore', at: serverNow() } };
      const extra: Record<string, unknown> = { [paths.hostProject(this.code)]: clean(next.project), [`${paths.meta(this.code)}/title`]: next.project.name };
      if (next.challenge?.buzzKey) extra[paths.buzz(this.code, next.challenge.buzzKey)] = null;
      this.project = next.project;
      return this.commit(current, next, id, 'state.restore', `Spielstand wiederhergestellt · ${plan.summary}`, 'host', extra);
    });
  }

  /** Startet eine neue Show im selben Raum (Spieler bleiben verbunden, Bereitschaft wird zurückgesetzt). */
  newShow(project?: Project): Promise<DispatchResult> {
    return this.enqueue(async () => {
      const current = this.state;
      if (!current || !this.project) return { ok: false, error: 'Spielstand wird noch geladen.' };
      const parsed = projectSchema.parse(project ?? this.project);
      const id = newId();
      const next = createGame(parsed, this.code, serverNow());
      next.epoch = current.rev + 1;
      next.audio = current.audio;
      next.lastCommand = { id, type: 'show.new', at: serverNow() };
      const extra: Record<string, unknown> = { [paths.hostProject(this.code)]: clean(parsed), [`${paths.meta(this.code)}/title`]: parsed.name };
      for (const uid of Object.keys(this.players)) extra[`${paths.player(this.code, uid)}/ready`] = false;
      this.project = parsed;
      return this.commit(current, next, id, 'show.new', `Neue Show gestartet · ${parsed.name}`, 'host', extra);
    });
  }

  private async commit(base: GameState, next: GameState, id: string, type: string, summary: string, actor: 'host' | 'system', extra: Record<string, unknown> = {}): Promise<DispatchResult> {
    next.rev = base.rev + 1;
    const updates: Record<string, unknown> = {
      [paths.hostState(this.code)]: stored(next),
      [paths.public(this.code)]: clean(toPublic(next)),
      [`${paths.log(this.code)}/${id}`]: { rev: next.rev, type, actor, summary: summary.slice(0, 160), at: serverTimestamp() },
      [paths.history(this.code, base.rev)]: stored(base),
      ...extra,
    };
    if (base.rev - HISTORY_DEPTH >= 1) updates[paths.history(this.code, base.rev - HISTORY_DEPTH)] = null;
    try {
      await update(ref(firebase().db), updates);
      this.state = next;
      return { ok: true };
    } catch (error) {
      const message = explainError(error);
      return { ok: false, error: /abgelehnt/.test(message) ? 'Der Spielstand hat sich geändert (anderes Regiegerät?). Bitte erneut versuchen.' : message };
    }
  }

  // ── Spielerverwaltung (direkte, regelgeprüfte Schreibvorgänge des Hosts) ──
  async kick(uid: string) { await set(ref(firebase().db, `${paths.player(this.code, uid)}/kicked`), true); }
  async readmit(uid: string) { await remove(ref(firebase().db, `${paths.player(this.code, uid)}/kicked`)); }
  async movePlayer(uid: string, teamId: TeamId) { await set(ref(firebase().db, `${paths.player(this.code, uid)}/teamId`), teamId); }
  async closeRoom() {
    const { db } = firebase();
    await remove(ref(db, paths.room(this.code)));
    await remove(ref(db, `${paths.hostRooms(this.uid)}/${this.code}`)).catch(() => undefined);
  }

  // ── Automatik („Smart Director“): Buzzer übernehmen, Antworten zählen, Zeitablauf schließen ──
  private watch(name: string, key: string | undefined, start: (key: string) => Unsubscribe) {
    const existing = this.watchers.get(name);
    if (existing?.key === key) return;
    existing?.stop();
    this.watchers.delete(name);
    if (key) this.watchers.set(name, { key, stop: start(key) });
  }

  private sync(state: GameState) {
    const { db } = firebase();
    const challenge = state.phase === 'CHALLENGE_ACTIVE' ? state.challenge : undefined;
    this.watch('buzz', challenge?.stage === 'open' ? challenge.buzzKey : undefined, key =>
      onValue(ref(db, `${paths.buzz(this.code, key)}/winner`), snapshot => {
        const claim = buzzClaimSchema.safeParse(snapshot.val());
        const live = this.state?.challenge;
        if (claim.success && live?.buzzKey === key && live.stage === 'open') void this.dispatch({ type: 'buzzer.claim', claim: claim.data }, 'system');
      }));
    this.watch('answers', challenge?.questionKey, key =>
      onValue(ref(db, paths.answers(this.code, key)), snapshot => {
        clearTimeout(this.countTimer);
        const count = snapshot.size;
        this.countTimer = setTimeout(() => { void set(ref(db, `${paths.live(this.code)}/answered/${key}`), count).catch(() => undefined); }, 150);
      }));
    clearTimeout(this.closeTimer);
    const trial = challenge ? currentTrial(state) : undefined;
    // Eigenes Spiel: Zeitablauf beendet die Runde nur bei „automatisch beenden“ (Stoppuhr nie); Abstimmungen schließen immer.
    const customGame = trial?.kind === 'custom' ? trial.game : undefined;
    const autoClose = !customGame || challenge?.custom?.voting || (customGame.timer.autoEnd && customGame.timer.mode !== 'stopwatch');
    if (autoClose && challenge?.stage === 'open' && state.timer.status === 'running' && !state.paused && state.timer.endsAt) {
      const rev = state.rev;
      this.closeTimer = setTimeout(() => {
        if (this.state?.rev === rev) void this.dispatch({ type: 'question.close' }, 'system');
      }, Math.max(0, state.timer.endsAt - serverNow() + 700));
    }
  }
}

/** Protokolltext je Befehl (Deutsch, kurz, nachvollziehbar). */
function summarize(before: GameState, after: GameState, command: Command): string {
  const team = (id?: string | null) => after.project.teams.find(item => item.id === id)?.name ?? 'niemand';
  const joker = (id: string) => after.project.jokers.find(item => item.id === id)?.name ?? id;
  const phaseNames: Record<string, string> = {
    LOBBY: 'Lobby', INTRO: 'Intro', TEAM_INTRO: 'Teamvorstellung', WORLD_MAP: 'Weltkarte', ISLAND_INTRO: 'Inselintro',
    CHALLENGE_INTRO: 'Prüfungsvorstellung', CHALLENGE_ACTIVE: 'Prüfung läuft', CHALLENGE_RESULT: 'Prüfungsergebnis',
    TERRITORY_CAPTURE: 'Eroberung', REWARD: 'Belohnung', FINAL_UNLOCK: 'Finale freigeschaltet', TIEBREAK: 'Stechen',
    WINNER_REVEAL: 'Siegerehrung', GAME_OVER: 'Showende',
  };
  switch (command.type) {
    case 'advance': return `Weiter → ${phaseNames[after.phase]}${['ISLAND_INTRO', 'TERRITORY_CAPTURE', 'REWARD', 'FINAL_UNLOCK'].includes(after.phase) ? ' · ' + currentIsland(after).name : ''}${after.phase === 'CHALLENGE_INTRO' ? ' · ' + currentTrial(after).title : ''}`;
    case 'pause': return 'Show pausiert';
    case 'resume': return 'Show fortgesetzt';
    case 'question.open': case 'question.next': return `Frage ${(after.challenge?.qIndex ?? 0) + 1} gestartet`;
    case 'question.close': return 'Antworten geschlossen';
    case 'question.reveal': {
      const result = after.challenge?.questionResults.at(-1);
      return `Auflösung · ${command.answers.length} Antworten · Frage an ${team(result?.winner)}`;
    }
    case 'buzzer.claim': return `Buzzer: ${command.claim.name} (${team(command.claim.teamId)})`;
    case 'buzzer.judge': return `Bewertung: ${command.correct ? 'richtig' : 'falsch'} · ${team(before.challenge?.buzzWinner?.teamId)}`;
    case 'trial.finish': return `Prüfung beendet · Sieg: ${team(after.results[before.tiebreak ? '_tiebreak' : currentIsland(before).id]?.at(-1)?.winner)}`;
    case 'trial.decide': return `Prüfungssieg festgelegt: ${command.winner ? team(command.winner) : 'Unentschieden'}`;
    case 'trial.replay': return `Prüfung wird wiederholt (Versuch ${after.attempt})`;
    case 'island.decide': return `Inselsieger festgelegt: ${team(command.winner)}`;
    case 'timer.add': return `Timer ${command.seconds > 0 ? '+' : ''}${command.seconds} s`;
    case 'timer.toggle': return after.timer.status === 'paused' ? 'Timer angehalten' : 'Timer läuft weiter';
    case 'score.adjust': return `Punkte ${team(command.teamId)} ${command.delta > 0 ? '+' : ''}${command.delta} · ${command.reason}`;
    case 'joker.request': return `Joker-Anfrage: ${joker(command.request.jokerId)} · ${team(command.request.teamId)} (${command.request.name})`;
    case 'joker.approve': return `Joker bestätigt: ${joker(before.pendingJokers.find(item => item.id === command.requestId)?.jokerId ?? '')} · ${team(before.pendingJokers.find(item => item.id === command.requestId)?.teamId)}`;
    case 'joker.reject': return 'Joker-Anfrage abgelehnt';
    case 'joker.use': return `Joker eingesetzt: ${joker(command.jokerId)} · ${team(command.teamId)}`;
    case 'lobby.lock': return command.locked ? 'Lobby gesperrt' : 'Lobby geöffnet';
    case 'audio.set': return 'Audio angepasst';
    case 'fx.cue': return `Effekt: ${command.cue}`;
    case 'show.finish': return 'Show vorzeitig zur Siegerehrung';
    case 'cinema.control': return `Kinosequenz: ${({ skip: 'übersprungen', replay: 'wiederholt', hold: 'angehalten', play: 'fortgesetzt' })[command.action]}`;
    case 'custom.score': return `Spielstand ${team(command.teamId)} ${command.delta > 0 ? '+' : ''}${command.delta} (intern)`;
    case 'custom.set': return `Spielstand ${team(command.teamId)} = ${command.value} (intern)`;
    case 'custom.round': return `Runde ${(before.challenge?.custom?.round ?? 1)} gewertet · ${command.winner ? team(command.winner) : 'ohne Sieger'}`;
    case 'custom.view': return `TV-Ansicht: ${({ intro: 'Vorstellung', rules: 'Regeln', scoreboard: 'Punktetafel', ambient: 'Ambiente', external: 'Externer Bildschirm' })[command.view]}`;
    case 'custom.notify': return command.text ? `Hinweis an alle: ${command.text}` : 'Hinweis ausgeblendet';
    case 'custom.eliminate': return `${team(command.teamId)} scheidet aus`;
    case 'custom.joker': return `Manueller Joker ${command.done ? 'umgesetzt' : 'nicht umgesetzt (zurückerstattet)'}`;
    case 'custom.vote': return 'Abstimmung per Smartphone geöffnet';
    case 'scene.overlay': return command.overlay === 'none' ? 'Einblendung beendet' : `Einblendung: ${({ standings: 'Zwischenstand', map: 'Weltkarte', logo: 'Logo' })[command.overlay]}`;
  }
}
