// Spiele-Studio: Bibliothek eigener Spiele + Erstellungsassistent mit Live-Vorschau (TV-Karte, Smartphone, Prüfung).
// Ohne Programmierung: Schritt für Schritt von „Was ist das Spiel?“ bis „Wie wird es inszeniert?“.
import { useMemo, useRef, useState, type ReactNode } from 'react';
import type { User } from 'firebase/auth';
import {
  FINAL_RULE_LABEL, FLOW_LABEL, GAME_CATEGORIES, GAME_ICONS, JOKER_IDS, PHONE_FEATURES, SCORING_LABEL, TIEBREAK_LABEL, TIMER_LABEL, TV_VIEW_LABEL, WINNER_LABEL,
  customGameSchema, type CustomGame, type GameCategory, type JokerId,
} from '../../packages/contracts/index.js';
import { gameTemplates } from '../../packages/content/games/templates.js';
import { explainError } from '../../packages/net/firebase.js';
import { Button, Check, Field, GameIcon, Icon, Pips, Select, TextArea, TextInput, cx, useUi, type Style } from '../../packages/ui/index.js';
import { exportGames, gameId, parseGames, templateIds, useGameLibrary, type LibraryEntry } from './games.js';

const JOKER_NAME: Record<JokerId, string> = { time: 'Zeitkristall', oracle: 'Orakel', second: 'Zweite Chance', double: 'Doppelkrone' };
const JOKER_AUTO: Record<JokerId, string> = {
  time: 'Verlängert den laufenden Timer automatisch.', oracle: 'Hinweis der Spielleitung (immer manuell).',
  second: 'Ergebnis annullieren und Spiel wiederholen.', double: 'Inselpunkte verdoppeln (vor der Insel).',
};
const STEPS = ['Grundlagen', 'Ablauf', 'Zeit', 'Wertung & Sieg', 'Stechen & Joker', 'TV, Smartphone & Show'] as const;

function download(name: string, content: string) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([content], { type: 'application/json' })); link.download = name; link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
const blankGame = (id: string): CustomGame => customGameSchema.parse({
  ...structuredClone(gameTemplates.find(game => game.id === 'freies-spiel')!), id, name: 'Neues Spiel', subtitle: '', description: 'Kurze Beschreibung des Spiels für Publikum und Teams.', hostNotes: '',
});

