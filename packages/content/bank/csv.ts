// CSV-Import/-Export für den Fragenmanager (Tabellenkalkulation). Trennzeichen „;“ (Excel DE), beim Import automatisch erkannt.
// Mehrfachwerte (Optionen, Varianten, Prüfbegriffe) werden mit „|“ getrennt; die erste Option ist die richtige.
import type { BankQuestion } from './schema.js';

export const CSV_COLUMNS = ['id', 'category', 'difficulty', 'type', 'prompt', 'options', 'answer', 'unit', 'min', 'max', 'accepted',
  'explanation', 'source_title', 'source_url', 'check', 'asOf', 'status'] as const;

const quote = (value: string) => /[;",\n\r]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;

export function toCsv(questions: BankQuestion[]): string {
  const rows = questions.map(question => {
    const answer = question.type === 'choice' ? '' : question.type === 'truefalse' ? (question.answer ? 'wahr' : 'falsch') : String(question.answer);
    const cells: Record<(typeof CSV_COLUMNS)[number], string> = {
      id: question.id, category: question.category, difficulty: String(question.difficulty), type: question.type, prompt: question.prompt,
      options: question.type === 'choice' ? question.options.join('|') : '', answer,
      unit: question.type === 'estimate' ? question.unit ?? '' : '', min: question.type === 'estimate' ? String(question.min) : '', max: question.type === 'estimate' ? String(question.max) : '',
      accepted: question.type === 'open' ? question.accepted.join('|') : '', explanation: question.explanation,
      source_title: question.sources[0].title, source_url: question.sources[0].url, check: question.check.join('|'), asOf: question.asOf ?? '', status: question.status,
    };
    return CSV_COLUMNS.map(column => quote(cells[column])).join(';');
  });
  return [CSV_COLUMNS.join(';'), ...rows].join('\n');
}

/** Zerlegt CSV (RFC 4180, Anführungszeichen, Zeilenumbrüche in Feldern). */
export function parseCsvRows(text: string): string[][] {
  const delimiter = (text.split('\n', 1)[0].match(/;/g)?.length ?? 0) >= (text.split('\n', 1)[0].match(/,/g)?.length ?? 0) ? ';' : ',';
  const rows: string[][] = [];
  let row: string[] = [], field = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') { field += '"'; i++; } else if (char === '"') quoted = false; else field += char;
    } else if (char === '"' && field === '') quoted = true;
    else if (char === delimiter) { row.push(field); field = ''; }
    else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[i + 1] === '\n') i++;
      row.push(field); field = '';
      if (row.some(cell => cell.trim() !== '')) rows.push(row);
      row = [];
    } else field += char;
  }
  row.push(field);
  if (row.some(cell => cell.trim() !== '')) rows.push(row);
  return rows;
}

/** CSV → Rohobjekte (Validierung anschließend mit validateQuestions). */
export function fromCsv(text: string): unknown[] {
  const [header, ...rows] = parseCsvRows(text.replace(/^\uFEFF/, ''));
  if (!header) return [];
  const index = Object.fromEntries(header.map((name, position) => [name.trim(), position]));
  const get = (row: string[], column: string) => (row[index[column]] ?? '').trim();
  const list = (value: string) => value.split('|').map(item => item.trim()).filter(Boolean);
  return rows.map(row => {
    const type = get(row, 'type');
    const base = {
      id: get(row, 'id'), category: get(row, 'category'), difficulty: Number(get(row, 'difficulty')), type, prompt: get(row, 'prompt'),
      explanation: get(row, 'explanation'), sources: [{ title: get(row, 'source_title') || get(row, 'source_url'), url: get(row, 'source_url') }],
      check: list(get(row, 'check')), status: get(row, 'status') || 'active', ...(get(row, 'asOf') ? { asOf: get(row, 'asOf') } : {}),
    };
    const answer = get(row, 'answer');
    switch (type) {
      case 'choice': return { ...base, options: list(get(row, 'options')) };
      case 'truefalse': return { ...base, answer: /^(wahr|true|ja|1)$/i.test(answer) };
      case 'estimate': return { ...base, answer: Number(answer.replace(',', '.')), ...(get(row, 'unit') ? { unit: get(row, 'unit') } : {}), min: Number(get(row, 'min').replace(',', '.')), max: Number(get(row, 'max').replace(',', '.')) };
      default: return { ...base, answer, accepted: list(get(row, 'accepted')) };
    }
  });
}
