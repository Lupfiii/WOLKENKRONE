// Erzeugt die Wappenbibliothek aus game-icons.net (CC BY 3.0, via npm @iconify-json/game-icons):
//  • packages/ui/crests/crests.svg   – SVG-Sprite (<symbol>), wird einmal geladen und gecacht
//  • packages/ui/crests/catalog.ts   – IDs, deutsche Namen, Gruppen (für Auswahl und Contracts)
// Aufruf: npm --prefix tools/assets run crests   (benötigt @iconify-json/game-icons als devDependency in tools/assets)
import { writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const require = createRequire(import.meta.url);
const set = require('@iconify-json/game-icons/icons.json');
const pkg = require('@iconify-json/game-icons/package.json');

// Kuratierte Auswahl: [Icon-Name in game-icons, deutscher Name]. Reihenfolge = Anzeige.
const groups = {
  'Tiere': [['wolf-head', 'Wolf'], ['wolf-howl', 'Heulender Wolf'], ['lion', 'Löwe'], ['tiger-head', 'Tiger'], ['bear-head', 'Bär'], ['polar-bear', 'Eisbär'],
    ['fox-head', 'Fuchs'], ['stag-head', 'Hirsch'], ['eagle-head', 'Adler'], ['eagle-emblem', 'Wappenadler'], ['barn-owl', 'Schleiereule'], ['owl', 'Eule'],
    ['raven', 'Rabe'], ['horse-head', 'Ross'], ['rabbit-head', 'Hase'], ['cat', 'Katze'], ['sitting-dog', 'Hund'], ['boar', 'Keiler'], ['bull-horns', 'Stier'],
    ['elephant-head', 'Elefant'], ['gorilla', 'Gorilla'], ['monkey', 'Affe'], ['penguin', 'Pinguin'], ['parrot-head', 'Papagei'], ['rooster', 'Hahn'],
    ['duck', 'Ente'], ['frog', 'Frosch'], ['turtle', 'Schildkröte'], ['snail', 'Schnecke'], ['octopus', 'Krake'], ['sperm-whale', 'Pottwal'],
    ['dolphin', 'Delfin'], ['shark-fin', 'Hai'], ['seahorse', 'Seepferdchen'], ['crab', 'Krabbe'], ['bee', 'Biene'], ['butterfly', 'Schmetterling'],
    ['ant', 'Ameise'], ['scorpion', 'Skorpion'], ['spider-alt', 'Spinne'], ['bat', 'Fledermaus'], ['snake', 'Schlange'], ['cobra', 'Kobra'], ['hedgehog', 'Igel']],
  'Fabelwesen': [['dragon-head', 'Drache'], ['double-dragon', 'Zwillingsdrachen'], ['dragon-spiral', 'Drachenspirale'], ['wyvern', 'Lindwurm'], ['hydra', 'Hydra'],
    ['griffin-symbol', 'Greif'], ['unicorn', 'Einhorn'], ['pegasus', 'Pegasus'], ['kraken-tentacle', 'Kraken'], ['sea-serpent', 'Seeschlange'],
    ['minotaur', 'Minotaurus'], ['cyclops', 'Zyklop'], ['centaur', 'Zentaur'], ['mermaid', 'Meerjungfrau'], ['troll', 'Troll'], ['fairy', 'Fee'],
    ['ghost', 'Geist'], ['werewolf', 'Werwolf'], ['vampire-dracula', 'Vampir'], ['imp-laugh', 'Kobold'], ['goblin-head', 'Goblin'], ['phoenix-head', 'Phönix']],
  'Elemente & Natur': [['flame', 'Flamme'], ['fluffy-flame', 'Feuerzunge'], ['snowflake-2', 'Schneeflocke'], ['lightning-arc', 'Blitzbogen'], ['heavy-lightning', 'Gewitter'],
    ['tornado', 'Wirbelsturm'], ['big-wave', 'Welle'], ['water-drop', 'Tropfen'], ['volcano', 'Vulkan'], ['mountains', 'Gebirge'], ['oak-leaf', 'Eichenblatt'],
    ['acorn', 'Eichel'], ['pine-tree', 'Tanne'], ['palm-tree', 'Palme'], ['sunflower', 'Sonnenblume'], ['rose', 'Rose'], ['lotus', 'Lotus'], ['clover', 'Kleeblatt'],
    ['cactus', 'Kaktus'], ['mushroom-house', 'Pilzhaus']],
  'Himmel & Weltraum': [['heraldic-sun', 'Wappensonne'], ['sun', 'Sonne'], ['moon', 'Mond'], ['evil-moon', 'Blutmond'], ['comet-spark', 'Komet'], ['ringed-planet', 'Ringplanet'],
    ['galaxy', 'Galaxie'], ['rocket', 'Rakete'], ['ufo', 'Ufo'], ['astronaut-helmet', 'Astronaut'], ['alien-stare', 'Alien'], ['meteor-impact', 'Meteor'], ['star-swirl', 'Sternwirbel']],
  'Ritter & Wappen': [['crenel-crown', 'Zinnenkrone'], ['crown-coin', 'Kronenmünze'], ['castle', 'Burg'], ['knight-banner', 'Ritterbanner'], ['chess-knight', 'Springer'],
    ['chess-king', 'König'], ['chess-queen', 'Dame'], ['crossed-swords', 'Gekreuzte Schwerter'], ['winged-sword', 'Flügelschwert'], ['battle-axe', 'Streitaxt'],
    ['bow-arrow', 'Pfeil und Bogen'], ['trident', 'Dreizack'], ['griffin-shield', 'Greifenschild'], ['dragon-shield', 'Drachenschild'], ['templar-shield', 'Kreuzschild'],
    ['tower-flag', 'Turmflagge'], ['visored-helm', 'Visierhelm'], ['laurel-crown', 'Lorbeerkranz']],
  'Magie & Mythen': [['crystal-ball', 'Kristallkugel'], ['wizard-staff', 'Zauberstab'], ['wizard-face', 'Zauberer'], ['magic-potion', 'Zaubertrank'], ['spell-book', 'Zauberbuch'],
    ['crystal-cluster', 'Kristalle'], ['rune-stone', 'Runenstein'], ['eye-of-horus', 'Horusauge'], ['ankh', 'Anch'], ['magic-swirl', 'Magiewirbel'], ['portal', 'Portal'],
    ['fairy-wand', 'Feenstab'], ['hourglass', 'Sanduhr'], ['yin-yang', 'Yin und Yang'], ['triquetra', 'Dreiknoten']],
  'Abenteuer & Spaß': [['pirate-captain', 'Piratenkapitän'], ['pirate-flag', 'Piratenflagge'], ['ship-wheel', 'Steuerrad'], ['anchor', 'Anker'], ['treasure-map', 'Schatzkarte'],
    ['compass', 'Kompass'], ['ninja-head', 'Ninja'], ['robot-golem', 'Roboter'], ['joystick', 'Joystick'], ['gamepad', 'Gamepad'], ['dice-fire', 'Feuerwürfel'],
    ['plastic-duck', 'Quietscheente'], ['pizza-slice', 'Pizza'], ['cupcake', 'Cupcake'], ['party-popper', 'Konfetti'], ['brain', 'Gehirn'], ['light-bulb', 'Geistesblitz'],
    ['trophy-cup', 'Pokal'], ['rocket-flight', 'Raketenstart'], ['banana', 'Banane'], ['top-hat', 'Zylinder'], ['sunglasses', 'Sonnenbrille'], ['guitar', 'Gitarre'],
    ['microphone', 'Mikrofon'], ['soccer-ball', 'Fußball']],
};

const catalog = [];
const missing = [];
let sprite = '';
const seen = new Set();
for (const [group, items] of Object.entries(groups)) {
  for (const [name, label] of items) {
    const icon = set.icons[name];
    if (!icon) { missing.push(name); continue; }
    if (seen.has(name)) continue;
    seen.add(name);
    const width = icon.width ?? set.width ?? 512, height = icon.height ?? set.height ?? 512;
    // Koordinaten auf eine Nachkommastelle runden (bei Wappengröße unsichtbar, spart rund die Hälfte der Dateigröße).
    // Jede gerundete Zahl bekommt ein Trennzeichen, sonst verschmelzen Folgen wie „14.6.04“ zu „14.60“.
    const body = icon.body.replace(/-?\d*\.\d+/g, value => ' ' + String(Math.round(Number(value) * 10) / 10)).replace(/ fill="currentColor"/g, '');
    sprite += `<symbol id="${name}" viewBox="0 0 ${width} ${height}">${body}</symbol>`;
    catalog.push({ id: `gi-${name}`, icon: name, label, group });
  }
}
const out = resolve('../../packages/ui/crests');
mkdirSync(out, { recursive: true });
writeFileSync(resolve(out, 'crests.svg'), `<svg xmlns="http://www.w3.org/2000/svg"><!-- game-icons.net (Lorc, Delapouite u. a.), CC BY 3.0, https://game-icons.net – via @iconify-json/game-icons ${pkg.version} -->${sprite}</svg>\n`);
writeFileSync(resolve(out, 'catalog.ts'), `// Automatisch erzeugt von tools/assets/build-crests.mjs – nicht von Hand bearbeiten.
// Quelle: game-icons.net (Lorc, Delapouite und weitere Mitwirkende), Lizenz CC BY 3.0, via @iconify-json/game-icons ${pkg.version}.
export const ICON_CREST_IDS = ${JSON.stringify(catalog.map(item => item.id))} as const;
export const ICON_CRESTS: readonly { id: (typeof ICON_CREST_IDS)[number]; icon: string; label: string; group: string }[] = ${JSON.stringify(catalog, null, 1)};
`);
console.log(`${catalog.length} Wappen erzeugt, ${missing.length} nicht gefunden${missing.length ? ': ' + missing.join(', ') : ''}.`);
