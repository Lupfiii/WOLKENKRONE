// Fragenmanager: Suchen, Filtern, Bearbeiten mit Live-Validierung, Vorschau/Testmodus, Dubletten, Import/Export (JSON, CSV).
import { useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  CATEGORIES, DIFFICULTY, TYPE_LABEL, bankQuestionSchema, exportFile, fromCsv, nearDuplicates, parseImport, toCsv, toQuiz, validateQuestions,
  type BankQuestion, type BankQuestionType, type CategoryId,
} from '../../packages/content/bank/index.js';
import { explainError } from '../../packages/net/firebase.js';
import { Button, Check, Field, Icon, Panel, Pips, Select, TextArea, TextInput, cx, useUi } from '../../packages/ui/index.js';
import { isBuiltin, suggestId, useHostQuestions, type Entry, type Origin } from './questions.js';

type StatusFilter = 'all' | 'verified' | 'own' | 'archived' | 'unverified';
const ORIGIN_LABEL: Record<Origin, string> = { builtin: 'Datenbank', override: 'Eigene Fassung', custom: 'Eigene Frage' };
const categoryIds = Object.keys(CATEGORIES) as CategoryId[];

function download(name: string, content: string, type: string) {
  const blob = new Blob([content], { type });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob); link.download = name; link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

function blank(type: BankQuestionType, id: string): BankQuestion {
  const base = { id, category: 'allgemeinwissen' as const, difficulty: 2, prompt: '', explanation: '', sources: [{ title: '', url: 'https://' }], check: [''], status: 'active' as const };
  switch (type) {
    case 'choice': return { ...base, type, options: ['', '', '', ''] };
    case 'truefalse': return { ...base, type, answer: true };
    case 'estimate': return { ...base, type, answer: 0, min: 0, max: 100 };
    case 'open': return { ...base, type, answer: '', accepted: [] };
  }
}

