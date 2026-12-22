import { type Cube, distance } from './hex.ts';

export const BASE_CANNON_RANGE = 2;
export const inBaseCannonZone = (baseCenter: Cube, ship: Cube): boolean => distance(baseCenter, ship) <= BASE_CANNON_RANGE;

/** Al terminar la activacion de un barco enemigo dentro de la zona: pierde ceil(50 % de sus PV maximos). */
export const baseCannonStrike = (hp: number, maxHp: number): { damage: number; newHp: number; sunk: boolean } => {
  const damage = Math.ceil(maxHp / 2);
  const newHp = Math.max(0, hp - damage);
  return { damage, newHp, sunk: newHp === 0 };
};

/** Estado de advertencia (modelo danado): <= 50 % de los PV maximos. */
export const isDamaged = (hp: number, maxHp: number): boolean => hp * 2 <= maxHp;

export type Terrain = 'deep' | 'shallow' | 'land' | 'base';
export type RepairPlace = 'island' | 'ownBase';
export const REPAIR_AMOUNT: Readonly<Record<RepairPlace, number>> = { island: 15, ownBase: 30 };

/** Solo en aguas someras; el barco no debe haber disparado, abordado, explorado ni movido (activacion completa). */
export const canRepair = (terrain: Terrain, usedAnyAction: boolean, hp: number, maxHp: number): boolean =>
  terrain === 'shallow' && !usedAnyAction && hp < maxHp;
export const repairHp = (hp: number, maxHp: number, place: RepairPlace): number => Math.min(maxHp, hp + REPAIR_AMOUNT[place]);
