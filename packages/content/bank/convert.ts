// Übersetzt Datenbankfragen in Prüfungsfragen der Engine (Quiz, Schätzen, Buzzer).
import type { Trial } from '../../contracts/index.js';
import { random } from './select.js';
import type { BankQuestion } from './schema.js';

type QuizQuestion = Extract<Trial, { kind: 'quiz' }>['questions'][number];
type EstimateQuestion = Extract<Trial, { kind: 'estimate' }>['questions'][number];
type BuzzerQuestion = Extract<Trial, { kind: 'buzzer' }>['questions'][number];

const hash = (text: string) => [...text].reduce((sum, char) => (Math.imul(sum, 31) + char.charCodeAt(0)) >>> 0, 2166136261);
const trialId = (id: string) => id.length <= 48 ? id : `${id.slice(0, 39)}-${hash(id).toString(36).slice(0, 8)}`;
const clip = (text: string, max: number) => text.length <= max ? text : `${text.slice(0, max - 1).trimEnd()}…`;

/** Auswahl/Wahr-Falsch → Quizfrage mit gemischter Reihenfolge (reproduzierbar je Frage und Seed). */
export function toQuiz(question: Extract<BankQuestion, { type: 'choice' | 'truefalse' }>, seed = 1): QuizQuestion {
  if (question.type === 'truefalse') {
    return { id: trialId(question.id), prompt: question.prompt, options: ['Wahr', 'Falsch'], correct: question.answer ? 0 : 1, explanation: clip(question.explanation, 240) };
  }
  const next = random(seed ^ hash(question.id));
  const order = question.options.map((option, index) => ({ option, index, key: next() })).sort((a, b) => a.key - b.key);
  return { id: trialId(question.id), prompt: question.prompt, options: order.map(item => item.option), correct: order.findIndex(item => item.index === 0), explanation: clip(question.explanation, 240) };
}

export function toEstimate(question: Extract<BankQuestion, { type: 'estimate' }>): EstimateQuestion {
  return { id: trialId(question.id), prompt: question.prompt, answer: question.answer, ...(question.unit ? { unit: question.unit } : {}), min: question.min, max: question.max };
}

export function toBuzzer(question: BankQuestion): BuzzerQuestion {
  const answer = question.type === 'open' ? question.answer : question.type === 'choice' ? question.options[0] : question.type === 'truefalse' ? (question.answer ? 'Wahr' : 'Falsch') : `${question.answer}${question.unit ? ' ' + question.unit : ''}`;
  return { id: trialId(question.id), prompt: question.prompt, answer: clip(answer, 160) };
}

/** Welche Datenbank-Fragetypen eine Prüfungsart verwenden kann. */
export const typesFor = { quiz: ['choice', 'truefalse'], estimate: ['estimate'], buzzer: ['open'] } as const;
