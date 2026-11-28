// Zuordnung von Show-Effekten zu Klängen (TV). Getrennt von der Engine, damit die Regie dieselbe Logik nutzt.
import type { Fx } from '../contracts/index.js';
import type { AudioEngine } from './engine.js';

export function playFx(engine: AudioEngine, fx: Fx, serverNow: number, countdownStartsAt?: number) {
  switch (fx.kind) {
    case 'intro': engine.synth('whoosh'); engine.synth('gong', 0.6); break;
    case 'teams': engine.play('wings'); engine.synth('fanfare-short', 0.5); break;
    case 'map': engine.play('compass'); break;
    case 'island': engine.play('compass'); engine.play('unroll', { at: 0.7 }); break;
    case 'challenge': engine.play('unroll'); engine.synth('heartbeat', 0.4); break;
    case 'countdown': {
      // Ticks synchron zur Serverzeit: 3 – 2 – 1 – los
      const startsIn = countdownStartsAt ? (countdownStartsAt - serverNow) / 1000 : 0;
      for (let i = Math.min(3, Math.floor(startsIn)); i >= 1; i--) engine.play('tick', { at: startsIn - i, gain: 1.2, reverb: 0.1 });
      engine.synth('go', Math.max(0, startsIn));
      break;
    }
    case 'buzz': engine.synth('buzz'); break;
    case 'correct': engine.play('ring', { gain: 1.1 }); engine.synth('sparkle', 0.1); break;
    case 'wrong': engine.play('deny', { gain: 1.1 }); break;
    case 'reveal': engine.synth('reveal'); break;
    case 'trial-won': engine.synth('fanfare-short'); break;
    case 'trial-tie': engine.synth('gong'); break;
    case 'capture': engine.synth('whoosh'); engine.synth('flag', 0.5); engine.synth('fanfare', 1.1); break;
    case 'reward': engine.play('coins', { at: 1.4, gain: 1.2 }); engine.synth('sparkle', 1.5); engine.play('coins', { at: 2.1, rate: 1.1 }); break;
    case 'final-unlock': engine.synth('gong'); engine.synth('crown', 1.2); break;
    case 'joker':
      // Eigener Klang je Joker; Aufladen → Einschlag (0,5 s) → Abschluss.
      engine.play('wings'); engine.synth('whoosh', 0.05);
      switch (fx.jokerId) {
        case 'time': [0.5, 0.75, 1.0, 1.25].forEach((at, i) => engine.play('tick', { at, rate: 1 + i * 0.12, gain: 1.1, reverb: 0.3 })); engine.synth('sparkle', 1.4); break;
        case 'oracle': engine.synth('reveal', 0.45); engine.synth('sparkle', 1.1); break;
        case 'second': engine.play('unroll', { at: 0.45, rate: 0.8 }); engine.synth('gong', 0.9); break;
        case 'double': engine.play('coins', { at: 0.6, gain: 1.2 }); engine.synth('fanfare-short', 0.7); engine.play('coins', { at: 1.2, rate: 1.15 }); break;
        default: engine.synth('sparkle', 0.3);
      }
      break;
    case 'tiebreak': engine.synth('drumroll'); engine.synth('gong', 2.6); break;
    case 'winner': engine.synth('drumroll'); engine.synth('fanfare', 2.7); engine.synth('applause', 3.4); engine.synth('crown', 3.0); break;
    case 'score': if ((fx.points ?? 0) > 0) engine.play('coins'); else engine.play('deny'); break;
    case 'cue':
      switch (fx.cue) {
        case 'fanfare': engine.synth('fanfare'); break;
        case 'drumroll': engine.synth('drumroll'); break;
        case 'applause': engine.synth('applause'); break;
        case 'gong': engine.synth('gong'); break;
        case 'whoosh': engine.synth('whoosh'); break;
        case 'sparkle': engine.synth('sparkle'); break;
      }
      break;
  }
}
