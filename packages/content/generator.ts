// Prozeduraler Weltengenerator: erzeugt aus einem Seed reproduzierbar Inseln (Name, Reich, Truhe, Punkte, Lage,
// Farbton, Sage) und Prüfungen (Art, Titel, Einleitung, Zeit, Ziel). Fragen kommen anschließend aus der Datenbank
// (fillProject); Platzhalter sind über die ID-Vorsilbe „platzhalter-“ erkennbar und werden in der Validierung gemeldet.
// Reine Funktionen ohne UI/Netz; Texte sind Inhalte (Content-Paket), nicht Teil des Cores.
import { projectSchema, type Chest, type CustomGame, type Island, type Project, type Realm, type Trial, type TrialKind } from '../contracts/index.js';
import { DEFAULT_GAME_ID, gameTemplate } from './games/templates.js';
import { fillProject, random, type BankQuestion, type CategoryId, type Verification } from './bank/index.js';

export const GENERATOR_VERSION = 1;
export const PLACEHOLDER_PREFIX = 'platzhalter-';

export type Layout = 'wave' | 'arc' | 'scatter';
export type PointCurve = 'linear' | 'tens' | 'steep';
export interface WorldOptions {
  seed: number;
  /** 2–12 Inseln. */
  islands: number;
  /** Prüfungen je Insel (min/max, 1–9); das Finale erhält eine zusätzliche Prüfung, sofern möglich. */
  trials: [number, number];
  kinds: TrialKind[];
  layout: Layout;
  points: PointCurve;
  /** Letzte Insel als Zitadelle (Finale). */
  citadelFinale: boolean;
  /** Faktor auf die Standardzeiten (0,5–2). */
  timeScale: number;
}
export const defaultWorldOptions: WorldOptions = {
  seed: 1, islands: 6, trials: [2, 3], kinds: ['quiz', 'estimate', 'buzzer', 'vote', 'challenge'], layout: 'wave', points: 'linear', citadelFinale: true, timeScale: 1,
};

export const REALM_LABEL: Record<Realm, string> = {
  forest: 'Smaragdwald', desert: 'Wüstenreich', sakura: 'Kirschblütenreich', asgard: 'Eisreich', xibalba: 'Dschungelreich', olympus: 'Götterberg', citadel: 'Zitadelle',
};
export const CHEST_LABEL: Record<Chest, string> = {
  classic: 'Klassisch', royal: 'Königlich', pirate: 'Piraten', crystal: 'Kristall', ancient: 'Uralt', void: 'Leere', jungle: 'Dschungel', ice: 'Eis', lava: 'Lava', magic: 'Magie',
};
export const KIND_LABEL: Record<TrialKind, string> = { quiz: 'Quiz', buzzer: 'Buzzer', estimate: 'Schätzen', challenge: 'Aufgabe', vote: 'Mehrheit', custom: 'Eigenes Spiel' };

/** Vorschlagsfarbe je Reich (Aura auf der Karte). */
export const REALM_ACCENT: Record<Realm, string> = {
  forest: '#70cf96', desert: '#e4ab54', sakura: '#de90c9', asgard: '#99d3e6', xibalba: '#659b66', olympus: '#a1ddef', citadel: '#e7c575',
};

