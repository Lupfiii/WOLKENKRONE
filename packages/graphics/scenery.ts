import type { Project } from '../contracts/index.js';

export type Island = Project['islands'][number];
export const motifs: Record<Island['realm'], { name: string; color: string }> = {
  forest: { name: 'Smaragdburg', color: '#70cf96' },
  desert: { name: 'Pyramiden', color: '#e4ab54' },
  sakura: { name: 'Pagoden', color: '#de90c9' },
  asgard: { name: 'Eisfestung', color: '#99d3e6' },
  xibalba: { name: 'Dschungeltempel', color: '#659b66' },
  olympus: { name: 'Säulentempel', color: '#a1ddef' },
  citadel: { name: 'Goldene Zitadelle', color: '#e7c575' },
};

export function position(island: Island, index: number, count: number) {
  if (island.position) return island.position;
  // Two staggered rows keep older libraries with up to twelve islands readable.
  return { x: 12 + index * 76 / (count - 1), y: index % 2 ? 32 : 59 };
}

export function artwork(realm: Island['realm']) {
  return new URL(`./art/${realm}.png`, import.meta.url).href;
}
