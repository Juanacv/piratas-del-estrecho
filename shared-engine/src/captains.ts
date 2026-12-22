import { SHIPS, type ShipClass, type ShipSpec } from './catalog.ts';

export type CaptainTrait = 'lobo_de_mar' | 'maestro_artillero' | 'casco_reforzado' | 'blindaje_roble' | 'contrabandista';
export const CAPTAIN_TRAITS: readonly CaptainTrait[] = ['lobo_de_mar', 'maestro_artillero', 'casco_reforzado', 'blindaje_roble', 'contrabandista'];

const roundHalfUp = (num: number, den: number): number => Math.floor((2 * num + den) / (2 * den));

export interface EffectiveStats {
  readonly maxHp: number; readonly basePa: number; readonly fireDmg: number;
  readonly defensePct: number; readonly hold: number;
  readonly range: number; readonly boardingDmg: number; readonly doubleBroadside: boolean;
}

/** Atributos del barco con el rasgo del capitan que tiene al lado (un capitan por barco). */
export const effectiveStats = (
  cls: ShipClass, trait?: CaptainTrait | null, catalog: Readonly<Record<ShipClass, ShipSpec>> = SHIPS,
): EffectiveStats => {
  const s: ShipSpec = catalog[cls];
  let { maxHp, basePa, fireDmg, defensePct, hold } = s;
  switch (trait) {
    case 'lobo_de_mar': basePa += 1; break;
    case 'maestro_artillero': fireDmg = roundHalfUp(fireDmg * 115, 100); break;
    case 'casco_reforzado': maxHp = roundHalfUp(maxHp * 120, 100); break;
    case 'blindaje_roble': defensePct += 5; break;
    case 'contrabandista': hold += 1; break;
    default: break;
  }
  return { maxHp, basePa, fireDmg, defensePct, hold, range: s.range, boardingDmg: s.boardingDmg, doubleBroadside: s.doubleBroadside };
};