export function QuestionManager({ user }: { user: User }) {
  const { toast, confirm } = useUi();
  const { entries, ready, save, drop } = useHostQuestions(user.uid);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<CategoryId | ''>('');
  const [difficulty, setDifficulty] = useState(0);
  const [type, setType] = useState<BankQuestionType | ''>('');
  const [status, setStatus] = useState<StatusFilter>('all');
  const [selected, setSelected] = useState<string | null>(null);
  const [draft, setDraft] = useState<BankQuestion | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [duplicates, setDuplicates] = useState<[BankQuestion, BankQuestion, number][] | null>(null);
  const [report, setReport] = useState<string[]>([]);
  const fileInput = useRef<HTMLInputElement>(null);

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return entries.filter(({ question, origin, verified }) => {
      if (category && question.category !== category) return false;
      if (difficulty && question.difficulty !== difficulty) return false;
      if (type && question.type !== type) return false;
      if (status === 'verified' && !verified) return false;
      if (status === 'own' && origin === 'builtin') return false;
      if (status === 'archived' && question.status !== 'archived') return false;
      if (status === 'unverified' && verified) return false;
      if (status !== 'archived' && question.status === 'archived' && status !== 'all') return false;
      if (!needle) return true;
      const haystack = `${question.id} ${question.prompt} ${question.explanation} ${question.type === 'choice' ? question.options.join(' ') : question.type === 'open' ? question.answer : ''}`.toLowerCase();
      return haystack.includes(needle);
    });
  }, [entries, search, category, difficulty, type, status]);

  const stats = useMemo(() => ({
    total: entries.length,
    verified: entries.filter(entry => entry.verified).length,
    own: entries.filter(entry => entry.origin !== 'builtin').length,
    archived: entries.filter(entry => entry.question.status === 'archived').length,
  }), [entries]);
  const current = entries.find(entry => entry.question.id === selected);
  const takenIds = useMemo(() => new Set(entries.map(entry => entry.question.id)), [entries]);

  const open = (entry: Entry) => { setSelected(entry.question.id); setDraft(entry.origin === 'builtin' ? null : structuredClone(entry.question)); setIsNew(false); };
  const create = (kind: BankQuestionType) => { const id = suggestId('neue frage', takenIds); setSelected(null); setDraft(blank(kind, id)); setIsNew(true); };
  const editCopy = (question: BankQuestion, asNew: boolean) => {
    setDraft({ ...structuredClone(question), id: asNew ? suggestId(question.prompt, takenIds) : question.id });
    setIsNew(asNew);
  };
  const persist = async (question: BankQuestion, message: string) => {
    try { await save(question); toast(message, 'ok'); setSelected(question.id); setIsNew(false); } catch (error) { toast(explainError(error), 'error'); }
  };
  const archive = async (question: BankQuestion, archived: boolean) => persist({ ...question, status: archived ? 'archived' : 'active' }, archived ? 'Archiviert – wird nicht mehr ausgespielt.' : 'Wieder aktiv.');
  const removeOwn = async (entry: Entry) => {
    const message = entry.origin === 'override' ? 'Eigene Fassung verwerfen? Die geprüfte Originalfrage gilt dann wieder.' : 'Diese eigene Frage endgültig löschen?';
    if (!await confirm({ title: 'Löschen?', body: message, confirm: 'Löschen', danger: true })) return;
    try { await drop(entry.question.id); setDraft(null); toast('Gelöscht.', 'ok'); } catch (error) { toast(explainError(error), 'error'); }
  };

  const importFile = async (file: File) => {
    const text = await file.text();
    const result = /\.csv$/i.test(file.name) ? validateQuestions(fromCsv(text)) : parseImport(text);
    const lines = result.issues.map(issue => `✖ ${issue.id}: ${issue.message}`);
    if (!result.questions.length) { setReport(lines.length ? lines : ['Keine Fragen gefunden.']); return; }
    const overwrites = result.questions.filter(question => takenIds.has(question.id)).length;
    if (!await confirm({ title: `${result.questions.length} Fragen importieren?`, body: `${overwrites} davon überschreiben bestehende IDs (eingebaute Fragen werden zu eigenen Fassungen). ${result.issues.length} ungültige Einträge werden übersprungen.`, confirm: 'Importieren' })) return;
    let saved = 0;
    for (const question of result.questions) { try { await save(question); saved++; } catch (error) { lines.push(`✖ ${question.id}: ${explainError(error)}`); } }
    setReport([`✔ ${saved} Fragen importiert.`, ...lines]);
  };

  const exported = filtered.map(entry => entry.question);
  return <div className="qm">
    <header className="qm__head">
      <div className="qm__stats">
        <span className="wk-chip"><Icon name="scroll" size={16} /> {stats.total} Fragen</span>
        <span className="wk-chip wk-chip--ok"><Icon name="check" size={16} /> {stats.verified} quellgeprüft</span>
        <span className="wk-chip"><Icon name="quill" size={16} /> {stats.own} eigene</span>
        <span className="wk-chip"><Icon name="lock" size={16} /> {stats.archived} archiviert</span>
        {!ready && <span className="wk-muted">Eigene Fragen werden geladen …</span>}
      </div>
      <div className="admin-row">
        <Select value="" aria-label="Neue Frage" onChange={event => { if (event.target.value) create(event.target.value as BankQuestionType); }}>
          <option value="">+ Neue Frage …</option>
          {(Object.keys(TYPE_LABEL) as BankQuestionType[]).map(kind => <option key={kind} value={kind}>{TYPE_LABEL[kind]}</option>)}
        </Select>
        <Button icon="save" onClick={() => fileInput.current?.click()}>Importieren</Button>
        <input ref={fileInput} type="file" accept=".json,.csv,application/json,text/csv" hidden onChange={event => { const file = event.target.files?.[0]; if (file) void importFile(file); event.target.value = ''; }} />
        <Button variant="ghost" icon="scroll" onClick={() => download('wolkenkrone-fragen.json', exportFile(exported), 'application/json')}>JSON ({exported.length})</Button>
        <Button variant="ghost" icon="scroll" onClick={() => download('wolkenkrone-fragen.csv', '\uFEFF' + toCsv(exported), 'text/csv;charset=utf-8')}>CSV ({exported.length})</Button>
        <Button variant="ghost" icon="search" onClick={() => setDuplicates(nearDuplicates(entries.filter(entry => entry.question.status === 'active').map(entry => entry.question)))}>Dubletten prüfen</Button>
      </div>
    </header>
    {report.length > 0 && <div className="qm__report" role="status">{report.slice(0, 30).map(line => <p key={line}>{line}</p>)}<Button size="s" variant="ghost" onClick={() => setReport([])}>Schließen</Button></div>}
    {duplicates && <div className="qm__report" role="status">
      <p><b>{duplicates.length ? `${duplicates.length} mögliche Dubletten:` : 'Keine inhaltlichen Dubletten gefunden.'}</b></p>
      {duplicates.slice(0, 20).map(([a, b, score]) => <p key={a.id + b.id}><button type="button" className="qm__link" onClick={() => setSearch(a.id)}>{a.id}</button> ≈ <button type="button" className="qm__link" onClick={() => setSearch(b.id)}>{b.id}</button> ({Math.round(score * 100)} %)</p>)}
      <Button size="s" variant="ghost" onClick={() => setDuplicates(null)}>Schließen</Button>
    </div>}
    <div className="qm__filters">
      <TextInput value={search} onChange={event => setSearch(event.target.value)} placeholder="Suchen: Frage, Antwort, ID …" aria-label="Fragen durchsuchen" />
      <Select value={category} onChange={event => setCategory(event.target.value as CategoryId | '')} aria-label="Kategorie">
        <option value="">Alle Kategorien</option>
        {categoryIds.map(id => <option key={id} value={id}>{CATEGORIES[id]} ({entries.filter(entry => entry.question.category === id).length})</option>)}
      </Select>
      <Select value={String(difficulty)} onChange={event => setDifficulty(Number(event.target.value))} aria-label="Schwierigkeit">
        <option value="0">Jede Schwierigkeit</option>
        {[1, 2, 3, 4, 5].map(level => <option key={level} value={level}>{DIFFICULTY[level as 1]}</option>)}
      </Select>
      <Select value={type} onChange={event => setType(event.target.value as BankQuestionType | '')} aria-label="Fragetyp">
        <option value="">Alle Typen</option>
        {(Object.keys(TYPE_LABEL) as BankQuestionType[]).map(kind => <option key={kind} value={kind}>{TYPE_LABEL[kind]}</option>)}
      </Select>
      <Select value={status} onChange={event => setStatus(event.target.value as StatusFilter)} aria-label="Status">
        <option value="all">Alle</option><option value="verified">Quellgeprüft</option><option value="unverified">Ungeprüft</option>
        <option value="own">Eigene</option><option value="archived">Archiviert</option>
      </Select>
    </div>
    <div className="qm__body">
      <ol className="qm__list" aria-label={`${filtered.length} Fragen`}>
        {filtered.slice(0, 600).map(entry => <li key={entry.question.id}>
          <button type="button" className={cx('qm__row', entry.question.id === (draft?.id ?? selected) && 'is-active', entry.question.status === 'archived' && 'is-archived')} onClick={() => open(entry)}>
            <Pips total={5} filled={entry.question.difficulty} />
            <span className="qm__prompt">{entry.question.prompt}</span>
            <span className="qm__meta">{CATEGORIES[entry.question.category]} · {TYPE_LABEL[entry.question.type]}</span>
            <span className={cx('qm__badge', entry.verified ? 'is-ok' : entry.origin !== 'builtin' ? 'is-own' : 'is-warn')}>{entry.verified ? 'geprüft' : ORIGIN_LABEL[entry.origin]}</span>
          </button>
        </li>)}
        {filtered.length === 0 && <li className="wk-muted qm__empty">Keine Fragen für diese Filter.</li>}
      </ol>
      <section className="qm__detail">
        {draft ? <Editor draft={draft} isNew={isNew} takenIds={takenIds} onChange={setDraft} onCancel={() => { setDraft(null); setIsNew(false); }}
          onSave={question => void persist(question, isNew ? 'Neue Frage gespeichert.' : 'Gespeichert.')} />
          : current ? <Viewer entry={current} onEdit={() => editCopy(current.question, false)} onDuplicate={() => editCopy(current.question, true)}
            onArchive={archived => void archive(current.question, archived)} onRemove={() => void removeOwn(current)} />
            : <div className="qm__placeholder"><Icon name="scroll" size={48} /><p>Frage links auswählen oder eine neue anlegen.</p>
              <p className="wk-muted">Nur quellgeprüfte Datenbankfragen werden automatisch ausgespielt. Eigene Fragen und Fassungen verantwortet die Spielleitung; sie lassen sich beim Befüllen einer Show zuschalten.</p></div>}
      </section>
    </div>
  </div>;
}

