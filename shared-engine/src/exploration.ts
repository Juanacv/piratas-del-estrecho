import type { Ingot } from './boarding.ts';
import type { Terrain } from './base.ts';

export const EXPLORE_PA = 2;
export const NORMAL_ISLAND_INGOTS = 8; // manifiesto 1.0.19 (antes 6)
export const CENTRAL_ISLAND_INGOTS = 12;
/** Probabilidades de los lingotes (del GDD v2.x; el manifiesto 1.0.13 no las recoge): plata 50 %, oro 35 %, platino 15 %. */
export const INGOT_ODDS: readonly (readonly [Ingot, number])[] = [[50, 50], [100, 35], [150, 15]];

/** Desde aguas someras adyacentes a una isla neutral que nadie haya explorado, con al menos 2 PA. */
export const canExplore = (terrain: Terrain, adjacentToUnexploredIsland: boolean, remainingPa: number): boolean =>
  terrain === 'shallow' && adjacentToUnexploredIsland && remainingPa >= EXPLORE_PA;

export const rollIngot = (rng: () => number): Ingot => {
  const r = Math.min(99, Math.floor(rng() * 100));
  let acc = 0;
  for (const [v, p] of INGOT_ODDS) { acc += p; if (r < acc) return v; }
  return 50;
};
export const rollChest = (central: boolean, rng: () => number): Ingot[] =>
  Array.from({ length: central ? CENTRAL_ISLAND_INGOTS : NORMAL_ISLAND_INGOTS }, () => rollIngot(rng));