interface RealmTheme { chests: Chest[]; first: string[]; second: string[]; lore: string[] }
const THEMES: Record<Exclude<Realm, 'citadel'>, RealmTheme> = {
  forest: { chests: ['classic', 'magic', 'jungle'], first: ['Nebel', 'Moos', 'Eichen', 'Farn', 'Smaragd', 'Elfen', 'Dämmer'], second: ['hain', 'tann', 'wald', 'grund', 'lichtung', 'au'],
    lore: ['Uralte Bäume flüstern hier die Antworten – wer zuhört, gewinnt.', 'Zwischen Moos und Nebel wartet ein Hüter auf würdige Gäste.', 'Glühwürmchen weisen den Weg zur verborgenen Truhe.'] },
  desert: { chests: ['ancient', 'classic', 'lava'], first: ['Glut', 'Sand', 'Sonnen', 'Bernstein', 'Dünen', 'Skarabäus'], second: ['meer', 'tor', 'feste', 'oase', 'kamm', 'thron'],
    lore: ['Hitze flimmert über den Dünen; nur kluge Köpfe bleiben kühl.', 'Unter dem Sand schlafen Pyramiden voller Rätsel.', 'Die Oase gehört dem, der die Zeichen der Wüste liest.'] },
  sakura: { chests: ['crystal', 'magic', 'classic'], first: ['Blüten', 'Laternen', 'Jade', 'Mond', 'Kranich', 'Seiden'], second: ['garten', 'pagode', 'brücke', 'teich', 'tempel', 'pfad'],
    lore: ['Kirschblüten fallen wie Schnee; jede trägt eine Frage.', 'Am Laternenteich messen sich Geduld und Geistesblitz.', 'Die Pagode öffnet sich nur einem ruhigen Team.'] },
  asgard: { chests: ['ice', 'royal', 'ancient'], first: ['Frost', 'Eis', 'Nordlicht', 'Runen', 'Sturm', 'Gletscher'], second: ['heim', 'burg', 'halle', 'fjord', 'wacht', 'spitze'],
    lore: ['Hinter dem Regenbogen wachen Riesen über eisige Schätze.', 'Das Nordlicht zeigt nur Mutigen den Pfad.', 'In der Runenhalle zählt jedes Wort.'] },
  xibalba: { chests: ['jungle', 'ancient', 'void'], first: ['Jaguar', 'Lianen', 'Obsidian', 'Schlangen', 'Regen', 'Schatten'], second: ['tempel', 'pfad', 'schlucht', 'pyramide', 'quell', 'tor'],
    lore: ['Der Dschungel verschluckt jeden Laut – nur nicht das Lachen der Sieger.', 'Steinerne Masken prüfen, wer den Tempel betreten darf.', 'Ein Tor führt hinab; der Rückweg verlangt Köpfchen.'] },
  olympus: { chests: ['magic', 'royal', 'crystal'], first: ['Wolken', 'Marmor', 'Lorbeer', 'Donner', 'Säulen', 'Äther'], second: ['gipfel', 'hof', 'halle', 'tempel', 'stufen', 'kranz'],
    lore: ['Auf dem Gipfel der Götter wird jeder Fehler gehört.', 'Zwischen Marmorsäulen tagt der Rat der Weisen.', 'Hier wird der Lorbeer nur einmal vergeben.'] },
};
const CITADEL = { names: ['Himmelszitadelle', 'Kronenfeste', 'Sternenthron', 'Wolkenburg', 'Goldene Feste'],
  lore: ['Hier ruht die Krone über den Wolken – nur ein Team wird sie tragen.', 'Das letzte Tor öffnet sich für das Team mit dem stärksten Willen.'] };

