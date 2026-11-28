// Alle Inhaltspakete der Fragendatenbank (Rohdaten, Validierung in bank/index.ts). Neue Pakete hier eintragen.
import geografie from './packs/geografie.js';
import geschichte from './packs/geschichte.js';
import natur from './packs/natur.js';
import weltraum from './packs/weltraum.js';
import wissenschaft from './packs/wissenschaft.js';

export const rawBank: unknown[] = [
  ...geografie, ...geschichte, ...natur, ...weltraum, ...wissenschaft,
];
