// Beispielshow „Sternenfahrt“ – vollständig im deklarativen Knotenformat (wolkenkrone-flow) beschrieben und
// beim Laden in ein Projekt übersetzt. Alle Wissensfragen stammen aus der quellgeprüften Fragendatenbank (per ID).
// Zielgruppe: Familienabend, 3 Teams, ca. 45 Minuten.
import { defaultRules, defaultScenery, type Island, type JokerDef, type Project, type Trial } from '../../contracts/index.js';
import { bank, toBuzzer, toEstimate, toQuiz, type BankQuestion } from '../bank/index.js';
import { FLOW_FORMAT, FLOW_VERSION, compileFlow, type Flow, type FlowEdge, type FlowNode } from '../flow.js';

const byId = new Map(bank.map(question => [question.id, question]));
const take = (id: string): BankQuestion => {
  const question = byId.get(id);
  if (!question) throw new Error(`Sternenfahrt: Frage „${id}“ fehlt in der Datenbank.`);
  return question;
};
const quiz = (...ids: string[]) => ids.map(id => toQuiz(take(id) as Extract<BankQuestion, { type: 'choice' | 'truefalse' }>, 2027));
const estimate = (...ids: string[]) => ids.map(id => toEstimate(take(id) as Extract<BankQuestion, { type: 'estimate' }>));
const buzzer = (...ids: string[]) => ids.map(id => toBuzzer(take(id)));

type IslandData = Omit<Island, 'trials'>;
const route: [IslandData, Trial[]][] = [
  [{ id: 'mondhafen', name: 'Mondhafen', realm: 'sakura', chest: 'crystal', points: 1, accent: '#9fb8ff', hue: 40, position: { x: 14, y: 60 },
    lore: 'Am Mondhafen legen die Sternenschiffe ab – wer den Himmel kennt, findet den Kurs.' }, [
    { id: 'himmelskarte', kind: 'quiz', title: 'Himmelskarte', timeLimitSec: 25, intro: 'Jede Person antwortet selbst. Das Team mit den meisten Treffern gewinnt die Runde.',
      questions: quiz('all-roter-planet', 'all-ringe-saturn', 'all-sonnennaechster-planet', 'all-tf-mondseite') },
    { id: 'bordfunk', kind: 'vote', title: 'Bordfunk', timeLimitSec: 20, intro: 'Keine richtige Antwort: Punkte gibt es für die Mehrheitsmeinung aller Reisenden.',
      questions: [{ id: 'reiseziel', prompt: 'Welches Ziel soll die Sternenflotte zuerst anfliegen?', options: ['Den Mond', 'Den Mars', 'Den Saturn', 'Ein schwarzes Loch'] }] },
  ]],
  [{ id: 'tierwald', name: 'Tierwald', realm: 'forest', chest: 'jungle', points: 2, accent: '#70cf96', position: { x: 37, y: 32 },
    lore: 'Im Tierwald sprechen die Bewohner nur mit Gästen, die ihre Geheimnisse kennen.' }, [
    { id: 'tierstimmen', kind: 'quiz', title: 'Tierstimmen', timeLimitSec: 25, intro: 'Wissen über die Tierwelt ist gefragt.',
      questions: quiz('nat-oktopus-herzen', 'nat-giraffe-halswirbel', 'nat-kolibri-rueckwaerts', 'nat-tf-spinnen-insekten') },
    { id: 'massband', kind: 'estimate', title: 'Maßband der Natur', timeLimitSec: 30, intro: 'Schätzt! Das Team mit dem nächsten Durchschnitt gewinnt die Frage.',
      questions: estimate('nat-est-blauwal-laenge', 'nat-est-gepard-tempo') },
  ]],
  [{ id: 'pixelwueste', name: 'Pixelwüste', realm: 'desert', chest: 'pirate', points: 3, accent: '#e4ab54', position: { x: 61, y: 61 },
    lore: 'In der Pixelwüste flimmern alte Spielwelten über dem Sand.' }, [
    { id: 'spielhalle', kind: 'quiz', title: 'Spielhalle', timeLimitSec: 20, intro: 'Klassiker der Videospielgeschichte.',
      questions: quiz('gam-pacman-geister', 'gam-tetris-herkunft', 'gam-kirby-farbe', 'gam-zelda-held') },
    { id: 'pixelpose', kind: 'challenge', title: 'Pixelpose', timeLimitSec: 90, intro: 'Jetzt seid ihr dran – das Publikum schaut zu.',
      goal: 'Stellt gemeinsam eine bekannte Videospielfigur als lebendes Standbild dar; die Spielleitung kürt das beste Team.' },
  ]],
  [{ id: 'sternenzitadelle', name: 'Sternenzitadelle', realm: 'citadel', chest: 'royal', points: 4, accent: '#e7c575', position: { x: 85, y: 34 },
    lore: 'Über den Wolken wartet die Sternenkrone auf das Team mit dem hellsten Kopf.' }, [
    { id: 'kometenbuzzer', kind: 'buzzer', title: 'Kometenbuzzer', timeLimitSec: 180, target: 2, intro: 'Wer zuerst buzzert, antwortet. Zwei Treffer gewinnen.',
      questions: buzzer('nat-open-groesster-vogel', 'ess-open-espresso-milchschaum', 'agw-open-hauptstadt-deutschland-vorher', 'all-groesster-planet', 'nat-schnellstes-landtier') },
    { id: 'kuriositaeten', kind: 'quiz', title: 'Kuriositätenkabinett', timeLimitSec: 25, intro: 'Staunen erlaubt.',
      questions: quiz('kur-tf-honig-verdirbt', 'kur-tf-strauss-kopf', 'kur-tiefster-punkt') },
    { id: 'sternenwaage', kind: 'estimate', title: 'Sternenwaage', timeLimitSec: 30, intro: 'Die letzte Schätzung der Reise.',
      questions: estimate('all-est-planeten', 'kur-est-burj-hoehe') },
  ]],
];