const TRIAL_TEXT: Record<TrialKind, { titles: string[]; intros: string[] }> = {
  quiz: { titles: ['Rätsel des Hüters', 'Wissensprobe', 'Die vier Pfade', 'Orakelspruch', 'Gelehrtenrunde', 'Steintafeln'],
    intros: ['Jede Person antwortet auf dem eigenen Smartphone. Das Team mit den meisten richtigen Antworten gewinnt.', 'Wählt die richtige Antwort, bevor die Zeit abläuft – jede Stimme zählt für euer Team.'] },
  estimate: { titles: ['Waage der Wahrheit', 'Schätzstein', 'Augenmaß', 'Zahlenorakel', 'Sternenzählung'],
    intros: ['Gebt eine Zahl ein. Das Team, dessen Durchschnitt am nächsten liegt, gewinnt die Frage.', 'Niemand weiß es genau – aber wer schätzt am besten?'] },
  buzzer: { titles: ['Blitzrunde', 'Donnerglocke', 'Schnellster Gedanke', 'Fanfarenduell', 'Funkenflug'],
    intros: ['Wer zuerst buzzert, darf antworten. Die Spielleitung bewertet mündlich.', 'Schnell sein lohnt sich – doch eine falsche Antwort sperrt das Team für diese Frage.'] },
  challenge: { titles: ['Probe der Tat', 'Hüteraufgabe', 'Teamwerk', 'Heldentat', 'Bühnenprobe'],
    intros: ['Eine Aufgabe für alle: Die Spielleitung entscheidet, welches Team sie am besten löst.', 'Jetzt zählt Zusammenarbeit – zeigt dem Publikum, was ihr könnt.'] },
  vote: { titles: ['Stimme des Volkes', 'Mehrheitsorakel', 'Schwarmgedanke', 'Volksentscheid'],
    intros: ['Hier gibt es keine richtige Antwort: Wer mit der Mehrheit aller Stimmen geht, punktet.', 'Errate, was die meisten denken – nicht, was du selbst denkst.'] },
  custom: { titles: ['Eigenes Spiel'], intros: ['Die Spielleitung erklärt die Regeln.'] },
};
/** Eigene Aufgaben für „challenge“-Prüfungen (Bewertung durch die Spielleitung). */
export const CHALLENGE_GOALS = [
  'Stellt in 60 Sekunden ein lebendes Standbild eurer Insel dar.', 'Erfindet einen Schlachtruf für euer Team und tragt ihn gemeinsam vor.',
  'Bildet ohne zu sprechen eine Reihe nach Geburtstagen (Tag und Monat).', 'Zählt gemeinsam bis 20 – nie zwei gleichzeitig, sonst beginnt ihr von vorn.',
  'Beschreibt einen Gegenstand im Raum, ohne seinen Namen zu nennen; die Gegner raten.', 'Summt gemeinsam ein bekanntes Lied, die anderen Teams raten den Titel.',
  'Baut aus Gegenständen am Tisch den höchsten freistehenden Turm.', 'Erzählt reihum eine Geschichte, jede Person sagt genau einen Satz.',
  'Stellt pantomimisch einen Beruf dar, das eigene Team rät.', 'Findet in 45 Sekunden fünf Dinge im Raum, die mit demselben Buchstaben beginnen.',
  'Zeichnet gemeinsam das Wappen eures Teams – jede Person darf nur eine Linie setzen.', 'Präsentiert euren besten Siegertanz für die Krönung.',
];
/** Eigene Mehrheitsfragen (ohne richtige Lösung). */
export const VOTE_PROMPTS: { prompt: string; options: string[] }[] = [
  { prompt: 'Welche Superkraft hätten die meisten hier gern?', options: ['Fliegen', 'Unsichtbarkeit', 'Gedanken lesen', 'Zeitreisen'] },
  { prompt: 'Was ist das beste Frühstück?', options: ['Brötchen', 'Müsli', 'Rührei', 'Pfannkuchen'] },
  { prompt: 'Wohin geht die Traumreise?', options: ['Strand', 'Berge', 'Großstadt', 'Dschungel'] },
  { prompt: 'Welches Haustier würden die meisten wählen?', options: ['Hund', 'Katze', 'Papagei', 'Schildkröte'] },
  { prompt: 'Welche Jahreszeit ist die schönste?', options: ['Frühling', 'Sommer', 'Herbst', 'Winter'] },
  { prompt: 'Welches Fabelwesen wäre der beste Begleiter?', options: ['Drache', 'Einhorn', 'Phönix', 'Greif'] },
  { prompt: 'Was ist die beste Pizzazutat?', options: ['Salami', 'Pilze', 'Ananas', 'Extra Käse'] },
  { prompt: 'Welches Spielgenre gewinnt?', options: ['Abenteuer', 'Rätsel', 'Rennen', 'Strategie'] },
  { prompt: 'Wie verbringt man einen Regentag am liebsten?', options: ['Filme schauen', 'Lesen', 'Spielen', 'Schlafen'] },
  { prompt: 'Welche Zeit ist die beste für Hausaufgaben?', options: ['Sofort', 'Nachmittags', 'Abends', 'Nie'] },
  { prompt: 'Welcher Snack gehört zum Spieleabend?', options: ['Chips', 'Popcorn', 'Gummibärchen', 'Obst'] },
  { prompt: 'Welches Abenteuer klingt am spannendsten?', options: ['Tiefsee', 'Weltraum', 'Vulkan', 'Polarkreis'] },
];

