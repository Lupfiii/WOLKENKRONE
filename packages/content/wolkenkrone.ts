// Mitgelieferte Show-Vorlagen. Inhalte sind Vorschläge und in der Regie (Show-Editor / JSON-Import) änderbar.
// Live-Challenges benötigen einfache Requisiten; die Spielleitung bestätigt dort den Sieger.
import { defaultRules, defaultScenery, type Island, type JokerDef, type Project, type Trial } from '../contracts/index.js';
import { buildSternenfahrt } from './shows/sternenfahrt.js';

export const defaultJokers: JokerDef[] = [
  { id: 'time', name: 'Zeitkristall', description: `+30 Sekunden für die laufende Runde.`, count: 1 },
  { id: 'oracle', name: 'Orakel', description: 'Quiz: zwei falsche Antworten verschwinden für euer Team. Schätzen: ein Hinweisbereich. Sonst flüstert die Spielleitung einen Tipp.', count: 1 },
  { id: 'second', name: 'Zweite Chance', description: 'Nach einer verlorenen Prüfung: Ergebnis annullieren und die Prüfung wiederholen.', count: 1 },
  { id: 'double', name: 'Doppelkrone', description: 'Vor Beginn einer Insel: Erobert ihr sie, zählen ihre Punkte doppelt (nicht im Finale).', count: 1 },
];

const teams: Project['teams'] = [
  { id: 'a', name: 'Morgenwacht', color: '#71c5df', crest: 'moon' },
  { id: 'b', name: 'Sonnenbund', color: '#e8a66a', crest: 'sun' },
];

// ── Prüfungen je Reich ──────────────────────────────────────────────────────
const avalon: Trial[] = [
  {
    id: 'tafelrunde', kind: 'quiz', title: 'Die Tafelrunde', timeLimitSec: 20,
    intro: 'Jede und jeder antwortet auf dem eigenen Smartphone. Das Team mit der höheren Trefferquote gewinnt die Frage.',
    questions: [
      { id: 'merlin', prompt: 'Welcher Zauberer ist der Berater von König Artus?', options: ['Merlin', 'Gandalf', 'Morgana', 'Lancelot'], correct: 0 },
      { id: 'insel', prompt: 'Auf welche sagenhafte Insel wird der verwundete Artus gebracht?', options: ['Atlantis', 'Avalon', 'Thule', 'Lyonesse'], correct: 1 },
      { id: 'gral', prompt: 'Welches Gefäß suchen die Ritter der Tafelrunde?', options: ['Das Goldene Vlies', 'Die Bundeslade', 'Den Heiligen Gral', 'Den Stein der Weisen'], correct: 2 },
    ],
  },
  {
    id: 'ritterschlag', kind: 'buzzer', title: 'Ritterschlag', timeLimitSec: 30, target: 2,
    intro: 'Die Spielleitung liest vor. Wer zuerst buzzert, antwortet. Falsch? Dann darf das andere Team. Zwei Treffer gewinnen.',
    questions: [
      { id: 'bergfried', prompt: 'Wie heißt der höchste und wichtigste Turm einer mittelalterlichen Burg?', answer: 'Bergfried' },
      { id: 'zugbruecke', prompt: 'Wie heißt die Brücke über den Burggraben, die hochgezogen werden kann?', answer: 'Zugbrücke' },
      { id: 'kettenhemd', prompt: 'Wie heißt die Rüstung aus vielen kleinen, verflochtenen Metallringen?', answer: 'Kettenhemd' },
      { id: 'lancelot', prompt: 'Welcher Ritter der Tafelrunde verliebt sich in Königin Guinevere?', answer: 'Lancelot' },
    ],
  },
  {
    id: 'becherburg', kind: 'challenge', title: 'Die Becherburg', timeLimitSec: 90,
    intro: 'Requisite: je Team 20 Pappbecher. Baut den höchsten freistehenden Turm.',
    goal: 'Der höchste Turm, der nach dem Schlusssignal drei Sekunden steht, gewinnt.',
  },
];

