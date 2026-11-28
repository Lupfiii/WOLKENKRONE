// Insel-Studio: Welten visuell bauen – Karte mit verschiebbaren Inseln, Reiseroute, Inspektor für Insel und Prüfungen,
// prozeduraler Generator (Seed), Befüllung aus der Fragendatenbank, Rückgängig/Wiederholen, Live-Validierung,
// TV-Vorschau, Entwurf (lokal, automatisch) vs. veröffentlichte Vorlage (Firebase, nur nach erfolgreicher Prüfung).
import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import type { User } from 'firebase/auth';
import { onValue, ref, serverTimestamp, set } from 'firebase/database';
import { TRIAL_KINDS, chestSchema, projectSchema, realmSchema, type Chest, type Island, type Project, type Realm, type Trial, type TrialKind } from '../../packages/contracts/index.js';
import { templates } from '../../packages/content/wolkenkrone.js';
import { CATEGORIES, fillProject, verification, type CategoryId } from '../../packages/content/bank/index.js';
import {
  CHEST_LABEL, DEFAULT_TIME_SEC, KIND_LABEL, customTrial, PLACEHOLDER_PREFIX, REALM_ACCENT, REALM_LABEL, defaultWorldOptions, generateWorld, placeholderCount, placeholderTrial, pointsFor,
  type Layout, type PointCurve, type WorldOptions,
} from '../../packages/content/generator.js';
import { projectIssues } from '../../packages/content/issues.js';
import { Atlas } from '../../packages/graphics/Atlas.js';
import { artwork, position as autoPosition, skyArt } from '../../packages/graphics/scenery.js';
import { explainError, firebase } from '../../packages/net/firebase.js';
import { paths } from '../../packages/net/paths.js';
import { Button, Check, Field, Icon, Panel, Select, TextArea, TextInput, cx, useUi, type Style } from '../../packages/ui/index.js';
import { useHistory } from './history.js';
import { useGameLibrary } from './games.js';
import { GamePreview } from './GameStudio.js';
import { gameTemplates } from '../../packages/content/games/templates.js';
import { readUsed, useHostQuestions } from './questions.js';

export const DRAFT_KEY = (uid: string) => `wk-creator-draft:${uid}`;
const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
const slug = (text: string) => text.toLocaleLowerCase('de').replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'eintrag';
const uniqueId = (base: string, taken: string[]) => { let id = slug(base), n = 2; while (taken.includes(id)) id = `${slug(base).slice(0, 44)}-${n++}`; return id; };
const num = (value: string, fallback: number) => { const parsed = Number(value.replace(',', '.')); return Number.isFinite(parsed) ? parsed : fallback; };

interface Draft { project: Project; savedAt: number; publishedAt?: number }
function readDraft(uid: string): Draft | null {
  try { const raw = localStorage.getItem(DRAFT_KEY(uid)); return raw ? JSON.parse(raw) as Draft : null; } catch { return null; }
}
function download(name: string, content: string) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([content], { type: 'application/json' })); link.download = name; link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

