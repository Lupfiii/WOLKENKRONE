import assert from 'node:assert/strict';
import { test } from 'node:test';
import { projectSchema, trialSchema } from '../../packages/contracts/index.js';
import {
  bank, bankIssues, exportFile, nearDuplicates, parseImport, selectQuestions, toBuzzer, toEstimate, toQuiz, verification, type BankQuestion,
} from '../../packages/content/bank/index.js';
import { testShow } from '../../packages/content/wolkenkrone.js';

test('Fragendatenbank: alle Pakete gültig, IDs eindeutig, jede Frage quellgeprüft', () => {
  assert.deepEqual(bankIssues, []);
  assert(bank.length >= 150, `nur ${bank.length} Fragen`);
  const unchecked = bank.filter(question => !verification[question.id]?.ok).map(question => question.id);
  assert.deepEqual(unchecked, [], 'Fragen ohne bestandene Quellprüfung (npm run content:verify)');
  for (const question of bank) {
    assert(question.sources[0].url.startsWith('https://'), question.id);
    if (question.type === 'choice') assert(!question.options.slice(1).some(option => option === question.options[0]), question.id);
  }
});

test('Keine inhaltlichen Dubletten in der Datenbank', () => {
  const pairs = nearDuplicates(bank).map(([a, b, score]) => `${a.id} ~ ${b.id} (${score.toFixed(2)})`);
  assert.deepEqual(pairs, []);
});

test('Auswahl: keine Wiederholung, Filter, reproduzierbar, erschöpfter Pool endet kontrolliert', () => {
  const first = selectQuestions(bank, verification, { count: 12, types: ['choice'], seed: 7 });
  assert.equal(first.questions.length, 12);
  assert.equal(new Set(first.questions.map(question => question.id)).size, 12);
  assert(new Set(first.questions.map(question => question.category)).size >= 4, 'Themenmischung');
  assert.deepEqual(selectQuestions(bank, verification, { count: 12, types: ['choice'], seed: 7 }).questions.map(q => q.id), first.questions.map(q => q.id));
  const second = selectQuestions(bank, verification, { count: 12, types: ['choice'], seed: 8, usedIds: first.questions.map(q => q.id) });
  assert(second.questions.every(question => !first.questions.some(other => other.id === question.id)));
  const easy = selectQuestions(bank, verification, { count: 5, difficulty: [1, 1], categories: ['geografie'], seed: 1 });
  assert(easy.questions.every(question => question.difficulty === 1 && question.category === 'geografie'));
  const all = selectQuestions(bank, verification, { count: 100000, seed: 3 });
  assert.equal(all.exhausted, true);
  assert(all.questions.length <= bank.length);
  const none = selectQuestions(bank, {}, { count: 5, seed: 3 });
  assert.equal(none.questions.length, 0, 'Ungeprüfte Fragen werden standardmäßig nicht ausgespielt');
});

test('Umwandlung in Prüfungsfragen ergibt gültige Shows; richtige Antwort bleibt erhalten', () => {
  const choice = bank.find(question => question.type === 'choice') as Extract<BankQuestion, { type: 'choice' }>;
  const quiz = toQuiz(choice, 42);
  assert.equal(quiz.options[quiz.correct], choice.options[0]);
  const positions = new Set(bank.filter(q => q.type === 'choice').slice(0, 40).map(q => { const item = toQuiz(q as Extract<BankQuestion, { type: 'choice' }>, 5); return item.correct; }));
  assert(positions.size >= 3, 'Richtige Antwort steht nicht immer an derselben Stelle');
  const tf = bank.find(question => question.type === 'truefalse') as Extract<BankQuestion, { type: 'truefalse' }>;
  assert.deepEqual(toQuiz(tf).options, ['Wahr', 'Falsch']);
  const est = bank.find(question => question.type === 'estimate') as Extract<BankQuestion, { type: 'estimate' }>;
  const open = bank.find(question => question.type === 'open')!;
  const trials = [
    { id: 'q', kind: 'quiz', title: 'Quiz', intro: '', timeLimitSec: 20, questions: [quiz, toQuiz(tf)] },
    { id: 'e', kind: 'estimate', title: 'Schätzen', intro: '', timeLimitSec: 20, questions: [toEstimate(est)] },
    { id: 'b', kind: 'buzzer', title: 'Buzzer', intro: '', timeLimitSec: 20, target: 1, questions: [toBuzzer(open)] },
  ];
  for (const trial of trials) assert(trialSchema.safeParse(trial).success, trial.kind);
  const show = { ...testShow, islands: [{ ...testShow.islands[0], trials }, ...testShow.islands.slice(1)] };
  assert(projectSchema.safeParse(show).success);
});

test('Import/Export: Rundreise gleichwertig, fehlerhafte Dateien werden sicher abgewiesen', () => {
  const sample = bank.slice(0, 20);
  const back = parseImport(exportFile(sample));
  assert.deepEqual(back.issues, []);
  assert.deepEqual(back.questions, sample);
  assert.equal(parseImport('{kaputt').issues[0].message, 'Kein gültiges JSON.');
  assert.match(parseImport('{"format":"etwas-anderes"}').issues[0].message, /Unbekanntes Format/);
  const mixed = parseImport(JSON.stringify([sample[0], { ...sample[1], difficulty: 9 }, { id: 'x' }, sample[0], { ...sample[2], prompt: '<script>alert(1)</script> Was ist das?' }]));
  assert.equal(mixed.questions.length, 2, 'gültig: erste Frage und die (als Text behandelte) Skript-Frage');
  assert.equal(mixed.issues.length, 3);
});