const anubis: Trial[] = [
  {
    id: 'sphinx', kind: 'quiz', title: 'Rätsel der Sphinx', timeLimitSec: 20,
    intro: 'Vier Rätsel aus dem Land am Nil. Die Trefferquote eures Teams zählt.',
    questions: [
      { id: 'schakal', prompt: 'Welcher ägyptische Gott wird mit einem Schakalkopf dargestellt?', options: ['Horus', 'Thot', 'Anubis', 'Re'], correct: 2 },
      { id: 'gizeh', prompt: 'Wie viele große Pyramiden stehen auf dem Plateau von Gizeh?', options: ['Zwei', 'Drei', 'Vier', 'Fünf'], correct: 1 },
      { id: 'carter', prompt: 'Wessen Grab entdeckte Howard Carter im Jahr 1922?', options: ['Ramses II.', 'Kleopatra', 'Nofretete', 'Tutanchamun'], correct: 3 },
      { id: 'nil', prompt: 'Welcher Fluss ermöglichte das Leben im alten Ägypten?', options: ['Nil', 'Euphrat', 'Jordan', 'Tigris'], correct: 0 },
    ],
  },
  {
    id: 'ewigkeit', kind: 'estimate', title: 'Steine der Ewigkeit', timeLimitSec: 30,
    intro: 'Schätzt einzeln. Der Mittelwert (Median) eures Teams zählt – wer näher dran ist, gewinnt die Frage.',
    questions: [
      { id: 'cheops', prompt: 'Wie hoch war die Cheops-Pyramide ursprünglich – in Metern?', answer: 147, unit: 'm', min: 0, max: 1000 },
      { id: 'ramses', prompt: 'Wie viele Jahre regierte Pharao Ramses II. ungefähr?', answer: 66, unit: 'Jahre', min: 0, max: 200 },
      { id: 'steine', prompt: 'Aus wie vielen Millionen Steinblöcken besteht die Cheops-Pyramide ungefähr?', answer: 2.3, unit: 'Mio.', min: 0, max: 100 },
    ],
  },
  {
    id: 'mumie', kind: 'challenge', title: 'Mumienwickeln', timeLimitSec: 60,
    intro: 'Requisite: je Team zwei Rollen Toilettenpapier. Ein Teammitglied wird zur Mumie gewickelt.',
    goal: 'Die vollständigste und standfesteste Mumie gewinnt – die Spielleitung entscheidet.',
  },
];

const sakura: Trial[] = [
  {
    id: 'kirschbluete', kind: 'quiz', title: 'Pfad der Kirschblüten', timeLimitSec: 20,
    intro: 'Drei Fragen aus dem Land der aufgehenden Sonne.',
    questions: [
      { id: 'origami', prompt: 'Wie heißt die japanische Kunst des Papierfaltens?', options: ['Ikebana', 'Origami', 'Kintsugi', 'Bonsai'], correct: 1 },
      { id: 'fuji', prompt: 'Welcher ist der höchste Berg Japans?', options: ['Aso', 'Ontake', 'Fuji', 'Kita'], correct: 2 },
      { id: 'hanami', prompt: 'Wie heißt das Fest der Kirschblütenbetrachtung?', options: ['Hanami', 'Obon', 'Tanabata', 'Setsubun'], correct: 0 },
    ],
  },
  {
    id: 'samurai', kind: 'buzzer', title: 'Klinge des Samurai', timeLimitSec: 30, target: 2,
    intro: 'Buzzer-Duell: Wer zuerst drückt, antwortet. Zwei Treffer gewinnen.',
    questions: [
      { id: 'katana', prompt: 'Wie heißt das typische Langschwert der Samurai?', answer: 'Katana' },
      { id: 'tokio', prompt: 'Wie heißt die Hauptstadt Japans?', answer: 'Tokio' },
      { id: 'kanji', prompt: 'Wie heißen die aus China übernommenen Schriftzeichen im Japanischen?', answer: 'Kanji' },
      { id: 'kendo', prompt: 'Wie heißt die japanische Kampfkunst mit Bambusschwertern?', answer: 'Kendo' },
      { id: 'obi', prompt: 'Wie heißt der breite Gürtel eines Kimonos?', answer: 'Obi' },
    ],
  },
  {
    id: 'staebchen', kind: 'challenge', title: 'Stäbchen-Meister', timeLimitSec: 60,
    intro: 'Requisite: Essstäbchen, zwei Schalen und Gummibärchen je Team.',
    goal: 'Das Team, das die meisten Gummibärchen mit Stäbchen in die zweite Schale bringt, gewinnt.',
  },
];