/** Ansicht + Testmodus (Antwort wählen, Auflösung sehen). */
function Viewer({ entry, onEdit, onDuplicate, onArchive, onRemove }: { entry: Entry; onEdit: () => void; onDuplicate: () => void; onArchive: (archived: boolean) => void; onRemove: () => void }) {
  const { question, origin, verified } = entry;
  const [picked, setPicked] = useState<number | null>(null);
  const quiz = question.type === 'choice' || question.type === 'truefalse' ? toQuiz(question, 1) : null;
  return <Panel variant="header" title="Frage" icon="scroll" className="qm__card">
    <p className="wk-eyebrow">{CATEGORIES[question.category]} · {DIFFICULTY[question.difficulty as 1]} · {TYPE_LABEL[question.type]} · {ORIGIN_LABEL[origin]}</p>
    <h3 className="qm__title">{question.prompt}</h3>
    {quiz && <ol className="qm__options">{quiz.options.map((option, index) => <li key={option}>
      <button type="button" className={cx('qm__option', picked !== null && index === quiz.correct && 'is-correct', picked === index && index !== quiz.correct && 'is-wrong')} onClick={() => setPicked(index)}>
        <b>{String.fromCharCode(65 + index)}</b> {option}</button></li>)}</ol>}
    {question.type === 'estimate' && <p className="qm__answer">Lösung: <b>{question.answer.toLocaleString('de-DE')} {question.unit ?? ''}</b> <span className="wk-muted">(Eingabebereich {question.min}–{question.max})</span></p>}
    {question.type === 'open' && <p className="qm__answer">Antwort: <b>{question.answer}</b>{question.accepted.length > 0 && <span className="wk-muted"> · auch: {question.accepted.join(', ')}</span>}</p>}
    {(picked !== null || !quiz) && <p className="qm__explain">{question.explanation}</p>}
    {quiz && picked === null && <p className="wk-muted">Testmodus: Antwort anklicken, um die Auflösung zu sehen.</p>}
    <p className="qm__source"><Icon name="book" size={16} /> <a href={question.sources[0].url} target="_blank" rel="noreferrer">{question.sources[0].title}</a>
      {question.asOf && <span className="wk-muted"> · Stand {question.asOf}</span>}
      {verified ? <span className="qm__badge is-ok">Quellprüfung bestanden</span> : <span className="qm__badge is-own">{origin === 'builtin' ? 'nicht geprüft' : 'Verantwortung Spielleitung'}</span>}</p>
    <div className="admin-row">
      <Button icon="quill" onClick={onEdit}>{origin === 'builtin' ? 'Eigene Fassung bearbeiten' : 'Bearbeiten'}</Button>
      <Button variant="ghost" icon="scroll" onClick={onDuplicate}>Duplizieren</Button>
      <Button variant="ghost" icon="lock" onClick={() => onArchive(question.status !== 'archived')}>{question.status === 'archived' ? 'Reaktivieren' : 'Archivieren'}</Button>
      {origin !== 'builtin' && <Button variant="ghost" danger icon="trash" onClick={onRemove}>{origin === 'override' ? 'Fassung verwerfen' : 'Löschen'}</Button>}
    </div>
  </Panel>;
}

