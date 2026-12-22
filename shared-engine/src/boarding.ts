import { type Cube, distance } from './hex.ts';
import type { Terrain } from './base.ts';

export type Ingot = 50 | 100 | 150; // plata, oro, platino
export interface BoardingResult { attackerHold: Ingot[]; defenderHold: Ingot[]; barrel: Ingot[] }
export const MAX_LOOT = 2;
export const MAX_PER_BARREL = 2;

const desc = (a: readonly Ingot[]): Ingot[] => [...a].sort((x, y) => y - x);

/**
 * Saqueo (solo si el atacante sobrevive): hasta 2 lingotes de MAYOR valor del atacado, uno por uno.
 * (A) hueco libre: entra directamente. (B) bodega llena y valor >= minimo del atacante: intercambio, el minimo va al barril.
 * (C) bodega llena y valor < todos: el lingote del atacado cae al barril y el atacante no cambia.
 */
export const resolveBoarding = (attacker: readonly Ingot[], attackerCapacity: number, defender: readonly Ingot[]): BoardingResult => {
  const sortedDef = desc(defender);
  const extracted = sortedDef.slice(0, MAX_LOOT);
  const attackerHold: Ingot[] = [...attacker];
  const barrel: Ingot[] = [];
  for (const ing of extracted) {
    if (attackerHold.length < attackerCapacity) { attackerHold.push(ing); continue; }
    const min = Math.min(...attackerHold) as Ingot;
    if (ing >= min) {
      attackerHold.splice(attackerHold.indexOf(min), 1);
      attackerHold.push(ing);
      barrel.push(min);
    } else barrel.push(ing);
  }
  return { attackerHold: desc(attackerHold), defenderHold: sortedDef.slice(extracted.length), barrel: desc(barrel) };
};

/** Hexagonos validos para el barril: mar profundo libre de barcos y barriles, a mas de 2 de ambas bases. */
export const barrelCandidates = (
  hexes: readonly Cube[], terrain: (c: Cube) => Terrain, baseCenters: readonly Cube[],
  occupiedByShip: (c: Cube) => boolean, occupiedByBarrel: (c: Cube) => boolean,
): Cube[] => hexes.filter((h) =>
  terrain(h) === 'deep' && !occupiedByShip(h) && !occupiedByBarrel(h) && baseCenters.every((b) => distance(b, h) > 2));

/** Eleccion aleatoria con generador inyectado (rng devuelve [0,1)), para poder reproducir partidas. */
export const pickBarrelHex = (candidates: readonly Cube[], rng: () => number): Cube | null =>
  candidates.length === 0 ? null : candidates[Math.min(candidates.length - 1, Math.floor(rng() * candidates.length))];

/** Recogida automatica pasando por el hexagono del barril o por uno adyacente (distancia <= 1), por 0 PA. */
export const canPickupBarrel = (ship: Cube, barrel: Cube): boolean => distance(ship, barrel) <= 1;
/** Se cargan los de mayor valor primero (supuesto: el manifiesto no fija el orden). El barril desaparece al vaciarse. */
export const pickupBarrel = (hold: readonly Ingot[], capacity: number, barrel: readonly Ingot[]): { hold: Ingot[]; barrel: Ingot[] } => {
  const free = Math.max(0, capacity - hold.length);
  const sorted = desc(barrel);
  return { hold: desc([...hold, ...sorted.slice(0, free)]), barrel: sorted.slice(free) };
};