const asgard: Trial[] = [
  {
    id: 'runen', kind: 'quiz', title: 'Die Runen von Asgard', timeLimitSec: 20,
    intro: 'Vier Fragen aus der nordischen Sagenwelt.',
    questions: [
      { id: 'mjoelnir', prompt: 'Wie heißt der Hammer des Donnergottes Thor?', options: ['Gungnir', 'Mjölnir', 'Gram', 'Tyrfing'], correct: 1 },
      { id: 'yggdrasil', prompt: 'Wie heißt der Weltenbaum der nordischen Mythologie?', options: ['Yggdrasil', 'Bifröst', 'Midgard', 'Walhall'], correct: 0 },
      { id: 'sleipnir', prompt: 'Wie viele Beine hat Odins Pferd Sleipnir?', options: ['Vier', 'Sechs', 'Acht', 'Zwölf'], correct: 2 },
      { id: 'bifroest', prompt: 'Wie heißt die Regenbogenbrücke zwischen Midgard und Asgard?', options: ['Ragnarök', 'Fimbul', 'Niflheim', 'Bifröst'], correct: 3 },
    ],
  },
  {
    id: 'eis', kind: 'estimate', title: 'Das ewige Eis', timeLimitSec: 30,
    intro: 'Schätzt einzeln – der Median eures Teams zählt.',
    questions: [
      { id: 'groenland', prompt: 'Wie viel Prozent der Fläche Grönlands sind ungefähr von Eis bedeckt?', answer: 80, unit: '%', min: 0, max: 100 },
      { id: 'vinland', prompt: 'Um welches Jahr erreichte Leif Eriksson Nordamerika?', answer: 1000, min: 0, max: 2100 },
    ],
  },
  {
    id: 'eisige-ruhe', kind: 'challenge', title: 'Eisige Ruhe', timeLimitSec: 120,
    intro: 'Je Team tritt eine Person an: auf einem Bein stehen, Augen geschlossen, Arme verschränkt.',
    goal: 'Wer am längsten stehen bleibt, gewinnt für sein Team.',
  },
];

const xibalba: Trial[] = [
  {
    id: 'tempel', kind: 'quiz', title: 'Tempel der Maya', timeLimitSec: 20,
    intro: 'Drei Fragen aus dem Dschungel Mittelamerikas.',
    questions: [
      { id: 'chichen', prompt: 'Welches Volk erbaute die Stadt Chichén Itzá?', options: ['Azteken', 'Inka', 'Olmeken', 'Maya'], correct: 3 },
      { id: 'kakao', prompt: 'Welches Getränk war den Maya heilig?', options: ['Kakao', 'Kaffee', 'Schwarzer Tee', 'Zuckerrohrsaft'], correct: 0 },
      { id: 'xibalba', prompt: 'Was ist Xibalba in der Mythologie der Maya?', options: ['Der Himmel', 'Die Unterwelt', 'Das Meer', 'Ein Sonnengott'], correct: 1 },
    ],
  },
  {
    id: 'trommel', kind: 'buzzer', title: 'Dschungeltrommel', timeLimitSec: 30, target: 2,
    intro: 'Buzzer-Duell im Regenwald. Zwei Treffer gewinnen.',
    questions: [
      { id: 'tikal', prompt: 'In welchem heutigen Land liegt die Ruinenstadt Tikal?', answer: 'Guatemala' },
      { id: 'kukulkan', prompt: 'Wie heißt die Federschlange, die die Maya als Gott verehrten?', answer: 'Kukulkan (bei den Azteken: Quetzalcoatl)' },
      { id: 'yucatan', prompt: 'Auf welcher mexikanischen Halbinsel lag ein Kerngebiet der Maya?', answer: 'Yucatán' },
      { id: 'quetzal', prompt: 'Welcher grün schillernde Vogel mit langen Schwanzfedern war den Maya heilig?', answer: 'Quetzal' },
    ],
  },
  {
    id: 'blindgang', kind: 'challenge', title: 'Der Weg durch Xibalba', timeLimitSec: 120,
    intro: 'Requisite: Augenbinde und ein kleiner Hindernisparcours. Eine Person führt nur mit Ansagen.',
    goal: 'Das schnellste Team, das den Parcours ohne Berührung schafft, gewinnt.',
  },
];

