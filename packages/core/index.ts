import type { Action, Project, Session, TeamId } from '../contracts/index.js';

export function createSession(id: string, project: Project): Session {
  return {
    id, project, phase: 'lobby', paused: false, active: 0, trials: [],
    captures: {}, winner: null, ready: {}, revision: 0,
  };
}

export function score(session: Session) {
  const scores = { a: 0, b: 0 };
  for (const island of session.project.islands) {
    const owner = session.captures[island.id];
    if (owner === 'a' || owner === 'b') scores[owner] += island.points;
  }
  return scores;
}

export function trialLimit(session: Session) {
  return session.active === session.project.islands.length - 1 ? 5 : 3;
}

export function transition(session: Session, action: Action): Session {
  const next = structuredClone(session);
  if (action.type === 'pause' && !['lobby', 'end'].includes(next.phase)) {
    next.paused = !next.paused;
    return next;
  }
  if (next.paused) throw new Error('Die Show ist pausiert.');
  if (action.type === 'advance') {
    switch (next.phase) {
      case 'lobby': next.phase = 'intro'; return next;
      case 'intro': next.phase = 'map'; return next;
      case 'map': next.phase = 'trial'; return next;
      case 'capture': {
        if (next.active < next.project.islands.length - 1) {
          next.active++;
          next.trials = [];
          next.phase = 'map';
          return next;
        }
        const { a, b } = score(next);
        next.winner = a === b ? null : a > b ? 'a' : 'b';
        next.phase = a === b && next.project.rules.overallTie === 'decider' ? 'decider' : 'ceremony';
        return next;
      }
      case 'ceremony': next.phase = 'end'; return next;
    }
  }
  if (action.type === 'repeat' && ['trial', 'decider'].includes(next.phase)) return next;
  if (action.type === 'result' && next.phase === 'decider') {
    next.winner = action.team;
    next.phase = 'ceremony';
    return next;
  }
  if (action.type === 'result' && next.phase === 'trial') {
    next.trials.push(action.team);
    const limit = trialLimit(next);
    const majority = Math.ceil(limit / 2);
    const winner = (['a', 'b'] as const).find(team => wins(next, team) >= majority);
    if (winner && (next.project.rules.earlyCapture || next.trials.length === limit)) {
      next.captures[next.project.islands[next.active].id] = winner;
      next.phase = 'capture';
    }
    return next;
  }
  throw new Error('Dieser Befehl ist in der aktuellen Phase gesperrt.');
}

function wins(session: Session, team: TeamId) {
  return session.trials.filter(result => result === team).length;
}