const DEFAULT_TIME: Record<TrialKind, number> = { quiz: 25, estimate: 30, buzzer: 240, challenge: 120, vote: 20, custom: 600 };
const QUESTION_COUNT: Record<TrialKind, number> = { quiz: 4, estimate: 3, buzzer: 6, challenge: 0, vote: 2, custom: 0 };

const slugify = (text: string) => text.toLocaleLowerCase('de').replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'insel';
const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/** Platzhalterfragen (gültig nach Schema, aber deutlich markiert) – werden aus der Datenbank ersetzt. */
export function placeholderTrial(kind: TrialKind, id: string, title: string, intro: string, timeLimitSec: number, extra: { goal?: string; vote?: { prompt: string; options: string[] }[]; game?: CustomGame } = {}): Trial {
  const base = { id, title, intro, timeLimitSec };
  const count = QUESTION_COUNT[kind];
  const qid = (index: number) => `${PLACEHOLDER_PREFIX}${index + 1}`;
  switch (kind) {
    case 'quiz': return { ...base, kind, questions: Array.from({ length: count }, (_, index) => ({ id: qid(index), prompt: `Platzhalter ${index + 1}: Frage aus der Datenbank ziehen`, options: ['Richtig', 'Falsch A', 'Falsch B', 'Falsch C'], correct: 0 })) };
    case 'estimate': return { ...base, kind, questions: Array.from({ length: count }, (_, index) => ({ id: qid(index), prompt: `Platzhalter ${index + 1}: Schätzfrage aus der Datenbank ziehen`, answer: 50, min: 0, max: 100 })) };
    case 'buzzer': return { ...base, kind, target: 3, questions: Array.from({ length: count }, (_, index) => ({ id: qid(index), prompt: `Platzhalter ${index + 1}: Buzzerfrage aus der Datenbank ziehen`, answer: 'Platzhalter' })) };
    case 'challenge': return { ...base, kind, goal: extra.goal ?? CHALLENGE_GOALS[0] };
    case 'vote': return { ...base, kind, questions: (extra.vote ?? VOTE_PROMPTS.slice(0, count)).map((item, index) => ({ id: `abstimmung-${index + 1}`, ...item })) };
    case 'custom': return customTrial(extra.game ?? gameTemplate(DEFAULT_GAME_ID)!, id);
  }
}
export const DEFAULT_TIME_SEC = DEFAULT_TIME;

/** Prüfung „Eigenes Spiel“ aus einer Bibliotheksdefinition (Kopie; spätere Änderungen an der Vorlage wirken nicht zurück). */
export function customTrial(game: CustomGame, id = game.id): Trial {
  const seconds = game.timer.mode === 'none' || game.timer.mode === 'stopwatch' ? Math.min(900, game.durationMin * 60) : Math.min(900, Math.max(5, game.timer.seconds));
  return { id: id.slice(0, 48), kind: 'custom', title: game.name.slice(0, 48), intro: (game.subtitle ? `${game.subtitle}. ` : '') + game.description.slice(0, 400), timeLimitSec: Math.max(5, seconds), game: structuredClone(game), gameRef: game.id };
}

