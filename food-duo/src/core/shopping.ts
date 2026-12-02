// Einkaufsliste: Einheiten normalisieren, Mengen skalieren, kompatible Zutaten zusammenführen, Warengruppen.
import type { Ingredient, ShoppingItem } from './model';

type Dimension = 'mass' | 'volume' | 'count' | 'other';
interface UnitDef {
  dim: Dimension;
  factor: number; // Umrechnung auf Basiseinheit (g, ml, Stück)
  canonical: string;
}

const UNITS: Record<string, UnitDef> = {
  g: { dim: 'mass', factor: 1, canonical: 'g' },
  gr: { dim: 'mass', factor: 1, canonical: 'g' },
  gramm: { dim: 'mass', factor: 1, canonical: 'g' },
  kg: { dim: 'mass', factor: 1000, canonical: 'g' },
  kilo: { dim: 'mass', factor: 1000, canonical: 'g' },
  mg: { dim: 'mass', factor: 0.001, canonical: 'g' },
  ml: { dim: 'volume', factor: 1, canonical: 'ml' },
  cl: { dim: 'volume', factor: 10, canonical: 'ml' },
  dl: { dim: 'volume', factor: 100, canonical: 'ml' },
  l: { dim: 'volume', factor: 1000, canonical: 'ml' },
  liter: { dim: 'volume', factor: 1000, canonical: 'ml' },
  el: { dim: 'volume', factor: 15, canonical: 'ml' },
  tl: { dim: 'volume', factor: 5, canonical: 'ml' },
  tasse: { dim: 'volume', factor: 240, canonical: 'ml' },
  cup: { dim: 'volume', factor: 240, canonical: 'ml' },
  '': { dim: 'count', factor: 1, canonical: '' },
  stk: { dim: 'count', factor: 1, canonical: 'Stk.' },
  'stk.': { dim: 'count', factor: 1, canonical: 'Stk.' },
  stück: { dim: 'count', factor: 1, canonical: 'Stk.' },
  st: { dim: 'count', factor: 1, canonical: 'Stk.' },
  pck: { dim: 'count', factor: 1, canonical: 'Pck.' },
  'pck.': { dim: 'count', factor: 1, canonical: 'Pck.' },
  packung: { dim: 'count', factor: 1, canonical: 'Pck.' },
  dose: { dim: 'count', factor: 1, canonical: 'Dose' },
  bund: { dim: 'count', factor: 1, canonical: 'Bund' },
  prise: { dim: 'other', factor: 1, canonical: 'Prise' },
};

export function unitInfo(unit: string): UnitDef & { key: string } {
  const key = unit.trim().toLowerCase();
  const def = UNITS[key];
  if (def) {
    // Stück-ähnliche Einheiten sind nur untereinander gleichnamig kompatibel (Dose ≠ Bund).
    const countKey = def.dim === 'count' ? def.canonical : def.dim;
    return { ...def, key: countKey };
  }
  return { dim: 'other', factor: 1, canonical: unit.trim(), key: `other:${key}` };
}