export function IslandCreator({ user }: { user: User }) {
  const { toast, confirm } = useUi();
  const stored = useMemo(() => readDraft(user.uid), [user.uid]);
  const history = useHistory<Project>(() => stored?.project ?? structuredClone(templates[0]));
  const project = history.value;
  const [selected, setSelected] = useState(0);
  const [preview, setPreview] = useState(false);
  const [custom, setCustom] = useState<Project[]>([]);
  const [savedAt, setSavedAt] = useState(stored?.savedAt ?? 0);
  const [publishedJson, setPublishedJson] = useState<string | null>(null);
  const island = project.islands[Math.min(selected, project.islands.length - 1)];
  const issues = useMemo(() => projectIssues(project), [project]);
  const errors = issues.filter(issue => issue.level === 'error');

  useEffect(() => onValue(ref(firebase().db, paths.hostProjects(user.uid)), snapshot => {
    const list: Project[] = [];
    snapshot.forEach(child => { try { const parsed = projectSchema.safeParse(JSON.parse((child.val() as { json: string }).json)); if (parsed.success) list.push(parsed.data); } catch { /* ungültig */ } });
    setCustom(list);
  }), [user.uid]);
  // Entwurf automatisch lokal sichern (auch ungültige Zwischenstände).
  useEffect(() => {
    const timer = setTimeout(() => {
      try { const now = Date.now(); localStorage.setItem(DRAFT_KEY(user.uid), JSON.stringify({ project, savedAt: now } satisfies Draft)); setSavedAt(now); } catch { /* Speicher voll/gesperrt */ }
    }, 600);
    return () => clearTimeout(timer);
  }, [project, user.uid]);
  // Tastenkürzel Rückgängig/Wiederholen außerhalb von Eingabefeldern.
  const { undo, redo } = history;
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || (event.target as HTMLElement)?.closest('input, textarea, select')) return;
      if (event.key.toLowerCase() === 'z') { event.preventDefault(); if (event.shiftKey) redo(); else undo(); }
      if (event.key.toLowerCase() === 'y') { event.preventDefault(); redo(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [undo, redo]);

  const setIsland = (index: number, patch: Partial<Island>) => history.set(current => ({ ...current, islands: current.islands.map((item, i) => i === index ? { ...item, ...patch } : item) }));
  const load = async (next: Project) => {
    if (!await confirm({ title: `„${next.name}“ laden?`, body: 'Der aktuelle Entwurf wird ersetzt (mit „Rückgängig“ wiederherstellbar).', confirm: 'Laden' })) return;
    history.set(structuredClone(next)); setSelected(0); setPublishedJson(null);
  };
  const addIsland = () => history.set(current => {
    if (current.islands.length >= 12) { toast('Höchstens 12 Inseln.', 'error'); return current; }
    const last = current.islands[current.islands.length - 1];
    const id = uniqueId('neue-insel', current.islands.map(item => item.id));
    const realm: Realm = 'forest';
    const fresh: Island = { id, name: 'Neue Insel', realm, chest: 'classic', points: Math.min(1000, (last?.points ?? 0) + 1), accent: REALM_ACCENT[realm], position: { x: 50, y: 46 },
      lore: '', trials: [placeholderTrial('quiz', 'quiz-1', 'Wissensprobe', 'Jede Person antwortet auf dem eigenen Smartphone.', DEFAULT_TIME_SEC.quiz)] };
    // Neue Insel vor dem Finale einfügen, damit die Zitadelle das Ende bleibt.
    const at = last?.realm === 'citadel' ? current.islands.length - 1 : current.islands.length;
    const islands = [...current.islands.slice(0, at), fresh, ...current.islands.slice(at)];
    setSelected(at);
    return { ...current, islands: restage(islands) };
  });
  const removeIsland = async (index: number) => {
    if (project.islands.length <= 2) { toast('Eine Show braucht mindestens 2 Inseln.', 'error'); return; }
    if (!await confirm({ title: `„${project.islands[index].name}“ entfernen?`, body: 'Die Insel und ihre Prüfungen werden aus dem Entwurf gelöscht (rückgängig möglich).', confirm: 'Entfernen', danger: true })) return;
    history.set(current => ({ ...current, islands: restage(current.islands.filter((_, i) => i !== index)) }));
    setSelected(Math.max(0, index - 1));
  };
  const duplicateIsland = (index: number) => history.set(current => {
    if (current.islands.length >= 12) return current;
    const source = current.islands[index];
    const copy = { ...structuredClone(source), id: uniqueId(`${source.id}-kopie`, current.islands.map(item => item.id)), name: `${source.name} II`.slice(0, 40),
      position: source.position ? { x: clamp(source.position.x + 6, 8, 92), y: clamp(source.position.y + 6, 18, 75) } : undefined };
    setSelected(index + 1);
    return { ...current, islands: restage([...current.islands.slice(0, index + 1), copy, ...current.islands.slice(index + 1)]) };
  });
  const moveIsland = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= project.islands.length) return;
    history.set(current => {
      const islands = [...current.islands];
      [islands[index], islands[target]] = [islands[target], islands[index]];
      return { ...current, islands: restage(islands) };
    });
    setSelected(target);
  };
  const fillAll = (topics: CategoryId[], includeOwn: boolean, entries: ReturnType<typeof useHostQuestions>['entries'], only?: number) => {
    const pool = entries.filter(entry => entry.question.status === 'active' && (includeOwn || entry.verified)).map(entry => entry.question);
    const result = fillProject(project, pool, verification, { categories: topics.length ? topics : undefined, includeUnverified: includeOwn, usedIds: readUsed(user.uid), seed: Date.now() & 0x7fffffff });
    history.set(only === undefined ? result.project : { ...project, islands: project.islands.map((item, i) => i === only ? result.project.islands[i] : item) });
    toast(`${only === undefined ? result.filled : result.project.islands[only].trials.reduce((sum, trial) => sum + ('questions' in trial ? trial.questions.length : 0), 0)} Fragen eingesetzt.`, 'ok');
    for (const line of result.shortages.slice(0, 3)) toast(line, 'error');
  };
  const publish = async () => {
    const parsed = projectSchema.safeParse(project);
    if (!parsed.success) { toast(`Noch ${errors.length} Fehler – siehe Prüfung.`, 'error'); return; }
    const placeholders = placeholderCount(project);
    const exists = [...templates, ...custom].some(item => item.id === project.id);
    if (!await confirm({ title: exists ? `Vorlage „${project.id}“ überschreiben?` : 'Als Vorlage veröffentlichen?',
      body: `${placeholders ? `Achtung: ${placeholders} Platzhalterfragen sind noch enthalten. ` : ''}Die Vorlage erscheint unter „Neue Show anlegen“.${templates.some(item => item.id === project.id) ? ' Eingebaute Vorlagen bleiben erhalten; deine Fassung wird zusätzlich gespeichert.' : ''}`,
      confirm: 'Veröffentlichen', danger: placeholders > 0 })) return;
    try {
      await set(ref(firebase().db, `${paths.hostProjects(user.uid)}/${parsed.data.id}`), { json: JSON.stringify(parsed.data), updatedAt: serverTimestamp() });
      history.replace(parsed.data); // gleiche Schlüsselreihenfolge wie die veröffentlichte Fassung
      setPublishedJson(JSON.stringify(parsed.data));
      toast(`„${parsed.data.name}“ veröffentlicht.`, 'ok');
    } catch (error) { toast(explainError(error), 'error'); }
  };
  const importRef = useRef<HTMLInputElement>(null);
  const importFile = async (file: File) => {
    try {
      const parsed = projectSchema.safeParse(JSON.parse(await file.text()));
      if (!parsed.success) { toast(`Datei ungültig: ${parsed.error.issues[0]?.path.join('.')} – ${parsed.error.issues[0]?.message}`, 'error'); return; }
      history.set(parsed.data); setSelected(0); toast(`„${parsed.data.name}“ geladen.`, 'ok');
    } catch { toast('Kein gültiges JSON.', 'error'); }
  };
  const published = publishedJson === JSON.stringify(project);

  return <div className="creator">
    <header className="creator__head">
      <div>
        <p className="wk-eyebrow">Insel-Studio</p>
        <div className="creator__title">
          <TextInput value={project.name} maxLength={48} onChange={event => history.set({ ...project, name: event.target.value })} aria-label="Showname" />
          <span className={cx('wk-chip', published ? 'creator__state--live' : 'creator__state--draft')} data-testid="creator-state">
            {published ? 'Veröffentlicht' : `Entwurf${savedAt ? ` · lokal gesichert ${new Date(savedAt).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}` : ''}`}
          </span>
        </div>
      </div>
      <div className="admin-row creator__tools">
        <Button size="s" icon="arrow" disabled={!history.canUndo} onClick={history.undo} aria-label="Rückgängig (Strg+Z)" className="creator__undo">Rückgängig</Button>
        <Button size="s" disabled={!history.canRedo} onClick={history.redo} aria-label="Wiederholen (Strg+Y)">Wiederholen</Button>
        <Button size="s" icon="eye" aria-pressed={preview} onClick={() => setPreview(!preview)}>{preview ? 'Bearbeiten' : 'TV-Vorschau'}</Button>
        <Select value="" onChange={event => { const next = [...templates, ...custom].find(item => `${item.id}` === event.target.value); if (next) void load(next); }} aria-label="Vorlage laden">
          <option value="">Vorlage laden …</option>
          <optgroup label="Eingebaut">{templates.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</optgroup>
          {custom.length > 0 && <optgroup label="Eigene">{custom.filter(item => !templates.some(t => t.id === item.id)).map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</optgroup>}
        </Select>
        <Button size="s" icon="scroll" onClick={() => importRef.current?.click()}>Importieren</Button>
        <input ref={importRef} type="file" accept="application/json,.json" hidden onChange={event => { const file = event.target.files?.[0]; if (file) void importFile(file); event.target.value = ''; }} />
        <Button size="s" variant="ghost" icon="save" onClick={() => download(`${project.id}.json`, JSON.stringify(project, null, 2))}>Exportieren</Button>
        <Button variant="ember" icon="crown" disabled={errors.length > 0} onClick={() => void publish()} data-testid="creator-publish">Veröffentlichen</Button>
      </div>
    </header>

    <Generator project={project} uid={user.uid} onGenerate={next => { history.set(next); setSelected(0); }} onFill={fillAll} />

    <div className="creator__body">
      <section className="creator__stage" aria-label="Karte">
        {preview
          ? <div className="creator__preview" style={{ backgroundImage: `url("${skyArt()}")` }}><Atlas islands={project.islands.map((item, index) => ({ id: item.id, name: item.name, realm: item.realm, chest: item.chest, points: item.points, lore: item.lore,
              hue: item.hue, accent: item.accent, position: item.position, trialCount: item.trials.length, unlocked: true, current: index === selected, isFinal: index === project.islands.length - 1 }))}
              teams={{}} phase="WORLD_MAP" islandIndex={selected} scenery={project.scenery} focus={false} settled /></div>
          : <MapEditor project={project} selected={selected} onSelect={setSelected}
              onDrag={(index, point) => history.replace({ ...project, islands: project.islands.map((item, i) => i === index ? { ...item, position: point } : item) })}
              onDragEnd={start => history.settle(start)} />}
        <ol className="creator__list" aria-label="Reiseroute">
          {project.islands.map((item, index) => <li key={item.id} className={cx(index === selected && 'is-active')}>
            <button type="button" onClick={() => setSelected(index)} aria-current={index === selected}>
              <img src={artwork(item.realm)} alt="" /> <b>{index + 1}. {item.name || '—'}</b> <small className="wk-num">{item.points} P · {item.trials.length} Pr.</small>
            </button>
            <span className="creator__list-actions">
              <button type="button" disabled={index === 0} onClick={() => moveIsland(index, -1)} aria-label={`${item.name} nach vorn`}>▲</button>
              <button type="button" disabled={index === project.islands.length - 1} onClick={() => moveIsland(index, 1)} aria-label={`${item.name} nach hinten`}>▼</button>
            </span>
          </li>)}
        </ol>
        <div className="admin-row">
          <Button size="s" icon="plus" disabled={project.islands.length >= 12} onClick={addIsland}>Insel hinzufügen</Button>
          <Button size="s" variant="ghost" onClick={() => history.set({ ...project, islands: project.islands.map((item, i) => ({ ...item, position: autoPosition({}, i, project.islands.length) })) })}>Automatisch anordnen</Button>
        </div>
      </section>

      {island && <IslandInspector key={island.id} island={island} index={selected} total={project.islands.length}
        taken={project.islands.filter((_, i) => i !== selected).map(item => item.id)}
        onChange={patch => setIsland(selected, patch)} onRemove={() => void removeIsland(selected)} onDuplicate={() => duplicateIsland(selected)} uid={user.uid} />}
    </div>

    <Panel variant="header" title={errors.length ? `Prüfung: ${errors.length} Fehler` : 'Prüfung: spielbereit'} icon={errors.length ? 'info' : 'check'} className="creator__issues">
      {issues.length === 0 && <p className="wk-muted">Keine Fehler oder Hinweise. Die Welt kann veröffentlicht werden.</p>}
      <ul>{issues.slice(0, 30).map((issue, index) => <li key={index} className={cx(issue.level === 'error' ? 'is-error' : 'is-warning')}>
        <button type="button" onClick={() => { if (issue.path[0] === 'islands' && typeof issue.path[1] === 'number') setSelected(issue.path[1]); }}>
          <b>{issue.where}:</b> {issue.message}
        </button>
      </li>)}</ul>
      <RulesBlock project={project} onChange={rules => history.set({ ...project, rules })} />
    </Panel>
  </div>;
}

/** Punkte nach Umsortieren: vorhandene Werte aufsteigend neu verteilen (Schema verlangt steigende Punkte). */
function restage(islands: Island[]): Island[] {
  const values = islands.map(item => item.points).sort((a, b) => a - b);
  const fixed = values.map((value, index) => index && value <= values[index - 1] ? values[index - 1] + 1 : value);
  for (let index = 1; index < fixed.length; index++) if (fixed[index] <= fixed[index - 1]) fixed[index] = fixed[index - 1] + 1;
  return islands.map((item, index) => ({ ...item, points: Math.min(1000, fixed[index]) }));
}

function MapEditor({ project, selected, onSelect, onDrag, onDragEnd }: {
  project: Project; selected: number; onSelect: (index: number) => void;
  onDrag: (index: number, point: { x: number; y: number }) => void; onDragEnd: (start: Project) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<{ index: number; start: Project; moved: boolean } | null>(null);
  const points = project.islands.map((item, index) => autoPosition(item, index, project.islands.length));
  const toPoint = (event: ReactPointerEvent) => {
    const rect = box.current!.getBoundingClientRect();
    return { x: Math.round(clamp((event.clientX - rect.left) / rect.width * 100, 8, 92) * 10) / 10, y: Math.round(clamp((event.clientY - rect.top) / rect.height * 100, 18, 75) * 10) / 10 };
  };
  const key = (index: number, event: React.KeyboardEvent) => {
    const step = event.shiftKey ? 5 : 1;
    const delta = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[event.key];
    if (!delta) return;
    event.preventDefault();
    const start = project, point = points[index];
    onDrag(index, { x: clamp(point.x + delta[0], 8, 92), y: clamp(point.y + delta[1], 18, 75) });
    onDragEnd(start);
  };
  return <div ref={box} className="creator__map" style={{ backgroundImage: `url("${skyArt()}")` }}>
    <svg className="creator__route" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <polyline points={points.map(point => `${point.x},${point.y}`).join(' ')} />
    </svg>
    <i className="creator__bounds" aria-hidden="true" />
    {project.islands.map((item, index) => <button key={item.id} type="button"
      className={cx('creator__token', index === selected && 'is-active', index === project.islands.length - 1 && 'is-final')}
      style={{ left: `${points[index].x}%`, top: `${points[index].y}%`, '--aura': item.accent ?? REALM_ACCENT[item.realm], '--hue': `${item.hue ?? 0}deg` } as Style}
      aria-label={`${index + 1}. ${item.name} – ziehen oder Pfeiltasten zum Verschieben`} data-testid={`creator-token-${index}`}
      onPointerDown={event => { event.currentTarget.setPointerCapture(event.pointerId); drag.current = { index, start: project, moved: false }; onSelect(index); }}
      onPointerMove={event => { if (!drag.current || drag.current.index !== index) return; drag.current.moved = true; onDrag(index, toPoint(event)); }}
      onPointerUp={() => { if (drag.current?.moved) onDragEnd(drag.current.start); drag.current = null; }}
      onPointerCancel={() => { if (drag.current?.moved) onDragEnd(drag.current.start); drag.current = null; }}
      onKeyDown={event => key(index, event)}>
      <img src={artwork(item.realm)} alt="" draggable={false} />
      <span><b className="wk-num">{index + 1}</b> {item.name}</span>
    </button>)}
  </div>;
}

function IslandInspector({ island, index, total, taken, onChange, onRemove, onDuplicate, uid }: {
  island: Island; index: number; total: number; taken: string[]; uid: string;
  onChange: (patch: Partial<Island>) => void; onRemove: () => void; onDuplicate: () => void;
}) {
  const [open, setOpen] = useState(0);
  const setTrial = (t: number, next: Trial) => onChange({ trials: island.trials.map((item, i) => i === t ? next : item) });
  const addTrial = (kind: TrialKind) => {
    if (island.trials.length >= 9) return;
    const id = uniqueId(`${kind}-${island.trials.length + 1}`, island.trials.map(item => item.id));
    onChange({ trials: [...island.trials, placeholderTrial(kind, id, `${KIND_LABEL[kind]}-Prüfung`, 'Beschreibung für das Publikum.', DEFAULT_TIME_SEC[kind])] });
    setOpen(island.trials.length);
  };
  const moveTrial = (t: number, direction: -1 | 1) => {
    const target = t + direction;
    if (target < 0 || target >= island.trials.length) return;
    const trials = [...island.trials];
    [trials[t], trials[target]] = [trials[target], trials[t]];
    onChange({ trials }); setOpen(target);
  };
  return <Panel variant="header" title={`Insel ${index + 1} von ${total}${index === total - 1 ? ' · Finale' : ''}`} icon="map" className="creator__inspector">
    <div className="creator__grid">
      <Field label="Name"><TextInput value={island.name} maxLength={40} onChange={event => onChange({ name: event.target.value })} data-testid="creator-island-name" /></Field>
      <Field label="ID" hint={taken.includes(island.id) ? 'Bereits vergeben' : undefined}><TextInput value={island.id} maxLength={48} onChange={event => onChange({ id: event.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '') })} /></Field>
      <Field label="Reich"><Select value={island.realm} onChange={event => { const realm = realmSchema.parse(event.target.value); onChange({ realm, accent: REALM_ACCENT[realm] }); }}>
        {realmSchema.options.map(realm => <option key={realm} value={realm}>{REALM_LABEL[realm]}</option>)}</Select></Field>
      <Field label="Truhe (Belohnung)"><Select value={island.chest} onChange={event => onChange({ chest: chestSchema.parse(event.target.value) as Chest })}>
        {chestSchema.options.map(chest => <option key={chest} value={chest}>{CHEST_LABEL[chest]}</option>)}</Select></Field>
      <Field label="Punkte"><TextInput inputMode="numeric" value={String(island.points)} onChange={event => onChange({ points: clamp(Math.round(num(event.target.value, island.points)), 1, 1000) })} /></Field>
      <label className="desk-color">Aura <input type="color" value={island.accent ?? REALM_ACCENT[island.realm]} onChange={event => onChange({ accent: event.target.value })} /></label>
      <label className="desk-slider creator__hue"><span>Farbton</span><input className="wk-range" type="range" min={-180} max={180} step={5} value={island.hue ?? 0} onChange={event => onChange({ hue: event.target.valueAsNumber || undefined })} /><b className="wk-num">{island.hue ?? 0}°</b></label>
    </div>
    <Field label="Sage (Einblendung bei der Inselvorstellung)"><TextArea rows={2} maxLength={280} value={island.lore ?? ''} onChange={event => onChange({ lore: event.target.value || undefined })} /></Field>
    <div className="admin-row">
      <Button size="s" onClick={onDuplicate} disabled={total >= 12}>Duplizieren</Button>
      <Button size="s" danger variant="ghost" icon="trash" onClick={onRemove}>Insel entfernen</Button>
    </div>
    <h3 className="creator__sub">Prüfungen ({island.trials.length}) · Mehrheit gewinnt die Insel</h3>
    {island.trials.map((trial, t) => <details key={`${trial.id}-${t}`} className="creator__trial" open={open === t} onToggle={event => { if ((event.target as HTMLDetailsElement).open) setOpen(t); }}>
      <summary><span className="wk-chip">{KIND_LABEL[trial.kind]}</span> {trial.title} <small className="wk-muted">{trial.timeLimitSec} s{'questions' in trial ? ` · ${trial.questions.length} Fragen` : ''}</small></summary>
      <TrialEditor trial={trial} onChange={next => setTrial(t, next)} uid={uid} />
      <div className="admin-row">
        <Button size="s" disabled={t === 0} onClick={() => moveTrial(t, -1)}>Nach vorn</Button>
        <Button size="s" disabled={t === island.trials.length - 1} onClick={() => moveTrial(t, 1)}>Nach hinten</Button>
        <Button size="s" danger variant="ghost" disabled={island.trials.length <= 1} onClick={() => onChange({ trials: island.trials.filter((_, i) => i !== t) })}>Prüfung entfernen</Button>
      </div>
    </details>)}
    <div className="admin-row creator__add-trial">
      <span className="wk-muted">Prüfung hinzufügen:</span>
      {TRIAL_KINDS.map(kind => <Button key={kind} size="s" icon="plus" disabled={island.trials.length >= 9} onClick={() => addTrial(kind)}>{KIND_LABEL[kind]}</Button>)}
    </div>
  </Panel>;
}

export function TrialEditor({ trial, onChange, uid }: { trial: Trial; onChange: (trial: Trial) => void; uid?: string }) {
  const qid = () => `eigene-${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;
  const changeKind = (kind: TrialKind) => onChange(placeholderTrial(kind, trial.id, trial.title, trial.intro, DEFAULT_TIME_SEC[kind]));
  if (trial.kind === 'custom') return <div className="creator__trial-body">
    <Field label="Art"><Select value={trial.kind} onChange={event => changeKind(event.target.value as TrialKind)}>{TRIAL_KINDS.map(kind => <option key={kind} value={kind}>{KIND_LABEL[kind]}</option>)}</Select></Field>
    <CustomTrialEditor trial={trial} onChange={onChange} uid={uid} />
  </div>;
  return <div className="creator__trial-body">
    <div className="creator__grid">
      <Field label="Art"><Select value={trial.kind} onChange={event => changeKind(event.target.value as TrialKind)}>{TRIAL_KINDS.map(kind => <option key={kind} value={kind}>{KIND_LABEL[kind]}</option>)}</Select></Field>
      <Field label="Titel"><TextInput value={trial.title} maxLength={48} onChange={event => onChange({ ...trial, title: event.target.value })} /></Field>
      <Field label={trial.kind === 'buzzer' || trial.kind === 'challenge' ? 'Zeit gesamt (s)' : 'Zeit je Frage (s)'}><TextInput inputMode="numeric" value={String(trial.timeLimitSec)} onChange={event => onChange({ ...trial, timeLimitSec: clamp(Math.round(num(event.target.value, trial.timeLimitSec)), 5, 900) })} /></Field>
      {trial.kind === 'buzzer' && <Field label="Siegpunkte (zuerst erreicht)"><TextInput inputMode="numeric" value={String(trial.target)} onChange={event => onChange({ ...trial, target: clamp(Math.round(num(event.target.value, trial.target)), 1, 10) })} /></Field>}
    </div>
    <Field label="Einleitung"><TextArea rows={2} maxLength={420} value={trial.intro} onChange={event => onChange({ ...trial, intro: event.target.value })} /></Field>
    {trial.kind === 'challenge' && <Field label="Aufgabe (Spielleitung bewertet)"><TextArea rows={2} maxLength={240} value={trial.goal} onChange={event => onChange({ ...trial, goal: event.target.value })} /></Field>}
    {trial.kind === 'quiz' && <QuestionList items={trial.questions} max={10} onChange={questions => onChange({ ...trial, questions })}
      blank={(): Extract<Trial, { kind: 'quiz' }>['questions'][number] => ({ id: qid(), prompt: '', options: ['', '', ''], correct: 0 })}
      render={(question, set) => <>
        <TextInput value={question.prompt} maxLength={240} placeholder="Frage" onChange={event => set({ ...question, prompt: event.target.value })} aria-label="Frage" />
        <div className="creator__options">{question.options.map((option, o) => <label key={o} className={cx(question.correct === o && 'is-correct')}>
          <input type="radio" checked={question.correct === o} onChange={() => set({ ...question, correct: o })} aria-label={`Antwort ${o + 1} ist richtig`} />
          <TextInput value={option} maxLength={90} placeholder={`Antwort ${o + 1}`} onChange={event => set({ ...question, options: question.options.map((item, i) => i === o ? event.target.value : item) })} />
        </label>)}
          {question.options.length < 4 && <Button size="s" variant="ghost" onClick={() => set({ ...question, options: [...question.options, ''] })}>+ Antwort</Button>}
          {question.options.length > 2 && <Button size="s" variant="ghost" onClick={() => set({ ...question, options: question.options.slice(0, -1), correct: Math.min(question.correct, question.options.length - 2) })}>− Antwort</Button>}
        </div>
        <TextInput value={question.explanation ?? ''} maxLength={240} placeholder="Erklärung zur Auflösung (optional)" onChange={event => set({ ...question, explanation: event.target.value || undefined })} />
      </>} />}
    {trial.kind === 'estimate' && <QuestionList items={trial.questions} max={5} onChange={questions => onChange({ ...trial, questions })}
      blank={() => ({ id: qid(), prompt: '', answer: 0, min: 0, max: 100 })}
      render={(question, set) => <>
        <TextInput value={question.prompt} maxLength={240} placeholder="Schätzfrage" onChange={event => set({ ...question, prompt: event.target.value })} aria-label="Frage" />
        <div className="creator__grid creator__grid--4">
          <Field label="Lösung"><TextInput inputMode="decimal" value={String(question.answer)} onChange={event => set({ ...question, answer: num(event.target.value, question.answer) })} /></Field>
          <Field label="Einheit"><TextInput value={question.unit ?? ''} maxLength={16} onChange={event => set({ ...question, unit: event.target.value || undefined })} /></Field>
          <Field label="Min"><TextInput inputMode="decimal" value={String(question.min ?? '')} onChange={event => set({ ...question, min: event.target.value === '' ? undefined : num(event.target.value, 0) })} /></Field>
          <Field label="Max"><TextInput inputMode="decimal" value={String(question.max ?? '')} onChange={event => set({ ...question, max: event.target.value === '' ? undefined : num(event.target.value, 0) })} /></Field>
        </div>
      </>} />}
    {trial.kind === 'buzzer' && <QuestionList items={trial.questions} max={15} onChange={questions => onChange({ ...trial, questions })}
      blank={() => ({ id: qid(), prompt: '', answer: '' })}
      render={(question, set) => <>
        <TextInput value={question.prompt} maxLength={240} placeholder="Frage" onChange={event => set({ ...question, prompt: event.target.value })} aria-label="Frage" />
        <TextInput value={question.answer} maxLength={160} placeholder="Lösung (nur für die Regie sichtbar)" onChange={event => set({ ...question, answer: event.target.value })} />
      </>} />}
    {trial.kind === 'vote' && <QuestionList items={trial.questions} max={10} onChange={questions => onChange({ ...trial, questions })}
      blank={() => ({ id: qid(), prompt: '', options: ['', ''] })}
      render={(question, set) => <>
        <TextInput value={question.prompt} maxLength={240} placeholder="Abstimmungsfrage" onChange={event => set({ ...question, prompt: event.target.value })} aria-label="Frage" />
        <div className="creator__options">{question.options.map((option, o) => <TextInput key={o} value={option} maxLength={90} placeholder={`Option ${o + 1}`}
          onChange={event => set({ ...question, options: question.options.map((item, i) => i === o ? event.target.value : item) })} />)}
          {question.options.length < 4 && <Button size="s" variant="ghost" onClick={() => set({ ...question, options: [...question.options, ''] })}>+ Option</Button>}
          {question.options.length > 2 && <Button size="s" variant="ghost" onClick={() => set({ ...question, options: question.options.slice(0, -1) })}>− Option</Button>}
        </div>
      </>} />}
  </div>;
}

/** Eigenes Spiel einer Insel: Auswahl aus der Bibliothek (Kopie), inselspezifische Anpassungen, Vorschau. */
function CustomTrialEditor({ trial, onChange, uid }: { trial: Extract<Trial, { kind: 'custom' }>; onChange: (trial: Trial) => void; uid?: string }) {
  const library = useGameLibrary(uid ?? '');
  const entries = uid ? library.entries.filter(entry => !entry.archived) : gameTemplates.map(game => ({ game, origin: 'template' as const, archived: false }));
  const source = entries.find(entry => entry.game.id === trial.gameRef);
  const outdated = !!source && JSON.stringify(source.game) !== JSON.stringify(trial.game);
  const game = trial.game;
  const setGame = (next: typeof game) => onChange({ ...trial, game: next });
  return <>
    <div className="creator__grid">
      <Field label="Spiel aus der Bibliothek"><Select value={trial.gameRef ?? ''} data-testid="custom-game-select" onChange={event => {
        const picked = entries.find(entry => entry.game.id === event.target.value);
        if (picked) onChange(customTrial(picked.game, trial.id));
      }}>
        {!source && <option value={trial.gameRef ?? ''}>{game.name} (nur in dieser Show)</option>}
        {entries.map(entry => <option key={entry.game.id} value={entry.game.id}>{entry.game.name}{entry.origin === 'own' ? ' · eigenes' : ''}</option>)}
      </Select></Field>
      <Field label="Titel auf dieser Insel"><TextInput value={trial.title} maxLength={48} onChange={event => onChange({ ...trial, title: event.target.value })} /></Field>
      {['rounds', 'bestOf', 'alternating', 'simultaneous'].includes(game.flow.model) && <Field label="Runden (nur hier)"><TextInput inputMode="numeric" value={String(game.flow.rounds)}
        onChange={event => setGame({ ...game, flow: { ...game.flow, rounds: clamp(Math.round(num(event.target.value, game.flow.rounds)), 1, 99) } })} /></Field>}
      {game.timer.mode !== 'none' && game.timer.mode !== 'stopwatch' && <Field label="Zeitlimit s (nur hier)"><TextInput inputMode="numeric" value={String(game.timer.seconds)}
        onChange={event => { const seconds = clamp(Math.round(num(event.target.value, game.timer.seconds)), 5, 5400); onChange({ ...trial, timeLimitSec: Math.min(900, seconds), game: { ...game, timer: { ...game.timer, seconds } } }); }} /></Field>}
    </div>
    <p className="wk-muted">Die Insel speichert eine eigene Kopie des Spiels. Änderungen in der Bibliothek wirken erst nach „Neu laden“ – laufende Shows bleiben unberührt. Die Belohnung sind die Inselpunkte.</p>
    {outdated && <Button size="s" icon="refresh" onClick={() => onChange(customTrial(source!.game, trial.id))}>Aus Bibliothek neu laden (Änderungen vorhanden)</Button>}
    <GamePreview game={game} />
    <a className="admin-link" href="#spiele">Spiel im Spiele-Studio bearbeiten oder neu anlegen →</a>
  </>;
}

function QuestionList<Q extends { id: string }>({ items, max, onChange, blank, render }: {
  items: Q[]; max: number; onChange: (items: Q[]) => void; blank: () => Q; render: (item: Q, set: (item: Q) => void) => React.ReactNode;
}) {
  return <ol className="creator__questions">
    {items.map((item, index) => <li key={item.id + index} className={cx(item.id.startsWith(PLACEHOLDER_PREFIX) && 'is-placeholder')}>
      {item.id.startsWith(PLACEHOLDER_PREFIX) && <span className="wk-chip">Platzhalter</span>}
      {render(item, next => onChange(items.map((other, i) => i === index ? next : other)))}
      <Button size="s" variant="ghost" disabled={items.length <= 1} onClick={() => onChange(items.filter((_, i) => i !== index))}>Frage entfernen</Button>
    </li>)}
    {items.length < max && <li><Button size="s" icon="plus" onClick={() => onChange([...items, blank()])}>Frage hinzufügen</Button></li>}
  </ol>;
}

function Generator({ project, uid, onGenerate, onFill }: {
  project: Project; uid: string; onGenerate: (project: Project) => void;
  onFill: (topics: CategoryId[], includeOwn: boolean, entries: ReturnType<typeof useHostQuestions>['entries'], only?: number) => void;
}) {
  const { toast, confirm } = useUi();
  const { entries } = useHostQuestions(uid);
  const [options, setOptions] = useState<WorldOptions>({ ...defaultWorldOptions, seed: 2026 });
  const [topics, setTopics] = useState<CategoryId[]>([]);
  const [own, setOwn] = useState(false);
  const generate = async () => {
    if (!await confirm({ title: 'Neue Welt erzeugen?', body: 'Alle Inseln des Entwurfs werden ersetzt. Teams, Regeln und Joker bleiben. Rückgängig ist möglich.', confirm: 'Erzeugen' })) return;
    const pool = entries.filter(entry => entry.question.status === 'active' && (own || entry.verified)).map(entry => entry.question);
    try {
      const result = generateWorld(project, options, pool, verification, { categories: topics.length ? topics : undefined, includeUnverified: own, usedIds: readUsed(uid) });
      onGenerate(result.project);
      toast(`Welt „${options.seed}“: ${result.project.islands.length} Inseln, ${result.filled} Fragen aus der Datenbank${result.placeholders ? `, ${result.placeholders} Platzhalter` : ''}.`, result.placeholders ? 'error' : 'ok');
    } catch (error) { toast(error instanceof Error ? error.message : 'Erzeugen fehlgeschlagen.', 'error'); }
  };
  const set = <K extends keyof WorldOptions>(key: K, value: WorldOptions[K]) => setOptions({ ...options, [key]: value });
  const toggleKind = (kind: TrialKind) => set('kinds', options.kinds.includes(kind) ? options.kinds.filter(item => item !== kind) : [...options.kinds, kind]);
  return <details className="creator__generator">
    <summary><Icon name="star" size={16} /> Weltengenerator &amp; Fragen</summary>
    <div className="creator__grid creator__grid--gen">
      <Field label="Seed (gleicher Seed = gleiche Welt)"><div className="admin-row">
        <TextInput inputMode="numeric" value={String(options.seed)} onChange={event => set('seed', Math.abs(Math.round(num(event.target.value, 1))) % 2147483647 || 1)} data-testid="creator-seed" />
        <Button size="s" icon="refresh" onClick={() => set('seed', 1 + Math.floor(Math.random() * 999999))} aria-label="Zufälliger Seed">Würfeln</Button>
      </div></Field>
      <Field label={`Inseln: ${options.islands}`}><input className="wk-range" type="range" min={2} max={12} value={options.islands} onChange={event => set('islands', event.target.valueAsNumber)} /></Field>
      <Field label={`Prüfungen je Insel: ${options.trials[0]}–${options.trials[1]}`}><div className="admin-row">
        <input className="wk-range" type="range" min={1} max={5} value={options.trials[0]} onChange={event => set('trials', [event.target.valueAsNumber, Math.max(event.target.valueAsNumber, options.trials[1])])} aria-label="Mindestens" />
        <input className="wk-range" type="range" min={1} max={5} value={options.trials[1]} onChange={event => set('trials', [Math.min(options.trials[0], event.target.valueAsNumber), event.target.valueAsNumber])} aria-label="Höchstens" />
      </div></Field>
      <Field label="Anordnung"><Select value={options.layout} onChange={event => set('layout', event.target.value as Layout)}>
        <option value="wave">Welle</option><option value="arc">Bogen</option><option value="scatter">Verstreut</option></Select></Field>
      <Field label="Punkte"><Select value={options.points} onChange={event => set('points', event.target.value as PointCurve)}>
        <option value="linear">1, 2, 3 …</option><option value="tens">10, 20, 30 …</option><option value="steep">steigend (1, 2, 3, 4, 7 …)</option></Select></Field>
      <Field label={`Zeitfaktor: ${options.timeScale.toFixed(1)}×`}><input className="wk-range" type="range" min={0.5} max={2} step={0.1} value={options.timeScale} onChange={event => set('timeScale', event.target.valueAsNumber)} /></Field>
    </div>
    <div className="bank-filler__topics" role="group" aria-label="Prüfungsarten">
      {TRIAL_KINDS.map(kind => <button key={kind} type="button" className={cx('bank-filler__topic', options.kinds.includes(kind) && 'is-active')} aria-pressed={options.kinds.includes(kind)} onClick={() => toggleKind(kind)}>{KIND_LABEL[kind]}</button>)}
    </div>
    <Check label="Letzte Insel als Zitadelle (Finale)" checked={options.citadelFinale} onChange={event => set('citadelFinale', event.target.checked)} />
    <p className="wk-muted">Punktevorschau: {pointsFor(options.points, options.islands).join(' · ')}</p>
    <p className="wk-eyebrow">Themen der Fragen (leer = alle)</p>
    <div className="bank-filler__topics" role="group" aria-label="Themen">
      {(Object.keys(CATEGORIES) as CategoryId[]).map(id => <button key={id} type="button" className={cx('bank-filler__topic', topics.includes(id) && 'is-active')} aria-pressed={topics.includes(id)}
        onClick={() => setTopics(topics.includes(id) ? topics.filter(item => item !== id) : [...topics, id])}>{CATEGORIES[id]}</button>)}
    </div>
    <Check label="Auch eigene (nicht automatisch geprüfte) Fragen verwenden" checked={own} onChange={event => setOwn(event.target.checked)} />
    <div className="admin-row">
      <Button variant="ember" icon="star" disabled={!options.kinds.length} onClick={() => void generate()} data-testid="creator-generate">Welt erzeugen</Button>
      <Button icon="refresh" onClick={() => onFill(topics, own, entries)}>Alle Fragen neu ziehen</Button>
    </div>
  </details>;
}

function RulesBlock({ project, onChange }: { project: Project; onChange: (rules: Project['rules']) => void }) {
  const rules = project.rules;
  const numberField = (label: string, key: 'timeBonusSec' | 'countdownSec' | 'maxTiebreaks', low: number, high: number) =>
    <Field label={label}><TextInput inputMode="numeric" value={String(rules[key])} onChange={event => onChange({ ...rules, [key]: clamp(Math.round(num(event.target.value, rules[key])), low, high) })} /></Field>;
  return <details className="creator__rules">
    <summary>Spielmechanik &amp; Siegbedingungen</summary>
    <p className="wk-muted">Eine Insel gewinnt, wer die meisten Prüfungen der Insel gewinnt; Gesamtsieg nach Inselpunkten.</p>
    <div className="creator__grid">
      <Check label="Vorzeitige Eroberung bei sicherer Mehrheit" checked={rules.earlyCapture} onChange={event => onChange({ ...rules, earlyCapture: event.target.checked })} />
      <Check label="Doppelkrone auch im Finale" checked={rules.doubleOnFinal} onChange={event => onChange({ ...rules, doubleOnFinal: event.target.checked })} />
      <Check label="Spätbeitritt erlauben" checked={rules.lateJoin} onChange={event => onChange({ ...rules, lateJoin: event.target.checked })} />
      <Field label="Gesamtgleichstand"><Select value={rules.overallTie} onChange={event => onChange({ ...rules, overallTie: event.target.value === 'draw' ? 'draw' : 'decider' })}>
        <option value="decider">Entscheidungsprüfung</option><option value="draw">Geteilte Krone</option></Select></Field>
      {numberField('Zeitkristall-Bonus (s)', 'timeBonusSec', 5, 120)}
      {numberField('Countdown vor Fragen (s)', 'countdownSec', 0, 10)}
      {numberField('Höchstzahl Stechen', 'maxTiebreaks', 0, 9)}
    </div>
  </details>;
}