const olympus: Trial[] = [
  {
    id: 'goetterrat', kind: 'quiz', title: 'Der Rat der Götter', timeLimitSec: 20,
    intro: 'Vier Fragen vom Gipfel des Olymp.',
    questions: [
      { id: 'zeus', prompt: 'Wer ist der Göttervater der griechischen Mythologie?', options: ['Poseidon', 'Hades', 'Zeus', 'Apollon'], correct: 2 },
      { id: 'herakles', prompt: 'Welcher Held musste zwölf Aufgaben bewältigen?', options: ['Herakles', 'Achilles', 'Odysseus', 'Perseus'], correct: 0 },
      { id: 'odyssee', prompt: 'Wie viele Jahre dauerte die Irrfahrt des Odysseus?', options: ['Drei', 'Sieben', 'Zehn', 'Zwanzig'], correct: 2 },
      { id: 'medusa', prompt: 'Welches Ungeheuer trug Schlangen statt Haaren?', options: ['Hydra', 'Medusa', 'Chimäre', 'Sphinx'], correct: 1 },
    ],
  },
  {
    id: 'feuer', kind: 'estimate', title: 'Das Olympische Feuer', timeLimitSec: 30,
    intro: 'Schätzt einzeln – der Median eures Teams zählt.',
    questions: [
      { id: 'neuzeit', prompt: 'In welchem Jahr fanden die ersten Olympischen Spiele der Neuzeit statt?', answer: 1896, min: 1500, max: 2100 },
      { id: 'olymp', prompt: 'Wie hoch ist der Olymp, der höchste Berg Griechenlands – in Metern?', answer: 2918, unit: 'm', min: 0, max: 9000 },
    ],
  },
  {
    id: 'flieger', kind: 'challenge', title: 'Die Spiele des Olymp', timeLimitSec: 90,
    intro: 'Requisite: je Team ein Blatt Papier. Faltet einen Papierflieger.',
    goal: 'Der weiteste Flug gewinnt.',
  },
];