/** Normalisierter Zutatenschlüssel: Kleinschreibung, ohne Klammern/Satzzeichen, einfache Plural-Reduktion. */
export function ingredientKey(name: string): string {
  let n = name
    .toLowerCase()
    .replace(/\(.*?\)/g, ' ')
    .replace(/[^a-zäöüß0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const words = n.split(' ').filter(w => !['frisch', 'frische', 'frischer', 'gehackt', 'gehackte', 'ca', 'etwas'].includes(w));
  n = words.join(' ');
  for (const [suffix, repl] of [['eln', 'el'], ['ern', 'er'], ['en', 'e'], ['n', ''], ['s', '']] as const) {
    if (n.length > 4 && n.endsWith(suffix)) {
      n = n.slice(0, -suffix.length) + repl;
      break;
    }
  }
  return n;
}

export function mergeKey(name: string, unit: string): string {
  return `${ingredientKey(name)}|${unitInfo(unit).key}`;
}

/** Wandelt eine Menge in die Basiseinheit; liefert null bei inkompatiblen Einheiten. */
export function toBase(qty: number, unit: string): { value: number; dim: Dimension; key: string } {
  const u = unitInfo(unit);
  return { value: qty * u.factor, dim: u.dim, key: u.key };
}

/** Lesbare Einheit für eine Basismenge (z. B. 1500 g → 1,5 kg). */
export function fromBase(value: number, unit: string): { qty: number; unit: string } {
  const u = unitInfo(unit);
  if (u.dim === 'mass') return value >= 1000 ? { qty: round(value / 1000), unit: 'kg' } : { qty: round(value), unit: 'g' };
  if (u.dim === 'volume') {
    if (value >= 1000) return { qty: round(value / 1000), unit: 'l' };
    if (['el', 'tl'].includes(unit.trim().toLowerCase())) return { qty: round(value / u.factor), unit: unit.trim().toUpperCase() };
    return { qty: round(value), unit: 'ml' };
  }
  return { qty: round(value), unit: u.canonical || unit.trim() };
}

function round(v: number): number {
  return Math.round(v * 100) / 100;
}

export function scaleQty(qty: number | null, factor: number): number | null {
  if (qty == null) return null;
  return round(qty * factor);
}

/**
 * Addiert zwei Mengen, sofern die Einheiten kompatibel sind (gleiche Dimension bzw. gleiche Stück-Einheit).
 * Gibt null zurück, wenn ein Zusammenführen nicht sinnvoll ist.
 */
export function addQuantities(
  a: { qty: number | null; unit: string },
  b: { qty: number | null; unit: string },
): { qty: number | null; unit: string } | null {
  const ua = unitInfo(a.unit);
  const ub = unitInfo(b.unit);
  if (ua.key !== ub.key) return null;
  if (a.qty == null && b.qty == null) return { qty: null, unit: a.unit };
  if (a.qty == null || b.qty == null) return null; // „etwas Salz“ + „5 g Salz“ bleibt getrennt
  if (ua.dim === 'mass' || ua.dim === 'volume') {
    const sum = a.qty * ua.factor + b.qty * ub.factor;
    // Gleiche Einheit bleibt erhalten (z. B. 2 EL + 1 EL = 3 EL)
    if (a.unit.trim().toLowerCase() === b.unit.trim().toLowerCase()) return { qty: round(a.qty + b.qty), unit: a.unit };
    return fromBase(sum, ua.canonical);
  }
  return { qty: round(a.qty + b.qty), unit: a.unit || b.unit };
}

export const GROUPS = [
  'Obst & Gemüse', 'Kühlregal', 'Fleisch & Fisch', 'Backwaren', 'Vorrat & Trockenware', 'Gewürze & Saucen',
  'Süßes & Snacks', 'Getränke', 'Tiefkühl', 'Sonstiges',
] as const;
export type Group = (typeof GROUPS)[number];

const GROUP_KEYWORDS: [Group, string[]][] = [
  ['Tiefkühl', ['tiefkühl', 'tk ', 'eiswürfel', 'gefroren']],
  ['Gewürze & Saucen', ['salz', 'pfeffer', 'paprikapulver', 'zimt', 'curry', 'kreuzkümmel', 'chili', 'sojasauce', 'sojasoße', 'ketchup', 'senf', 'mayo', 'essig', 'öl', 'gochujang', 'sriracha', 'oregano', 'basilikum getrocknet', 'muskat', 'vanille', 'brühe', 'fond', 'sesamöl', 'olivenöl', 'rapsöl', 'sonnenblumenöl', 'honig', 'sirup', 'gewürz', 'sauce', 'soße', 'miso', 'pesto', 'tahini']],
  ['Vorrat & Trockenware', ['mehl', 'zucker', 'reis', 'nudel', 'pasta', 'spaghetti', 'ramen', 'linsen', 'bohnen', 'kichererbsen', 'haferflocken', 'nüsse', 'mandeln', 'backpulver', 'natron', 'speisestärke', 'dose', 'kokosmilch', 'tomatenmark', 'passierte', 'couscous', 'quinoa', 'panko', 'paniermehl', 'sesam', 'erdnuss', 'gelatine']],
  ['Kühlregal', ['milch', 'butter', 'sahne', 'joghurt', 'quark', 'käse', 'feta', 'mozzarella', 'parmesan', 'ei', 'eier', 'frischkäse', 'schmand', 'crème', 'creme fraiche', 'tofu', 'hefe', 'skyr', 'burrata', 'ricotta', 'mascarpone']],
  ['Fleisch & Fisch', ['hähnchen', 'huhn', 'chicken', 'rind', 'hack', 'schwein', 'speck', 'bacon', 'wurst', 'schinken', 'lachs', 'thunfisch', 'garnelen', 'shrimps', 'fisch', 'pute', 'lamm', 'salami', 'chorizo']],
  ['Obst & Gemüse', ['apfel', 'banane', 'zitrone', 'limette', 'orange', 'beere', 'erdbeer', 'himbeer', 'heidelbeer', 'tomate', 'gurke', 'paprika', 'zwiebel', 'knoblauch', 'kartoffel', 'süßkartoffel', 'karotte', 'möhre', 'salat', 'spinat', 'brokkoli', 'zucchini', 'aubergine', 'pilz', 'champignon', 'avocado', 'ingwer', 'koriander', 'petersilie', 'basilikum', 'minze', 'frühlingszwiebel', 'lauch', 'mango', 'ananas', 'kohl', 'chili', 'kürbis', 'mais', 'trauben', 'feta-tomaten']],
  ['Backwaren', ['brot', 'brötchen', 'toast', 'baguette', 'wrap', 'tortilla', 'croissant', 'pita', 'naan', 'bagel', 'blätterteig', 'brioche']],
  ['Getränke', ['wasser', 'saft', 'cola', 'bier', 'wein', 'kaffee', 'tee', 'matcha', 'limo', 'sprudel', 'espresso']],
  ['Süßes & Snacks', ['schokolade', 'kekse', 'chips', 'nutella', 'gummibär', 'marshmallow', 'oreo', 'karamell', 'bonbon', 'kakao']],
];

export function guessGroup(name: string): Group {
  const n = ` ${name.toLowerCase()} `;
  for (const [group, words] of GROUP_KEYWORDS) {
    if (words.some(w => n.includes(w.length <= 3 ? ` ${w} ` : w))) return group;
  }
  return 'Sonstiges';
}

export interface ShoppingAddition {
  name: string;
  qty: number | null;
  unit: string;
  estCost: number | null;
  source: { id: string; title: string } | null;
}

/**
 * Erzeugt die hinzuzufügenden Zeilen für ein Rezept bei gewünschter Portionszahl.
 * Kosten: Zutatenpreise werden skaliert; ohne Zutatenpreise wird der Rezeptpreis gleichmäßig verteilt.
 */
export function recipeToShopping(
  recipe: { id: string; title: string; ingredients: Ingredient[]; servings: number; totalCost: number | null },
  servings: number,
): ShoppingAddition[] {
  const factor = servings / Math.max(1, recipe.servings);
  const anyPrice = recipe.ingredients.some(i => i.price != null);
  const share = !anyPrice && recipe.totalCost != null && recipe.ingredients.length > 0 ? (recipe.totalCost * factor) / recipe.ingredients.length : null;
  return recipe.ingredients.map(i => ({
    name: i.name,
    qty: scaleQty(i.qty, factor),
    unit: i.unit,
    estCost: anyPrice ? (i.price != null ? round(i.price * factor) : null) : share != null ? round(share) : null,
    source: { id: recipe.id, title: recipe.title },
  }));
}

export type MergePlan =
  | { kind: 'update'; id: string; qty: number | null; unit: string; estCost: number | null; sources: { id: string; title: string }[] }
  | { kind: 'create'; addition: ShoppingAddition; key: string; group: Group };

/** Plant das Zusammenführen neuer Zeilen mit einer bestehenden Liste (offene, nicht abgehakte Positionen). */
export function planMerge(existing: ShoppingItem[], additions: ShoppingAddition[]): MergePlan[] {
  const open = existing.filter(i => !i.checked).map(i => ({ ...i }));
  const plans: MergePlan[] = [];
  const pendingCreates: (MergePlan & { kind: 'create' })[] = [];
  for (const add of additions) {
    const key = mergeKey(add.name, add.unit);
    const target = open.find(i => mergeKey(i.name, i.unit) === key);
    if (target) {
      const sum = addQuantities({ qty: target.qty, unit: target.unit }, { qty: add.qty, unit: add.unit });
      if (sum) {
        target.qty = sum.qty;
        target.unit = sum.unit;
        target.estCost = target.estCost != null || add.estCost != null ? round((target.estCost ?? 0) + (add.estCost ?? 0)) : null;
        if (add.source && !target.sources.some(s => s.id === add.source!.id)) target.sources = [...target.sources, add.source];
        const prev = plans.findIndex(p => p.kind === 'update' && p.id === target.id);
        const plan: MergePlan = { kind: 'update', id: target.id, qty: target.qty, unit: target.unit, estCost: target.estCost, sources: target.sources };
        if (prev >= 0) plans[prev] = plan;
        else plans.push(plan);
        continue;
      }
    }
    const pending = pendingCreates.find(p => p.key === key);
    if (pending) {
      const sum = addQuantities({ qty: pending.addition.qty, unit: pending.addition.unit }, { qty: add.qty, unit: add.unit });
      if (sum) {
        pending.addition = {
          ...pending.addition,
          qty: sum.qty,
          unit: sum.unit,
          estCost: pending.addition.estCost != null || add.estCost != null ? round((pending.addition.estCost ?? 0) + (add.estCost ?? 0)) : null,
        };
        continue;
      }
    }
    const create = { kind: 'create' as const, addition: add, key, group: guessGroup(add.name) };
    pendingCreates.push(create);
    plans.push(create);
  }
  return plans;
}

export function formatQty(qty: number | null, unit: string): string {
  if (qty == null) return unit;
  const n = qty.toLocaleString('de-DE', { maximumFractionDigits: 2 });
  return unit ? `${n} ${unit}` : n;
}

export function shoppingTotals(items: ShoppingItem[]): { open: number; done: number; estOpen: number; estAll: number } {
  let open = 0;
  let done = 0;
  let estOpen = 0;
  let estAll = 0;
  for (const i of items) {
    if (i.checked || i.have) done++;
    else open++;
    if (i.estCost != null) {
      estAll += i.estCost;
      if (!i.checked && !i.have) estOpen += i.estCost;
    }
  }
  return { open, done, estOpen: round(estOpen), estAll: round(estAll) };
}

export function shoppingShareText(items: ShoppingItem[], duoName: string): string {
  const lines: string[] = [`🛒 Einkaufsliste · ${duoName}`, ''];
  for (const g of GROUPS) {
    const list = items.filter(i => i.group === g && !i.checked && !i.have);
    if (!list.length) continue;
    lines.push(g.toUpperCase());
    for (const i of list) lines.push(`☐ ${i.name}${i.qty != null || i.unit ? ` – ${formatQty(i.qty, i.unit)}` : ''}`);
    lines.push('');
  }
  lines.push('Erstellt mit FOOD DUO');
  return lines.join('\n');
}

const FRACTIONS: Record<string, number> = { '½': 0.5, '¼': 0.25, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3 };
const UNIT_RE = /^(kg|g|gr|gramm|mg|ml|cl|dl|l|liter|el|tl|stk\.?|stück|st\.?|pck\.?|packung|prise|prisen|dose|dosen|bund|tasse|tassen|cup)\b\.?/i;

/** Liest eine Zutatenzeile wie „200 g Mehl“, „1/2 TL Salz“, „2 Eier“, „Salz“. */
export function parseIngredientLine(line: string): { name: string; qty: number | null; unit: string } | null {
  let rest = line.replace(/^[\s•\-*–·]+/, '').trim();
  if (!rest) return null;
  let qty: number | null = null;
  const num = rest.match(/^(\d+\s+\d+\/\d+|\d+\/\d+|\d+(?:[.,]\d+)?|[½¼¾⅓⅔])\s*/);
  if (num) {
    const raw = num[1]!;
    if (FRACTIONS[raw] != null) qty = FRACTIONS[raw]!;
    else if (raw.includes('/')) {
      const parts = raw.split(/\s+/);
      const frac = parts.pop()!.split('/').map(Number);
      qty = (parts.length ? Number(parts[0]) : 0) + frac[0]! / (frac[1]! || 1);
    } else qty = Number(raw.replace(',', '.'));
    rest = rest.slice(num[0].length);
  }
  let unit = '';
  const u = rest.match(UNIT_RE);
  if (u && qty != null) {
    const key = u[1]!.toLowerCase().replace(/\.$/, '');
    unit = ({ gr: 'g', gramm: 'g', liter: 'l', stück: 'Stk.', stk: 'Stk.', st: 'Stk.', pck: 'Pck.', packung: 'Pck.', prisen: 'Prise', dosen: 'Dose', tassen: 'Tasse', el: 'EL', tl: 'TL' } as Record<string, string>)[key] ?? key;
    if (unit === 'prise') unit = 'Prise';
    if (unit === 'dose') unit = 'Dose';
    if (unit === 'bund') unit = 'Bund';
    if (unit === 'tasse') unit = 'Tasse';
    rest = rest.slice(u[0].length);
  }
  const name = rest.trim().replace(/^(von|vom)\s+/i, '');
  if (!name) return null;
  return { name: name.slice(0, 80), qty: qty != null && Number.isFinite(qty) ? Math.round(qty * 1000) / 1000 : null, unit };
}