/** Zählt Platzhalterfragen (Hinweis vor dem Veröffentlichen). */
export function placeholderCount(project: Pick<Project, 'islands'>): number {
  return project.islands.reduce((sum, island) => sum + island.trials.reduce((inner, trial) => inner + ('questions' in trial ? (trial.questions as { id: string }[]).filter(question => question.id.startsWith(PLACEHOLDER_PREFIX)).length : 0), 0), 0);
}

/** Punktewerte streng steigend (Schema-Regel), 1–1000. */
export function pointsFor(curve: PointCurve, count: number): number[] {
  const values: number[] = [];
  for (let index = 0; index < count; index++) {
    const raw = curve === 'tens' ? 10 * (index + 1) : curve === 'steep' ? Math.round(1.6 ** index) : index + 1;
    values.push(clamp(Math.max(raw, (values[index - 1] ?? 0) + 1), 1, 1000));
  }
  return values;
}

/** Kartenlage in Prozent (x 8–92, y 18–75), mit Mindestabstand, in Reiseordnung von links nach rechts. */
export function layoutFor(layout: Layout, count: number, next: () => number): { x: number; y: number }[] {
  const span = (index: number) => 12 + index * 76 / Math.max(1, count - 1);
  const round = (value: number) => Math.round(value * 10) / 10;
  if (layout === 'arc') {
    return Array.from({ length: count }, (_, index) => {
      const t = count === 1 ? 0.5 : index / (count - 1);
      return { x: round(span(index)), y: round(clamp(68 - Math.sin(t * Math.PI) * 40 + (next() - 0.5) * 6, 18, 75)) };
    });
  }
  if (layout === 'scatter') {
    const points: { x: number; y: number }[] = [];
    const minDistance = count > 8 ? 11 : 15;
    for (let index = 0; index < count; index++) {
      let best = { x: span(index), y: 46 }, bestScore = -1;
      for (let attempt = 0; attempt < 40; attempt++) {
        const candidate = { x: clamp(span(index) + (next() - 0.5) * (60 / count), 8, 92), y: 20 + next() * 53 };
        const nearest = Math.min(...points.map(point => Math.hypot(point.x - candidate.x, (point.y - candidate.y) * 1.6)), 999);
        if (nearest >= minDistance) { best = candidate; break; }
        if (nearest > bestScore) { bestScore = nearest; best = candidate; }
      }
      points.push({ x: round(best.x), y: round(best.y) });
    }
    return points;
  }
  return Array.from({ length: count }, (_, index) => ({ x: round(span(index)), y: round(clamp((index % 2 ? 32 : 59) + (next() - 0.5) * 10, 18, 75)) }));
}

