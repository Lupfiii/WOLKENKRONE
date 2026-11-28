// Befüllt die Quiz-, Schätz- und Buzzer-Prüfungen einer Show aus der Fragendatenbank:
// Schwierigkeitskurve über die Reise, keine Wiederholungen (auch nicht über frühere Abende), Themenfilter, Seed.
import type { Project, Trial } from '../../contracts/index.js';
import { toBuzzer, toEstimate, toQuiz, typesFor } from './convert.js';
import type { BankQuestion, CategoryId, Verification } from './schema.js';
import { selectQuestions } from './select.js';

export interface FillOptions {
  categories?: CategoryId[];
  /** Bereits gespielte Fragen-IDs (Wiederholungsschutz). */
  usedIds?: Iterable<string>;
  /** Auch nicht automatisch geprüfte (eigene) Fragen verwenden. */
  includeUnverified?: boolean;
  seed?: number;
}
export interface FillResult { project: Project; used: string[]; filled: number; shortages: string[] }

/** Schwierigkeitsbereich je Insel: Einstieg leicht, Mitte mittel, Finale anspruchsvoll. */
export function difficultyFor(index: number, total: number): [number, number] {
  if (index >= total - 1) return [3, 5];
  const position = total <= 2 ? 0 : index / (total - 2);
  return position < 0.34 ? [1, 2] : position < 0.67 ? [2, 3] : [2, 4];
}

export function fillProject(project: Project, pool: BankQuestion[], verification: Record<string, Verification>, options: FillOptions = {}): FillResult {
  const used = new Set(options.usedIds ?? []);
  const picked: string[] = [];
  const shortages: string[] = [];
  let filled = 0, seed = options.seed ?? Date.now();
  const islands = project.islands.map((island, index) => ({
    ...island,
    trials: island.trials.map((trial): Trial => {
      if (trial.kind !== 'quiz' && trial.kind !== 'estimate' && trial.kind !== 'buzzer') return trial;
      const count = trial.questions.length;
      const pick = (difficulty: [number, number]) => selectQuestions(pool, verification, {
        count, types: [...typesFor[trial.kind]], categories: options.categories, difficulty, usedIds: [...used, ...picked],
        verifiedOnly: !options.includeUnverified, seed: seed++,
      }).questions;
      let questions = pick(difficultyFor(index, project.islands.length));
      if (questions.length < count) questions = [...questions, ...pick([1, 5]).filter(question => !questions.some(other => other.id === question.id))].slice(0, count);
      if (questions.length < count) shortages.push(`${island.name} · ${trial.title}: ${questions.length}/${count} passende Fragen (Rest unverändert)`);
      if (!questions.length) return trial;
      picked.push(...questions.map(question => question.id));
      filled += questions.length;
      switch (trial.kind) {
        case 'quiz': {
          const next = questions.map(question => toQuiz(question as Extract<BankQuestion, { type: 'choice' | 'truefalse' }>, seed));
          return { ...trial, questions: [...next, ...trial.questions.slice(next.length)] };
        }
        case 'estimate': {
          const next = questions.map(question => toEstimate(question as Extract<BankQuestion, { type: 'estimate' }>));
          return { ...trial, questions: [...next, ...trial.questions.slice(next.length)] };
        }
        case 'buzzer': {
          const next = questions.map(toBuzzer);
          return { ...trial, questions: [...next, ...trial.questions.slice(next.length)] };
        }
      }
    }),
  }));
  return { project: { ...project, islands }, used: picked, filled, shortages };
}
