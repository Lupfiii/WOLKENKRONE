// Fragendatenbank: validierte Fragen aller Inhaltspakete, Prüfergebnisse, Statistik und Import-Validierung.
import { rawBank } from './packs.js';
import { BANK_VERSION, bankFileSchema, bankQuestionSchema, type BankQuestion } from './schema.js';
import { verification } from './verification.js';

export * from './schema.js';
export * from './select.js';
export * from './convert.js';
export * from './csv.js';
export * from './fill.js';
export { verification };

export interface BankIssue { id: string; message: string }

/** Validiert Rohfragen: Schema, eindeutige IDs. Ungültige Einträge werden mit Grund gemeldet und ausgelassen. */
export function validateQuestions(input: unknown[]): { questions: BankQuestion[]; issues: BankIssue[] } {
  const questions: BankQuestion[] = [];
  const issues: BankIssue[] = [];
  const seen = new Set<string>();
  input.forEach((raw, index) => {
    const parsed = bankQuestionSchema.safeParse(raw);
    const id = typeof raw === 'object' && raw && 'id' in raw ? String((raw as { id: unknown }).id) : `#${index + 1}`;
    if (!parsed.success) { issues.push({ id, message: parsed.error.issues.map(issue => `${issue.path.join('.') || 'Frage'}: ${issue.message}`).join('; ') }); return; }
    if (seen.has(parsed.data.id)) { issues.push({ id, message: 'ID doppelt vergeben.' }); return; }
    seen.add(parsed.data.id);
    questions.push(parsed.data);
  });
  return { questions, issues };
}

const validated = validateQuestions(rawBank);
/** Eingebaute Fragen (schreibgeschützt; Bearbeitung über Kopien im Fragenmanager). */
export const bank: BankQuestion[] = validated.questions;
export const bankIssues = validated.issues;

/** Importdatei (JSON) prüfen; akzeptiert das Exportformat oder ein reines Fragen-Array. */
export function parseImport(text: string): { questions: BankQuestion[]; issues: BankIssue[] } {
  let data: unknown;
  try { data = JSON.parse(text); } catch { return { questions: [], issues: [{ id: 'Datei', message: 'Kein gültiges JSON.' }] }; }
  if (Array.isArray(data)) return validateQuestions(data);
  const file = bankFileSchema.safeParse(data);
  if (!file.success) return { questions: [], issues: [{ id: 'Datei', message: `Unbekanntes Format – erwartet „wolkenkrone-questions“ Version ${BANK_VERSION}.` }] };
  return validateQuestions(file.data.questions);
}

export const exportFile = (questions: BankQuestion[]) => JSON.stringify({ format: 'wolkenkrone-questions', version: BANK_VERSION, exportedAt: new Date().toISOString(), questions }, null, 2);

export function bankStats(questions: BankQuestion[] = bank) {
  const count = <K extends string>(key: (question: BankQuestion) => K) => questions.reduce<Record<string, number>>((map, question) => ({ ...map, [key(question)]: (map[key(question)] ?? 0) + 1 }), {});
  return {
    total: questions.length,
    verified: questions.filter(question => verification[question.id]?.ok).length,
    byCategory: count(question => question.category), byType: count(question => question.type), byDifficulty: count(question => String(question.difficulty)),
  };
}
