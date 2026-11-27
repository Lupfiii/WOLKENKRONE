import type { Realm } from '../contracts/index.js';

export const motifs: Record<Realm, { name: string; color: string }> = {
  forest: { name: 'Smaragdburg', color: '#70cf96' },
  desert: { name: 'Pyramiden', color: '#e4ab54' },
  sakura: { name: 'Pagoden', color: '#de90c9' },
  asgard: { name: 'Eisfestung', color: '#99d3e6' },
  xibalba: { name: 'Dschungeltempel', color: '#659b66' },
  olympus: { name: 'Säulentempel', color: '#a1ddef' },
  citadel: { name: 'Goldene Zitadelle', color: '#e7c575' },
};

/** Kartenposition in Prozent der 16:9-Bühne; ohne Vorgabe zwei versetzte Reihen (bis 12 Inseln lesbar). */
export function position(island: { position?: { x: number; y: number } }, index: number, count: number) {
  if (island.position) return island.position;
  return { x: 12 + index * 76 / Math.max(1, count - 1), y: index % 2 ? 32 : 59 };
}

const art = import.meta.glob<string>('./art/*.png', { eager: true, import: 'default', query: '?url' });
export function artwork(realm: Realm): string {
  return art[`./art/${realm}.png`] ?? '';
}
export const skyArt = (): string => art['./art/sky.png'] ?? '';