const citadel: Trial[] = [
  {
    id: 'weisheit', kind: 'quiz', title: 'Die Weisheit der Krone', timeLimitSec: 20,
    intro: 'Das Finale beginnt. Best of Five – drei Siege holen die Zitadelle.',
    questions: [
      { id: 'gold', prompt: 'Welches chemische Symbol hat Gold?', options: ['Ag', 'Au', 'Go', 'Gd'], correct: 1 },
      { id: 'jupiter', prompt: 'Welcher ist der größte Planet unseres Sonnensystems?', options: ['Saturn', 'Neptun', 'Uranus', 'Jupiter'], correct: 3 },
      { id: 'canberra', prompt: 'Wie heißt die Hauptstadt Australiens?', options: ['Sydney', 'Canberra', 'Melbourne', 'Perth'], correct: 1 },
    ],
  },
  {
    id: 'echo', kind: 'buzzer', title: 'Das Echo der Wolken', timeLimitSec: 30, target: 3,
    intro: 'Großes Buzzer-Duell: Drei Treffer gewinnen.',
    questions: [
      { id: 'kontinente', prompt: 'Wie viele Kontinente gibt es nach gängiger Zählung?', answer: 'Sieben' },
      { id: 'koeln', prompt: 'Welcher Fluss fließt durch Köln?', answer: 'Rhein' },
      { id: 'hexagon', prompt: 'Wie viele Seiten hat ein Sechseck?', answer: 'Sechs' },
      { id: 'gruen', prompt: 'Welche Farbe entsteht, wenn man Blau und Gelb mischt?', answer: 'Grün' },
      { id: 'mona', prompt: 'Wer malte die Mona Lisa?', answer: 'Leonardo da Vinci' },
      { id: 'oktopus', prompt: 'Wie viele Herzen hat ein Oktopus?', answer: 'Drei' },
    ],
  },
  {
    id: 'zitadellenhoehe', kind: 'estimate', title: 'Höhe der Zitadelle', timeLimitSec: 30,
    intro: 'Schätzt einzeln – der Median eures Teams zählt.',
    questions: [
      { id: 'dom', prompt: 'Wie hoch ist der Kölner Dom – in Metern?', answer: 157, unit: 'm', min: 0, max: 1000 },
      { id: 'knochen', prompt: 'Wie viele Knochen hat ein erwachsener Mensch?', answer: 206, min: 0, max: 1000 },
    ],
  },
  {
    id: 'muenzturm', kind: 'challenge', title: 'Turm der Krone', timeLimitSec: 60,
    intro: 'Requisite: ein Beutel Münzen je Team.',
    goal: 'Der höchste Münzturm, der beim Schlusssignal steht, gewinnt.',
  },
  {
    id: 'letztes-raetsel', kind: 'quiz', title: 'Das letzte Rätsel', timeLimitSec: 20,
    intro: 'Die letzte Prüfung der Himmelszitadelle.',
    questions: [
      { id: 'einwohner', prompt: 'Welches Land hat die meisten Einwohner?', options: ['China', 'Indien', 'USA', 'Indonesien'], correct: 1 },
      { id: 'bremen', prompt: 'Welches ist das flächenmäßig kleinste Bundesland Deutschlands?', options: ['Hamburg', 'Saarland', 'Bremen', 'Berlin'], correct: 2 },
      { id: 'tastatur', prompt: 'Wie viele Tasten hat ein klassisches Klavier?', options: ['76', '82', '88', '96'], correct: 2 },
    ],
  },
];

const decider: Trial = {
  id: 'waage', kind: 'estimate', title: 'Die Waage der Krone', timeLimitSec: 30,
  intro: 'Gleichstand! Eine einzige Schätzfrage entscheidet über die Wolkenkrone.',
  questions: [{ id: 'everest', prompt: 'Wie hoch ist der Mount Everest – in Metern?', answer: 8849, unit: 'm', min: 0, max: 20000 }],
};

const realm = (island: Omit<Island, 'trials'>, trials: Trial[]): Island => ({ ...island, trials });

export const wolkenkrone: Project = {
  schemaVersion: 2, id: 'wolkenkrone', name: 'WOLKENKRONE', tagline: 'Sieben Reiche · Eine Krone',
  teams,
  islands: [
    realm({ id: 'avalon', name: 'Avalon', realm: 'forest', chest: 'classic', points: 1, accent: '#70cf96', position: { x: 14, y: 56 }, lore: 'Nebelumwobene Insel der Ritter und Zauberer.' }, avalon),
    realm({ id: 'anubis', name: 'Anubis', realm: 'desert', chest: 'ancient', points: 2, accent: '#e4ab54', position: { x: 29, y: 33 }, lore: 'Goldene Dünen und die Wächter der Pyramiden.' }, anubis),
    realm({ id: 'sakura', name: 'Sakura', realm: 'sakura', chest: 'crystal', points: 3, accent: '#de90c9', position: { x: 43, y: 64 }, lore: 'Pagoden im ewigen Kirschblütenregen.' }, sakura),
    realm({ id: 'asgard', name: 'Asgard', realm: 'asgard', chest: 'ice', points: 4, accent: '#99d3e6', position: { x: 49, y: 29 }, lore: 'Eisfestung der Götter hinter dem Regenbogen.' }, asgard),
    realm({ id: 'xibalba', name: 'Xibalba', realm: 'xibalba', chest: 'jungle', points: 5, accent: '#659b66', position: { x: 66, y: 57 }, lore: 'Dschungeltempel über dem Tor zur Unterwelt.' }, xibalba),
    realm({ id: 'olympus', name: 'Olympus', realm: 'olympus', chest: 'magic', points: 6, accent: '#a1ddef', position: { x: 74, y: 29 }, lore: 'Säulenhallen auf dem Gipfel der Götter.' }, olympus),
    realm({ id: 'himmelszitadelle', name: 'Himmelszitadelle', realm: 'citadel', chest: 'royal', points: 7, accent: '#e7c575', position: { x: 85, y: 60 }, lore: 'Hier ruht die Wolkenkrone.' }, citadel),
  ],
  decider,
  jokers: defaultJokers,
  rules: { ...defaultRules },
  scenery: { ...defaultScenery },
};