const FIELD: Record<string, string> = { id: 'ID', prompt: 'Frage', explanation: 'Erklärung', check: 'Prüfbegriffe', answer: 'Lösung', options: 'Antworten', asOf: 'Stand', difficulty: 'Schwierigkeit', category: 'Kategorie' };
/** Verständliche deutsche Fehlermeldungen statt der englischen Schema-Standardtexte. */
function germanIssue(issue: { path: (string | number)[]; code: string; message: string; minimum?: unknown; maximum?: unknown; validation?: unknown }) {
  const [head, index, sub] = issue.path;
  const field = head === 'sources' ? (sub === 'url' ? 'Quellen-URL' : 'Quellentitel')
    : head === 'options' && typeof index === 'number' ? (index === 0 ? 'Richtige Antwort' : `Falsche Antwort ${index}`)
      : head === 'check' && typeof index === 'number' ? `Prüfbegriff ${index + 1}` : FIELD[String(head)] ?? String(head ?? 'Frage');
  if (issue.code === 'too_small') return `${field}: mindestens ${String(issue.minimum)} ${typeof issue.minimum === 'number' && head !== 'difficulty' ? 'Zeichen bzw. Einträge' : ''}`.trim();
  if (issue.code === 'too_big') return `${field}: höchstens ${String(issue.maximum)} Zeichen bzw. Einträge`;
  if (issue.code === 'invalid_string' && issue.validation === 'url') return `${field}: keine gültige Adresse (https://…)`;
  if (issue.code === 'invalid_string') return `${field}: ungültiges Format`;
  return `${field}: ${issue.message}`;
}