export function GameStudio({ user }: { user: User }) {
  const { toast, confirm } = useUi();
  const { entries, save, drop } = useGameLibrary(user.uid);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<GameCategory | ''>('');
  const [archived, setArchived] = useState(false);
  const [draft, setDraft] = useState<CustomGame | null>(null);
  const [isNew, setIsNew] = useState(false);
  const importRef = useRef<HTMLInputElement>(null);
  const taken = entries.map(entry => entry.game.id);
  const list = entries.filter(entry => (archived || !entry.archived) && (!category || entry.game.category === category)
    && (!search || `${entry.game.name} ${entry.game.subtitle ?? ''} ${entry.game.description}`.toLowerCase().includes(search.toLowerCase())))
    .sort((a, b) => Number(a.origin === 'template') - Number(b.origin === 'template') || a.game.name.localeCompare(b.game.name, 'de'));

  const store = async (game: CustomGame, archive = false, message = 'Gespeichert.') => {
    try { await save(game, archive); toast(message, 'ok'); return true; } catch (error) { toast(explainError(error), 'error'); return false; }
  };
  const duplicate = (entry: LibraryEntry) => {
    const id = gameId(`${entry.game.name} Kopie`, taken);
    setDraft({ ...structuredClone(entry.game), id, name: `${entry.game.name} (Kopie)`.slice(0, 48) }); setIsNew(true);
  };
  const importFile = async (file: File) => {
    const { games, error } = parseGames(await file.text());
    if (!games.length) { toast(error ?? 'Keine Spiele gefunden.', 'error'); return; }
    if (!await confirm({ title: `${games.length} Spiel(e) importieren?`, body: games.map(game => game.name).join(', ') + '. Gleichnamige IDs werden überschrieben.', confirm: 'Importieren' })) return;
    for (const game of games) await save(game).catch(() => undefined);
    toast(`${games.length} Spiel(e) importiert.`, 'ok');
  };

  return <div className="gs">
    <header className="qm__head">
      <div><p className="wk-eyebrow">Spiele-Studio</p><h2 className="wk-display">Eigene Spiele</h2>
        <p className="wk-muted">Beliebige Spiele – Konsole, Brettspiel, Bewegung, Kreatives – mit Regie, Zeit, Wertung und Inszenierung von WOLKENKRONE.</p></div>
      <div className="admin-row">
        <Button variant="ember" icon="plus" onClick={() => { setDraft(blankGame(gameId('neues-spiel', taken))); setIsNew(true); }} data-testid="game-new">Neues Spiel</Button>
        <Button icon="scroll" onClick={() => importRef.current?.click()}>Importieren</Button>
        <input ref={importRef} type="file" accept="application/json,.json" hidden onChange={event => { const file = event.target.files?.[0]; if (file) void importFile(file); event.target.value = ''; }} />
        <Button variant="ghost" icon="save" onClick={() => download('wolkenkrone-spiele.json', exportGames(entries.filter(entry => entry.origin === 'own').map(entry => entry.game)))}>Eigene exportieren</Button>
      </div>
    </header>
    <div className="gs__body">
      <section className="gs__library" aria-label="Spielebibliothek">
        <div className="gs__filters">
          <TextInput value={search} onChange={event => setSearch(event.target.value)} placeholder="Spiele suchen …" aria-label="Spiele suchen" />
          <Select value={category} onChange={event => setCategory(event.target.value as GameCategory | '')} aria-label="Kategorie">
            <option value="">Alle Kategorien</option>{Object.entries(GAME_CATEGORIES).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </Select>
          <Check toggle label="Archivierte" checked={archived} onChange={event => setArchived(event.target.checked)} />
        </div>
        <ul className="gs__list">
          {list.map(entry => <li key={entry.game.id} className={cx('gs__card', entry.archived && 'is-archived', draft?.id === entry.game.id && 'is-active')} style={{ '--game': entry.game.color } as Style}>
            <GameIcon name={entry.game.icon} size={42} />
            <div className="gs__card-text">
              <b>{entry.game.name}</b>
              <small>{GAME_CATEGORIES[entry.game.category]} · {entry.game.durationMin} min · {FLOW_LABEL[entry.game.flow.model]}</small>
              <span className={cx('qm__badge', entry.origin === 'own' ? 'is-own' : 'is-ok')}>{entry.origin === 'own' ? (templateIds.has(entry.game.id) ? 'Eigene Fassung' : 'Eigenes Spiel') : 'Vorlage'}</span>
            </div>
            <div className="gs__card-actions">
              <Button size="s" onClick={() => { setDraft(structuredClone(entry.game)); setIsNew(entry.origin === 'template'); }} data-testid={`game-edit-${entry.game.id}`}>Bearbeiten</Button>
              <Button size="s" variant="ghost" onClick={() => duplicate(entry)}>Duplizieren</Button>
              <Button size="s" variant="ghost" onClick={() => download(`${entry.game.id}.game.json`, exportGames([entry.game]))}>Export</Button>
              {entry.origin === 'own' && <Button size="s" variant="ghost" onClick={() => void store(entry.game, !entry.archived, entry.archived ? 'Wiederhergestellt.' : 'Archiviert.')}>{entry.archived ? 'Zurückholen' : 'Archivieren'}</Button>}
              {entry.origin === 'own' && <Button size="s" variant="ghost" danger onClick={() => void confirm({ title: `„${entry.game.name}“ löschen?`, body: 'Bereits zugewiesene Inseln behalten ihre Kopie des Spiels.', confirm: 'Löschen', danger: true })
                .then(ok => { if (ok) void drop(entry.game.id).then(() => toast('Gelöscht.', 'ok')).catch(error => toast(explainError(error), 'error')); })}>Löschen</Button>}
            </div>
          </li>)}
          {!list.length && <li className="qm__empty wk-muted">Keine Spiele gefunden.</li>}
        </ul>
      </section>
      <section className="gs__editor">
        {draft ? <GameWizard key={`${draft.id}-${isNew}`} initial={draft} isNew={isNew} taken={taken}
          onCancel={() => setDraft(null)}
          onSave={async game => { if (await store(game)) { setDraft(game); setIsNew(false); } }} />
          : <div className="qm__placeholder"><GameIcon name="dice-fire" size={64} /><p>Wähle links ein Spiel oder eine Vorlage – oder lege ein neues Spiel an.</p>
            <p className="wk-muted">Spiele aus der Bibliothek weist du im Insel-Studio einer Insel zu (Prüfung „Eigenes Spiel“). Jede Insel erhält eine eigene Kopie mit eigenen Belohnungspunkten.</p></div>}
      </section>
    </div>
  </div>;
}

function GameWizard({ initial, isNew, taken, onSave, onCancel }: { initial: CustomGame; isNew: boolean; taken: string[]; onSave: (game: CustomGame) => Promise<void>; onCancel: () => void }) {
  const [game, setGame] = useState<CustomGame>(initial);
  const [step, setStep] = useState(0);
  const parsed = useMemo(() => customGameSchema.safeParse(game), [game]);
  const issues = parsed.success ? [] : parsed.error.issues.map(issue => `${issue.path.join(' › ') || 'Spiel'}: ${issue.message}`);
  const set = <K extends keyof CustomGame>(key: K, value: CustomGame[K]) => setGame({ ...game, [key]: value });
  const patch = <K extends 'flow' | 'timer' | 'scoring' | 'winner' | 'tiebreak' | 'jokers' | 'phone' | 'tv' | 'av' | 'teams'>(key: K, value: Partial<CustomGame[K]>) => setGame({ ...game, [key]: { ...game[key], ...value } });
  const num = (value: string, fallback: number, low: number, high: number) => { const n = Math.round(Number(value)); return Number.isFinite(n) ? Math.min(high, Math.max(low, n)) : fallback; };
  const idTaken = isNew && taken.includes(game.id) && !templateIds.has(game.id);

  const page: Record<number, ReactNode> = {
    0: <>
      <div className="creator__grid">
        <Field label="Spielname"><TextInput value={game.name} maxLength={48} onChange={event => {
          const name = event.target.value;
          // Neue Spiele: ID folgt dem Namen (bis sie von Hand geändert wird).
          setGame(isNew && game.id === gameId(game.name, taken.filter(id => id !== game.id)) ? { ...game, name, id: gameId(name, taken.filter(id => id !== game.id)) } : { ...game, name });
        }} data-testid="game-name" /></Field>
        <Field label="Untertitel"><TextInput value={game.subtitle ?? ''} maxLength={80} onChange={event => set('subtitle', event.target.value || undefined)} /></Field>
        <Field label="Kategorie"><Select value={game.category} onChange={event => set('category', event.target.value as GameCategory)}>{Object.entries(GAME_CATEGORIES).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</Select></Field>
        <Field label="ID (Bibliothek)" hint={idTaken ? 'Bereits vergeben – wird überschrieben' : undefined}><TextInput value={game.id} maxLength={48} onChange={event => set('id', event.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))} /></Field>
      </div>
      <Field label="Spielbeschreibung (TV, Smartphones)"><TextArea rows={2} maxLength={400} value={game.description} onChange={event => set('description', event.target.value)} /></Field>
      <Field label="Ausführliche Regeln"><TextArea rows={4} maxLength={1500} value={game.rules} onChange={event => set('rules', event.target.value)} /></Field>
      <Field label="Kurzanleitung für Spieler"><TextInput value={game.quickHelp} maxLength={200} onChange={event => set('quickHelp', event.target.value)} /></Field>
      <Field label="Geheime Hinweise für die Regie (nie auf TV/Smartphone)"><TextArea rows={2} maxLength={600} value={game.hostNotes} onChange={event => set('hostNotes', event.target.value)} /></Field>
      <div className="creator__grid">
        <Field label="Dauer (min)"><TextInput inputMode="numeric" value={String(game.durationMin)} onChange={event => set('durationMin', num(event.target.value, game.durationMin, 1, 240))} /></Field>
        <Field label={`Schwierigkeit: ${game.difficulty}`}><input className="wk-range" type="range" min={1} max={5} value={game.difficulty} onChange={event => set('difficulty', event.target.valueAsNumber)} /></Field>
        <Field label="Teams min/max"><div className="admin-row">
          <TextInput inputMode="numeric" value={String(game.teams.min)} onChange={event => patch('teams', { min: num(event.target.value, 2, 2, 4) })} aria-label="Teams mindestens" />
          <TextInput inputMode="numeric" value={String(game.teams.max)} onChange={event => patch('teams', { max: num(event.target.value, 4, 2, 4) })} aria-label="Teams höchstens" />
        </div></Field>
        <Field label="Beteiligte Spieler"><TextInput value={game.players ?? ''} maxLength={60} placeholder="z. B. 1 pro Team" onChange={event => set('players', event.target.value || undefined)} /></Field>
      </div>
      <Field label="Benötigte Materialien (mit Komma trennen)"><TextInput value={game.materials.join(', ')} onChange={event => set('materials', event.target.value.split(',').map(item => item.trim()).filter(Boolean).slice(0, 12))} /></Field>
      <p className="wk-eyebrow">Spielsymbol, Farben, Hintergrund</p>
      <div className="gs__icons" role="radiogroup" aria-label="Spielsymbol">
        {GAME_ICONS.map(icon => <button key={icon} type="button" role="radio" aria-checked={game.icon === icon} className={cx('team-designer__pick', game.icon === icon && 'is-active')} onClick={() => set('icon', icon)} title={icon}><GameIcon name={icon} size={30} /></button>)}
      </div>
      <div className="admin-row">
        <label className="desk-color">Farbe <input type="color" value={game.color} onChange={event => set('color', event.target.value)} /></label>
        <label className="desk-color">Akzent <input type="color" value={game.accent ?? '#f6d98f'} onChange={event => set('accent', event.target.value)} /></label>
        <Field label="Hintergrund"><Select value={game.backdrop} onChange={event => set('backdrop', event.target.value as CustomGame['backdrop'])}>
          <option value="island">Thema der Insel</option><option value="forest">Wald</option><option value="desert">Wüste</option><option value="sakura">Kirschblüten</option>
          <option value="asgard">Eis</option><option value="xibalba">Dschungel</option><option value="olympus">Götterberg</option><option value="citadel">Zitadelle</option></Select></Field>
      </div>
    </>,
    1: <>
      <div className="gs__choices">{Object.entries(FLOW_LABEL).map(([id, label]) => <button key={id} type="button" className={cx('bank-filler__topic', game.flow.model === id && 'is-active')} aria-pressed={game.flow.model === id} onClick={() => patch('flow', { model: id as CustomGame['flow']['model'] })}>{label}</button>)}</div>
      <div className="creator__grid">
        {['rounds', 'bestOf', 'alternating', 'simultaneous'].includes(game.flow.model) && <Field label={game.flow.model === 'bestOf' ? 'Best of (Runden)' : 'Rundenzahl'}><TextInput inputMode="numeric" value={String(game.flow.rounds)} onChange={event => patch('flow', { rounds: num(event.target.value, 3, 1, 99) })} data-testid="game-rounds" /></Field>}
        {(game.flow.model === 'target' || game.winner.rule === 'target') && <Field label="Zielwert"><TextInput inputMode="numeric" value={String(game.flow.target ?? '')} onChange={event => patch('flow', { target: num(event.target.value, 10, 1, 100000) })} /></Field>}
        {game.flow.model === 'event' && <Field label="Ereignis"><TextInput value={game.flow.event ?? ''} maxLength={80} placeholder="z. B. bis der Turm einstürzt" onChange={event => patch('flow', { event: event.target.value || undefined })} /></Field>}
      </div>
      <Check label="Spiel automatisch auswerten, sobald das Ende erreicht ist (sonst bestätigt die Regie)" checked={game.flow.autoFinish} onChange={event => patch('flow', { autoFinish: event.target.checked })} />
      <p className="wk-muted">{flowHelp(game)}</p>
    </>,
    2: <>
      <div className="gs__choices">{Object.entries(TIMER_LABEL).map(([id, label]) => <button key={id} type="button" className={cx('bank-filler__topic', game.timer.mode === id && 'is-active')} aria-pressed={game.timer.mode === id} onClick={() => patch('timer', { mode: id as CustomGame['timer']['mode'] })}>{label}</button>)}</div>
      {game.timer.mode !== 'none' && <div className="creator__grid">
        {game.timer.mode !== 'stopwatch' && <Field label="Zeitlimit (Sekunden)"><TextInput inputMode="numeric" value={String(game.timer.seconds)} onChange={event => patch('timer', { seconds: num(event.target.value, 60, 5, 5400) })} /></Field>}
        <Field label="Vorbereitung (Sekunden)"><TextInput inputMode="numeric" value={String(game.timer.prepSec)} onChange={event => patch('timer', { prepSec: num(event.target.value, 3, 0, 120) })} /></Field>
        <Field label="Warnungen bei (s, Komma)"><TextInput value={game.timer.warnAtSec.join(', ')} onChange={event => patch('timer', { warnAtSec: event.target.value.split(',').map(item => Math.round(Number(item))).filter(item => item > 0 && item <= 600).slice(0, 4) })} /></Field>
      </div>}
      {game.timer.mode !== 'none' && game.timer.mode !== 'stopwatch' && <Check label="Bei Zeitablauf Runde automatisch beenden" checked={game.timer.autoEnd} onChange={event => patch('timer', { autoEnd: event.target.checked })} />}
      <p className="wk-muted">Die Regie kann den Timer jederzeit anhalten, fortsetzen und um ±30 s korrigieren. Der Timer ist mit der synchronisierten Serverzeit gekoppelt (TV, Smartphones, Regie).</p>
    </>,
    3: <>
      <p className="wk-eyebrow">Interner Spielstand</p>
      <div className="gs__choices">{Object.entries(SCORING_LABEL).map(([id, label]) => <button key={id} type="button" className={cx('bank-filler__topic', game.scoring.mode === id && 'is-active')} aria-pressed={game.scoring.mode === id} onClick={() => patch('scoring', { mode: id as CustomGame['scoring']['mode'] })}>{label}</button>)}</div>
      {game.scoring.mode !== 'none' && <div className="creator__grid">
        <Field label="Einheit"><TextInput value={game.scoring.unit} maxLength={16} placeholder="Punkte, Sekunden, Fehler, Platz" onChange={event => patch('scoring', { unit: event.target.value || 'Punkte' })} /></Field>
        <Field label="Schnellknöpfe (Komma)"><TextInput value={game.scoring.quick.join(', ')} onChange={event => { const quick = event.target.value.split(',').map(item => Math.round(Number(item))).filter(item => item && Math.abs(item) <= 1000).slice(0, 6); if (quick.length) patch('scoring', { quick }); }} /></Field>
        {game.scoring.mode === 'perRound' && <Field label="Punkte je Rundensieg"><TextInput inputMode="numeric" value={String(game.scoring.perRound)} onChange={event => patch('scoring', { perRound: num(event.target.value, 1, 0, 1000) })} /></Field>}
      </div>}
      <Field label="Bewertungskriterien (Komma, Anzeige für Regie/TV)"><TextInput value={game.scoring.criteria.join(', ')} onChange={event => patch('scoring', { criteria: event.target.value.split(',').map(item => item.trim()).filter(Boolean).slice(0, 6) })} /></Field>
      <p className="wk-eyebrow">Gewinnerentscheidung</p>
      <div className="creator__grid">
        <Field label="Gewinnerregel"><Select value={game.winner.rule} onChange={event => patch('winner', { rule: event.target.value as CustomGame['winner']['rule'] })} data-testid="game-winner-rule">{Object.entries(WINNER_LABEL).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</Select></Field>
        <Field label="Zweitkriterium (bei Gleichstand)"><Select value={game.winner.secondary ?? ''} onChange={event => patch('winner', { secondary: (event.target.value || undefined) as CustomGame['winner']['secondary'] })}>
          <option value="">– keins –</option>{Object.entries(WINNER_LABEL).filter(([id]) => id !== 'manual' && id !== 'vote').map(([id, label]) => <option key={id} value={id}>{label}</option>)}</Select></Field>
      </div>
      <p className="gs__layers"><Icon name="info" size={16} /> Getrennt gewertet: interner Spielstand → Rundenergebnis → Spielsieg → Inseleroberung (genau einmal) → WOLKENKRONE-Punkte (Inselpunkte). Interne Punkte zählen nie direkt in die Gesamtwertung.</p>
    </>,
    4: <>
      <p className="wk-eyebrow">Stechen bei Gleichstand</p>
      <div className="gs__choices">{Object.entries(TIEBREAK_LABEL).map(([id, label]) => <button key={id} type="button" className={cx('bank-filler__topic', game.tiebreak.mode === id && 'is-active')} aria-pressed={game.tiebreak.mode === id} onClick={() => patch('tiebreak', { mode: id as CustomGame['tiebreak']['mode'] })}>{label}</button>)}</div>
      <div className="creator__grid">
        <Field label="Höchstzahl Stechen"><TextInput inputMode="numeric" value={String(game.tiebreak.max)} onChange={event => patch('tiebreak', { max: num(event.target.value, 2, 0, 5) })} /></Field>
        <Field label="Danach entscheidet"><Select value={game.tiebreak.final} onChange={event => patch('tiebreak', { final: event.target.value as CustomGame['tiebreak']['final'] })}>{Object.entries(FINAL_RULE_LABEL).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</Select></Field>
      </div>
      {game.tiebreak.mode === 'question' && <div className="creator__grid">
        <Field label="Stechfrage (TV zeigt die Frage)"><TextInput value={game.tiebreak.question?.prompt ?? ''} maxLength={200} onChange={event => patch('tiebreak', { question: { prompt: event.target.value, answer: game.tiebreak.question?.answer ?? '' } })} /></Field>
        <Field label="Lösung (nur Regie)"><TextInput value={game.tiebreak.question?.answer ?? ''} maxLength={120} onChange={event => patch('tiebreak', { question: { prompt: game.tiebreak.question?.prompt ?? '', answer: event.target.value } })} /></Field>
      </div>}
      <p className="wk-eyebrow">Joker in diesem Spiel</p>
      <table className="gs__jokers"><tbody>{JOKER_IDS.map(id => <tr key={id}>
        <th>{JOKER_NAME[id]}</th>
        <td><Select value={game.jokers[id]} onChange={event => patch('jokers', { [id]: event.target.value } as Partial<CustomGame['jokers']>)} aria-label={`${JOKER_NAME[id]} Modus`}>
          <option value="auto">Automatisch</option><option value="manual">Manuell (Regie setzt um)</option><option value="off">Gesperrt</option></Select></td>
        <td>{game.jokers[id] === 'manual' ? <TextInput value={game.jokers.instructions[id] ?? ''} maxLength={160} placeholder="Handlungsanweisung für die Regie" onChange={event => patch('jokers', { instructions: { ...game.jokers.instructions, [id]: event.target.value || undefined } })} /> : <small className="wk-muted">{game.jokers[id] === 'off' ? 'Für dieses Spiel nicht einsetzbar.' : JOKER_AUTO[id]}</small>}</td>
      </tr>)}</tbody></table>
    </>,
    5: <>
      <div className="creator__grid">
        <Field label="TV-Ansicht während des Spiels"><Select value={game.tv.view} onChange={event => patch('tv', { view: event.target.value as CustomGame['tv']['view'] })}>{Object.entries(TV_VIEW_LABEL).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</Select></Field>
        <Field label="Intro-Inszenierung"><Select value={game.av.intro} onChange={event => patch('av', { intro: event.target.value as CustomGame['av']['intro'] })}><option value="standard">Standard</option><option value="epic">Episch</option><option value="calm">Ruhig</option></Select></Field>
        <Field label="Musik im Spiel"><Select value={game.av.mood} onChange={event => patch('av', { mood: event.target.value as CustomGame['av']['mood'] })}>
          <option value="battle">Duell</option><option value="tension">Spannung</option><option value="journey">Reise</option><option value="triumph">Triumph</option><option value="lobby">Locker</option><option value="silence">Keine</option></Select></Field>
        <Field label="Siegeseffekt"><Select value={game.av.particles} onChange={event => patch('av', { particles: event.target.value as CustomGame['av']['particles'] })}><option value="confetti">Konfetti</option><option value="gold">Goldstaub</option><option value="embers">Funken</option></Select></Field>
      </div>
      <Check label="Countdown-Ticks in den letzten Sekunden" checked={game.av.countdownTicks} onChange={event => patch('av', { countdownTicks: event.target.checked })} />
      <p className="wk-eyebrow">Smartphone-Funktionen</p>
      <div className="gs__choices">{Object.entries(PHONE_FEATURES).map(([id, label]) => {
        const active = game.phone.features.includes(id as keyof typeof PHONE_FEATURES);
        return <button key={id} type="button" className={cx('bank-filler__topic', active && 'is-active')} aria-pressed={active}
          onClick={() => patch('phone', { features: active ? game.phone.features.filter(item => item !== id) : [...game.phone.features, id as keyof typeof PHONE_FEATURES] })}>{label}</button>;
      })}</div>
      <p className="wk-muted">„Externer Bildschirm“: für Konsolenspiele am selben Fernseher – WOLKENKRONE läuft im Hintergrund weiter, Musik pausiert, nach dem Zurückschalten ist der Stand sofort wieder da.</p>
    </>,
  };

  return <div className="gs__wizard">
    <div className="gs__wizard-head">
      <h3 className="wk-display">{isNew ? 'Neues Spiel' : 'Spiel bearbeiten'}: {game.name || '–'}</h3>
      <div className="admin-row">
        <Button variant="ember" icon="save" disabled={!parsed.success} onClick={() => parsed.success && void onSave(parsed.data)} data-testid="game-save">In Bibliothek speichern</Button>
        <Button variant="ghost" onClick={onCancel}>Schließen</Button>
      </div>
    </div>
    <nav className="gs__steps" aria-label="Schritte">{STEPS.map((label, index) => <button key={label} type="button" className={cx('gs__step', step === index && 'is-active')} aria-current={step === index} onClick={() => setStep(index)}><b>{index + 1}</b>{label}</button>)}</nav>
    <div className="gs__wizard-body">
      <div className="gs__form">{page[step]}
        <div className="admin-row gs__nav">
          <Button disabled={step === 0} onClick={() => setStep(step - 1)}>Zurück</Button>
          <Button disabled={step === STEPS.length - 1} onClick={() => setStep(step + 1)}>Weiter</Button>
        </div>
      </div>
      <aside className="gs__preview" aria-label="Live-Vorschau"><GamePreview game={game} issues={issues} /></aside>
    </div>
  </div>;
}

function flowHelp(game: CustomGame): string {
  switch (game.flow.model) {
    case 'single': return 'Eine Runde, danach Auswertung.';
    case 'rounds': return `${game.flow.rounds} Runden nacheinander; Rundensiege und Punkte werden gesammelt.`;
    case 'bestOf': return `Best of ${game.flow.rounds}: Wer zuerst ${Math.floor(game.flow.rounds / 2) + 1} Runden gewinnt, gewinnt das Spiel.`;
    case 'alternating': return `${game.flow.rounds} Züge, die Teams sind reihum dran (Anzeige „am Zug“).`;
    case 'simultaneous': return 'Alle Teams spielen gleichzeitig.';
    case 'elimination': return 'Teams scheiden nacheinander aus; das letzte verbleibende Team gewinnt.';
    case 'target': return `Das Spiel endet, sobald ein Team ${game.flow.target ?? '…'} ${game.scoring.unit} erreicht.`;
    case 'event': return `Das Spiel läuft, bis die Regie das Ereignis bestätigt${game.flow.event ? `: „${game.flow.event}“` : ''}.`;
    case 'manual': return 'Runden und Ende steuert die Regie frei.';
  }
}

/** Live-Vorschau: TV-Vorstellungskarte, Smartphone-Ansicht, Prüfung. Auch im Insel-Studio nutzbar. */
export function GamePreview({ game, issues = [] }: { game: CustomGame; issues?: string[] }) {
  return <div className="gs-preview" style={{ '--game': game.color, '--game-accent': game.accent ?? '#f6d98f' } as Style}>
    <p className="wk-eyebrow">TV · Spielvorstellung</p>
    <div className="gs-preview__tv">
      <GameIcon name={game.icon} size={54} />
      <div><p className="gs-preview__cat">{GAME_CATEGORIES[game.category]}{game.subtitle ? ` · ${game.subtitle}` : ''}</p>
        <h4 className="wk-display">{game.name}</h4>
        <p>{game.description}</p>
        <p className="gs-preview__facts"><span>{FLOW_LABEL[game.flow.model]}{['rounds', 'bestOf', 'alternating'].includes(game.flow.model) ? ` · ${game.flow.rounds}` : ''}</span><span>{TIMER_LABEL[game.timer.mode]}</span><span>Sieg: {WINNER_LABEL[game.winner.rule]}</span></p>
      </div>
    </div>
    <p className="wk-eyebrow">Smartphone</p>
    <div className="gs-preview__phone">
      <b>{game.name}</b>
      {game.phone.features.includes('rules') && <p className="wk-muted">{game.quickHelp || game.description}</p>}
      <div className="admin-row">{game.phone.features.filter(item => item !== 'rules').map(item => <span key={item} className="wk-chip">{PHONE_FEATURES[item]}</span>)}</div>
    </div>
    <p className="gs-preview__meta"><Pips total={5} filled={game.difficulty} label="Schwierigkeit" /> {game.durationMin} min · {game.teams.min}–{game.teams.max} Teams{game.materials.length ? ` · ${game.materials.join(', ')}` : ''}</p>
    {issues.length ? <ul className="gs-preview__issues">{issues.slice(0, 6).map(issue => <li key={issue}><Icon name="info" size={14} /> {issue}</li>)}</ul>
      : <p className="gs-preview__ok"><Icon name="check" size={16} /> Spiel ist gültig und spielbereit.</p>}
  </div>;
}