/** Erzeugt die Inseln einer Welt (mit Platzhalterfragen) – reproduzierbar je Seed und Optionen. */
export function generateIslands(input: Partial<WorldOptions> = {}): Island[] {
  const options = { ...defaultWorldOptions, ...input };
  const next = random(options.seed >>> 0 || 1);
  const pick = <T,>(list: readonly T[]) => list[Math.floor(next() * list.length) % list.length];
  const count = clamp(Math.round(options.islands), 2, 12);
  const [low, high] = [clamp(Math.min(...options.trials), 1, 9), clamp(Math.max(...options.trials), 1, 9)];
  const kinds = options.kinds.length ? options.kinds : defaultWorldOptions.kinds;
  const realms = Object.keys(THEMES) as Exclude<Realm, 'citadel'>[];
  // Reiche gemischt, ohne direkte Wiederholung; bei mehr Inseln als Reichen mit anderem Farbton.
  const order: Exclude<Realm, 'citadel'>[] = [];
  while (order.length < count) {
    const round = [...realms].sort(() => next() - 0.5);
    if (order.length && round[0] === order[order.length - 1]) round.push(round.shift()!);
    order.push(...round);
  }
  const points = pointsFor(options.points, count);
  const places = layoutFor(options.layout, count, next);
  const names = new Set<string>();
  const usedRealm = new Map<Realm, number>();
  return Array.from({ length: count }, (_, index): Island => {
    const final = index === count - 1;
    const realm: Realm = final && options.citadelFinale ? 'citadel' : order[index];
    let name = '';
    for (let attempt = 0; attempt < 30 && (!name || names.has(name)); attempt++) {
      name = realm === 'citadel' ? pick(CITADEL.names) : `${pick(THEMES[realm].first)}${pick(THEMES[realm].second)}`;
    }
    if (names.has(name)) name = `${name} ${index + 1}`;
    names.add(name);
    const repeat = usedRealm.get(realm) ?? 0;
    usedRealm.set(realm, repeat + 1);
    const lore = realm === 'citadel' ? pick(CITADEL.lore) : pick(THEMES[realm].lore);
    const chest: Chest = realm === 'citadel' ? 'royal' : pick(THEMES[realm].chests);
    let trialCount = low + Math.floor(next() * (high - low + 1));
    if (final) trialCount = Math.min(9, trialCount + 1);
    // Abwechslung: keine zwei gleichen Arten direkt hintereinander, wenn möglich.
    const trialKinds: TrialKind[] = [];
    for (let t = 0; t < trialCount; t++) {
      const choices = kinds.length > 1 ? kinds.filter(kind => kind !== trialKinds[t - 1]) : kinds;
      trialKinds.push(pick(choices));
    }
    const usedTitles = new Set<string>();
    const trials = trialKinds.map((kind, t) => {
      let title = pick(TRIAL_TEXT[kind].titles);
      if (usedTitles.has(title)) title = `${title} ${t + 1}`;
      usedTitles.add(title);
      const time = clamp(Math.round(DEFAULT_TIME[kind] * options.timeScale / 5) * 5, 5, 900);
      const vote = kind === 'vote' ? [pick(VOTE_PROMPTS), pick(VOTE_PROMPTS)].filter((item, i, list) => list.indexOf(item) === i) : undefined;
      return placeholderTrial(kind, `${slugify(title)}-${t + 1}`.slice(0, 48), title, pick(TRIAL_TEXT[kind].intros), time, { goal: pick(CHALLENGE_GOALS), vote });
    });
    let id = slugify(name);
    if (!id) id = `insel-${index + 1}`;
    return {
      id: `${id}-${index + 1}`.slice(0, 48), name: name.slice(0, 40), realm, chest, points: points[index], lore,
      ...(repeat ? { hue: Math.round((next() - 0.5) * 120) } : {}), accent: REALM_ACCENT[realm], position: places[index], trials,
    };
  });
}

export interface GenerateResult { project: Project; filled: number; shortages: string[]; used: string[]; placeholders: number }
/** Neue Welt für ein bestehendes Projekt (Teams, Regeln, Joker bleiben) und Befüllung aus der Datenbank. */
export function generateWorld(base: Project, options: Partial<WorldOptions>, pool: BankQuestion[], verification: Record<string, Verification>,
  fill: { categories?: CategoryId[]; usedIds?: Iterable<string>; includeUnverified?: boolean } = {}): GenerateResult {
  const seed = options.seed ?? defaultWorldOptions.seed;
  const draft: Project = { ...base, islands: generateIslands(options) };
  const result = fillProject(draft, pool, verification, { ...fill, seed });
  const project = projectSchema.parse(result.project);
  return { project, filled: result.filled, shortages: result.shortages, used: result.used, placeholders: placeholderCount(project) };
}

/** Punkte entlang der Reise neu staffeln (z. B. nach Umsortieren). */
export function restagePoints(islands: Island[], curve: PointCurve = 'linear'): Island[] {
  const values = pointsFor(curve, islands.length);
  return islands.map((island, index) => ({ ...island, points: values[index] }));
}
