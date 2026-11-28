// Intelligente Fragenauswahl: keine Wiederholungen, keine inhaltlichen Dubletten, Kategorien-Mix, Schwierigkeitskurve,
// reproduzierbar per Seed, kontrolliertes Verhalten bei erschöpftem Pool (nie Endlosschleife).
import type { BankQuestion, BankQuestionType, CategoryId, Verification } from './schema.js';

export interface SelectOptions {
  count: number;
  types?: BankQuestionType[];
  categories?: CategoryId[];
  excludeCategories?: CategoryId[];
  /** Erlaubter Schwierigkeitsbereich (inklusive). */
  difficulty?: [number, number];
  /** Bereits gestellte Fragen (diese Show und frühere). */
  usedIds?: Iterable<string>;
  /** Nur automatisch quellgeprüfte Fragen (Standard: true). */
  verifiedOnly?: boolean;
  seed?: number;
}
export interface SelectResult { questions: BankQuestion[]; exhausted: boolean; available: number }

/** Deterministischer Zufall (Mulberry32). */
export function random(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const STOP = new Set(['der', 'die', 'das', 'ein', 'eine', 'einer', 'eines', 'welche', 'welcher', 'welches', 'wie', 'was', 'wer', 'wo', 'wann', 'ist', 'sind', 'hat', 'heißt', 'von', 'im', 'in', 'auf', 'des', 'den', 'dem', 'und', 'oder', 'mit', 'zu', 'für', 'als', 'man',
  'welchem', 'welchen', 'land', 'stammt', 'aus', 'jahr', 'wurde', 'wird', 'heißt', 'name', 'viele', 'gibt', 'nach', 'diese', 'dieser', 'wahr', 'falsch', 'oder']);
export const tokens = (text: string) => new Set(text.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').split(/[^a-z0-9ß]+/).filter(word => word.length > 2 && !STOP.has(word)));

/** Inhaltliche Ähnlichkeit (Jaccard über Inhaltswörter von Frage + Lösung). */
export function similarity(a: BankQuestion, b: BankQuestion) {
  const ta = tokens(`${a.prompt} ${solutionText(a)}`), tb = tokens(`${b.prompt} ${solutionText(b)}`);
  let common = 0;
  for (const word of ta) if (tb.has(word)) common++;
  return common / Math.max(1, ta.size + tb.size - common);
}
export const NEAR_DUPLICATE = 0.6;

export function solutionText(question: BankQuestion): string {
  switch (question.type) {
    case 'choice': return question.options[0];
    case 'truefalse': return question.answer ? 'wahr' : 'falsch';
    case 'estimate': return `${question.answer}${question.unit ? ' ' + question.unit : ''}`;
    case 'open': return question.answer;
  }
}

/** Paare mit hoher Ähnlichkeit (für Fragenmanager und Qualitätsprüfung). */
export function nearDuplicates(questions: BankQuestion[], threshold = NEAR_DUPLICATE) {
  const pairs: [BankQuestion, BankQuestion, number][] = [];
  for (let i = 0; i < questions.length; i++) for (let j = i + 1; j < questions.length; j++) {
    const score = similarity(questions[i], questions[j]);
    if (score >= threshold) pairs.push([questions[i], questions[j], score]);
  }
  return pairs;
}

export function selectQuestions(bank: BankQuestion[], verification: Record<string, Verification>, options: SelectOptions): SelectResult {
  const used = new Set(options.usedIds ?? []);
  const [low, high] = options.difficulty ?? [1, 5];
  const pool = bank.filter(question => question.status === 'active' && !used.has(question.id)
    && (!options.types || options.types.includes(question.type))
    && (!options.categories?.length || options.categories.includes(question.category))
    && !options.excludeCategories?.includes(question.category)
    && question.difficulty >= low && question.difficulty <= high
    && (options.verifiedOnly === false || verification[question.id]?.ok === true));
  const next = random(options.seed ?? Date.now());
  // Je Kategorie mischen, dann reihum ziehen → ausgewogene Themenmischung.
  const byCategory = new Map<string, BankQuestion[]>();
  for (const question of pool) byCategory.set(question.category, [...(byCategory.get(question.category) ?? []), question]);
  const queues = [...byCategory.values()].map(list => list.map(item => [next(), item] as const).sort((a, b) => a[0] - b[0]).map(([, item]) => item));
  const order = queues.map((queue, index) => [next(), index] as const).sort((a, b) => a[0] - b[0]).map(([, index]) => queues[index]);
  const picked: BankQuestion[] = [];
  // Endliche Schleife: jede Runde entnimmt mindestens ein Element oder bricht ab.
  while (picked.length < options.count && order.some(queue => queue.length)) {
    for (const queue of order) {
      if (picked.length >= options.count) break;
      while (queue.length) {
        const candidate = queue.shift()!;
        if (picked.every(other => similarity(candidate, other) < NEAR_DUPLICATE)) { picked.push(candidate); break; }
      }
    }
  }
  // Leichtere Fragen zuerst (Dramaturgie innerhalb einer Prüfung).
  picked.sort((a, b) => a.difficulty - b.difficulty);
  return { questions: picked, exhausted: picked.length < options.count, available: pool.length };
}
