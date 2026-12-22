import type { Side } from './arcs.ts';

/** Todo en enteros (porcentajes) para evitar errores de coma flotante. */
export const DISTANCE_PCT: Readonly<Record<number, number>> = { 1: 100, 2: 66, 3: 33 };
export const ENFILADE_PCT = 150;

const roundHalfUp = (num: number, den: number): number => Math.floor((2 * num + den) / (2 * den));

/**
 * dano = round(ataqueEfectivo x factorDistancia x factorEnfilada x (1 - defensa/100)); medio hacia arriba.
 * Fuera de alcance (1..3) devuelve 0. Solo aplica a canonazos (el abordaje ignora la defensa).
 */
export const cannonDamage = (attack: number, dist: number, enfilade: boolean, defensePct: number): number => {
  const dm = DISTANCE_PCT[dist];
  if (dm === undefined) return 0;
  const num = attack * dm * (enfilade ? ENFILADE_PCT : 100) * (100 - defensePct);
  return roundHalfUp(num, 100 * 100 * 100);
};


export const FIRST_SHOT_PA = 2;
export const SECOND_SHOT_PA = 1;
export const BOARDING_MIN_PA = 2;

/**
 * Coste del siguiente disparo y si se permite. Solo Fragata y Galeon (doubleBroadside) pueden disparar los dos
 * costados en la misma activacion: 2 PA el primero + 1 PA el segundo (3 en total).
 */
export const nextShot = (
  remainingPa: number, doubleBroadside: boolean, firedSides: readonly Side[], side: Side,
): { allowed: boolean; cost: number } => {
  if (firedSides.includes(side)) return { allowed: false, cost: 0 };
  if (firedSides.length === 0) return { allowed: remainingPa >= FIRST_SHOT_PA, cost: FIRST_SHOT_PA };
  if (!doubleBroadside || firedSides.length >= 2) return { allowed: false, cost: 0 };
  return { allowed: remainingPa >= SECOND_SHOT_PA, cost: SECOND_SHOT_PA };
};

/** Abordaje: ambos barcos se infligen simultaneamente su dano de abordaje (50 % del ataque base), sin defensa. */
export const boardingExchange = (attackerHp: number, attackerBoarding: number, defenderHp: number, defenderBoarding: number) => {
  const attackerNewHp = Math.max(0, attackerHp - defenderBoarding);
  const defenderNewHp = Math.max(0, defenderHp - attackerBoarding);
  return { attackerNewHp, defenderNewHp, attackerSunk: attackerNewHp === 0, defenderSunk: defenderNewHp === 0 };
};
export const canBoard = (remainingPa: number, dist: number, alreadyBoarded: boolean): boolean =>
  !alreadyBoarded && dist === 1 && remainingPa >= BOARDING_MIN_PA;