/** Die Show als Knotengraph (so speichert und lädt sie auch der Ablauf-Editor). */
export function sternenfahrtFlow(jokers: JokerDef[]): Flow {
  const nodes: FlowNode[] = [{ id: 'start', type: 'start', x: 40, y: 40 }];
  const edges: FlowEdge[] = [];
  let previous = 'start';
  route.forEach(([island, trials], index) => {
    const x = 300 + index * 260;
    nodes.push({ id: island.id, type: 'island', x, y: 40, data: island });
    edges.push({ from: previous, to: island.id });
    let before = island.id;
    trials.forEach((trial, t) => {
      const id = `${island.id}-${trial.id}`;
      nodes.push({ id, type: 'trial', x, y: 190 + t * 150, data: trial });
      edges.push({ from: before, to: id });
      before = id;
    });
    previous = island.id;
  });
  nodes.push({ id: 'krone', type: 'end', x: 300 + route.length * 260, y: 40 });
  edges.push({ from: previous, to: 'krone' });
  nodes.push({ id: 'stechen', type: 'decider', x: 300 + route.length * 260, y: 190, data: {
    id: 'sternschnuppe', kind: 'estimate', title: 'Sternschnuppe', timeLimitSec: 30, intro: 'Gleichstand! Eine einzige Schätzung entscheidet.',
    questions: estimate('agw-est-bundeslaender'),
  } });
  edges.push({ from: 'stechen', to: 'krone' });
  return {
    format: FLOW_FORMAT, version: FLOW_VERSION, nodes, edges,
    settings: {
      id: 'sternenfahrt', name: 'Sternenfahrt', tagline: 'Familienabend · Drei Teams · Eine Sternenkrone',
      teams: [
        { id: 'a', name: 'Kometen', color: '#5aa9ff', crest: 'gi-comet-spark', shape: 'circle', motto: 'Schnell wie ein Schweifstern' },
        { id: 'b', name: 'Polarlichter', color: '#5fdca4', crest: 'gi-snowflake-2', shape: 'hex', motto: 'Wir leuchten im Dunkeln' },
        { id: 'c', name: 'Sonnenwind', color: '#ffb347', crest: 'gi-heraldic-sun', shape: 'shield', motto: 'Rückenwind für alle' },
      ],
      jokers, rules: { ...defaultRules, maxTiebreaks: 2 }, scenery: { ...defaultScenery, accent: '#9fb8ff' },
    },
  };
}

export function buildSternenfahrt(jokers: JokerDef[]): Project {
  const { project, issues } = compileFlow(sternenfahrtFlow(jokers));
  if (!project) throw new Error(`Sternenfahrt ungültig: ${issues.map(issue => issue.message).join('; ')}`);
  return project;
}