export const kurzshow: Project = {
  ...wolkenkrone, id: 'wolkenkrone-kurz', name: 'WOLKENKRONE · Kurzshow', tagline: 'Drei Reiche · Eine Krone',
  islands: [
    { ...wolkenkrone.islands[0], points: 1, position: { x: 18, y: 58 } },
    { ...wolkenkrone.islands[3], points: 2, position: { x: 50, y: 32 } },
    { ...wolkenkrone.islands[6], points: 3, position: { x: 80, y: 58 } },
  ],
};

/** Kleine Vorlage für automatisierte Ende-zu-Ende-Tests (alle Prüfungsarten, kurze Zeiten). */
export const testShow: Project = {
  schemaVersion: 2, id: 'testshow', name: 'Testshow', tagline: 'Automatischer Durchlauf',
  teams,
  islands: [
    realm({ id: 'test-quiz', name: 'Quizinsel', realm: 'forest', chest: 'classic', points: 1 }, [
      { id: 'q1', kind: 'quiz', title: 'Schnellquiz', timeLimitSec: 15, intro: 'Eine Frage.', questions: [
        { id: 'farbe', prompt: 'Welche Farbe hat der Himmel bei klarem Wetter?', options: ['Grün', 'Blau', 'Rot', 'Gelb'], correct: 1 },
      ] },
    ]),
    realm({ id: 'test-buzzer', name: 'Buzzerinsel', realm: 'desert', chest: 'ancient', points: 2 }, [
      { id: 'b1', kind: 'buzzer', title: 'Schnellbuzzer', timeLimitSec: 20, target: 1, intro: 'Ein Treffer gewinnt.', questions: [
        { id: 'zwei', prompt: 'Was ist 1 + 1?', answer: 'Zwei' },
        { id: 'drei', prompt: 'Was ist 1 + 2?', answer: 'Drei' },
      ] },
    ]),
    realm({ id: 'test-finale', name: 'Testzitadelle', realm: 'citadel', chest: 'royal', points: 3 }, [
      { id: 'e1', kind: 'estimate', title: 'Schnellschätzung', timeLimitSec: 15, intro: 'Eine Schätzung.', questions: [
        { id: 'zehn', prompt: 'Wie viele Finger haben zwei Hände?', answer: 10, min: 0, max: 100 },
      ] },
      { id: 'c1', kind: 'challenge', title: 'Livechallenge', timeLimitSec: 20, intro: 'Live.', goal: 'Die Spielleitung entscheidet.' },
      { id: 'v1', kind: 'vote', title: 'Letzte Abstimmung', timeLimitSec: 15, intro: 'Geheim abstimmen – die Mehrheit zählt.', questions: [
        { id: 'urlaub', prompt: 'Wohin lieber in den Urlaub?', options: ['Ans Meer', 'In die Berge'] },
      ] },
    ]),
  ],
  decider,
  jokers: defaultJokers,
  rules: { ...defaultRules, countdownSec: 1 },
  scenery: { ...defaultScenery },
};

/** Beispielshow im deklarativen Knotenformat (siehe packages/content/shows/sternenfahrt.ts). */
export const sternenfahrt: Project = buildSternenfahrt(defaultJokers);

export const templates: Project[] = [wolkenkrone, kurzshow, sternenfahrt, testShow];