/** Bearbeiten mit Live-Validierung über das Datenbankschema. */
function Editor({ draft, isNew, takenIds, onChange, onSave, onCancel }: {
  draft: BankQuestion; isNew: boolean; takenIds: Set<string>; onChange: (question: BankQuestion) => void; onSave: (question: BankQuestion) => void; onCancel: () => void;
}) {
  const result = bankQuestionSchema.safeParse(draft);
  const idClash = isNew && takenIds.has(draft.id);
  const errors = [...(result.success ? [] : result.error.issues.map(germanIssue)), ...(idClash ? ['ID: bereits vergeben'] : [])];
  const set = (patch: Partial<BankQuestion>) => onChange({ ...draft, ...patch } as BankQuestion);
  const setType = (kind: BankQuestionType) => { const next = blank(kind, draft.id); onChange({ ...next, category: draft.category, difficulty: draft.difficulty, prompt: draft.prompt, explanation: draft.explanation, sources: draft.sources, check: draft.check, status: draft.status } as BankQuestion); };
  return <Panel variant="header" title={isNew ? 'Neue Frage' : `Bearbeiten${isBuiltin(draft.id) ? ' (eigene Fassung)' : ''}`} icon="quill" className="qm__card qm__editor">
    <div className="qm__grid">
      <Field label="ID"><TextInput value={draft.id} disabled={!isNew} onChange={event => set({ id: event.target.value.toLowerCase() })} /></Field>
      <Field label="Typ"><Select value={draft.type} onChange={event => setType(event.target.value as BankQuestionType)}>
        {(Object.keys(TYPE_LABEL) as BankQuestionType[]).map(kind => <option key={kind} value={kind}>{TYPE_LABEL[kind]}</option>)}</Select></Field>
      <Field label="Kategorie"><Select value={draft.category} onChange={event => set({ category: event.target.value as CategoryId })}>
        {categoryIds.map(id => <option key={id} value={id}>{CATEGORIES[id]}</option>)}</Select></Field>
      <Field label="Schwierigkeit"><Select value={String(draft.difficulty)} onChange={event => set({ difficulty: Number(event.target.value) })}>
        {[1, 2, 3, 4, 5].map(level => <option key={level} value={level}>{level} · {DIFFICULTY[level as 1]}</option>)}</Select></Field>
    </div>
    <Field label="Frage"><TextArea rows={2} maxLength={240} value={draft.prompt} onChange={event => set({ prompt: event.target.value })} /></Field>
    {draft.type === 'choice' && <div className="qm__options-edit">{draft.options.map((option, index) => <Field key={index} label={index === 0 ? 'Richtige Antwort' : `Falsche Antwort ${index}`}>
      <TextInput value={option} maxLength={90} onChange={event => set({ options: draft.options.map((item, position) => position === index ? event.target.value : item) } as Partial<BankQuestion>)} /></Field>)}
      <p className="wk-muted">Die Reihenfolge wird beim Ausspielen gemischt. Falsche Antworten plausibel halten, gleiche Länge und Grammatik wie die richtige.</p></div>}
    {draft.type === 'truefalse' && <Check toggle label={draft.answer ? 'Die Aussage ist WAHR' : 'Die Aussage ist FALSCH'} checked={draft.answer} onChange={event => set({ answer: event.target.checked } as Partial<BankQuestion>)} />}
    {draft.type === 'estimate' && <div className="qm__grid">
      <Field label="Lösung"><TextInput inputMode="decimal" value={String(draft.answer)} onChange={event => set({ answer: Number(event.target.value.replace(',', '.')) || 0 } as Partial<BankQuestion>)} /></Field>
      <Field label="Einheit"><TextInput value={draft.unit ?? ''} maxLength={16} onChange={event => set({ unit: event.target.value || undefined } as Partial<BankQuestion>)} /></Field>
      <Field label="Minimum"><TextInput inputMode="decimal" value={String(draft.min)} onChange={event => set({ min: Number(event.target.value.replace(',', '.')) || 0 } as Partial<BankQuestion>)} /></Field>
      <Field label="Maximum"><TextInput inputMode="decimal" value={String(draft.max)} onChange={event => set({ max: Number(event.target.value.replace(',', '.')) || 0 } as Partial<BankQuestion>)} /></Field>
    </div>}
    {draft.type === 'open' && <div className="qm__grid">
      <Field label="Antwort"><TextInput value={draft.answer} maxLength={120} onChange={event => set({ answer: event.target.value } as Partial<BankQuestion>)} /></Field>
      <Field label="Weitere gültige Schreibweisen (Komma)"><TextInput value={draft.accepted.join(', ')} onChange={event => set({ accepted: event.target.value.split(',').map(item => item.trim()).filter(Boolean) } as Partial<BankQuestion>)} /></Field>
    </div>}
    <Field label="Erklärung bei der Auflösung"><TextArea rows={2} maxLength={320} value={draft.explanation} onChange={event => set({ explanation: event.target.value })} /></Field>
    <div className="qm__grid">
      <Field label="Quelle (Titel)"><TextInput value={draft.sources[0].title} onChange={event => set({ sources: [{ ...draft.sources[0], title: event.target.value }] })} /></Field>
      <Field label="Quelle (https-URL)"><TextInput value={draft.sources[0].url} onChange={event => set({ sources: [{ ...draft.sources[0], url: event.target.value.trim() }] })} /></Field>
      <Field label="Prüfbegriffe aus der Quelle (Komma)"><TextInput value={draft.check.join(', ')} onChange={event => set({ check: event.target.value.split(',').map(item => item.trim()).filter(Boolean) })} /></Field>
      <Field label="Stand (bei zeitabhängigen Fakten)"><TextInput value={draft.asOf ?? ''} placeholder="z. B. 2025" onChange={event => set({ asOf: event.target.value || undefined })} /></Field>
    </div>
    {errors.length > 0 ? <ul className="qm__errors" role="alert">{errors.slice(0, 8).map(error => <li key={error}>{error}</li>)}</ul>
      : <p className="qm__valid"><Icon name="check" size={16} /> Gültig</p>}
    <div className="admin-row">
      <Button variant="ember" icon="save" disabled={errors.length > 0} onClick={() => result.success && onSave(result.data)}>Speichern</Button>
      <Button variant="ghost" onClick={onCancel}>Abbrechen</Button>
    </div>
  </Panel>;
}
