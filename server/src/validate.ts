// Validacion estricta de todo lo que llega de los clientes: tipos, rangos y tamanos. Las reglas las aplica despues el motor.
import { type Action, fleetCost, type Ingot, MAX_SHIPS_PER_MATCH, MIN_SHIPS_TO_PLAY, type MoveStep, type Placement, SHIP_CLASSES, type ShipClass, STARTING_GOLD } from '../../shared-engine/src/index.ts';

const isInt = (x: unknown, lo: number, hi: number): x is number => Number.isInteger(x) && (x as number) >= lo && (x as number) <= hi;
const obj = (x: unknown): Record<string, unknown> | null => (x !== null && typeof x === 'object' && !Array.isArray(x) ? (x as Record<string, unknown>) : null);
const STEPS: readonly string[] = ['F', 'S', 'P'];
const INGOTS: readonly number[] = [50, 100, 150];

export const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const CODE_LENGTH = 6;
export const parseCode = (x: unknown): string | null => {
  if (typeof x !== 'string' || x.length > 16) return null;
  const c = x.trim().toUpperCase();
  return c.length === CODE_LENGTH && [...c].every((ch) => CODE_ALPHABET.includes(ch)) ? c : null;
};
export const parseToken = (x: unknown): string | null => (typeof x === 'string' && /^[0-9a-f]{48}$/.test(x) ? x : null);

export const parseAction = (x: unknown): Action | null => {
  const o = obj(x); if (!o) return null;
  switch (o.type) {
    case 'deployReserve':
      return isInt(o.slot, 0, 2) && isInt(o.reserveIndex, 0, 5) && isInt(o.cell, 0, 255) && isInt(o.heading, 0, 5)
        ? { type: 'deployReserve', slot: o.slot, reserveIndex: o.reserveIndex, captain: null, cell: o.cell, heading: o.heading } : null;
    case 'activate': return isInt(o.ship, 0, 63) ? { type: 'activate', ship: o.ship } : null;
    case 'move': {
      const s = o.steps;
      return Array.isArray(s) && s.length >= 1 && s.length <= 64 && s.every((k) => typeof k === 'string' && STEPS.includes(k))
        ? { type: 'move', steps: [...s] as MoveStep[] } : null;
    }
    case 'fire': return (o.side === 'port' || o.side === 'starboard') && isInt(o.target, 0, 63) ? { type: 'fire', side: o.side, target: o.target } : null;
    case 'board': return isInt(o.target, 0, 63) ? { type: 'board', target: o.target } : null;
    case 'load': {
      const i = o.ingots;
      return Array.isArray(i) && i.length >= 1 && i.length <= 12 && i.every((v) => INGOTS.includes(v as number)) ? { type: 'load', ingots: [...i] as Ingot[] } : null;
    }
    case 'explore': case 'repair': case 'endActivation': case 'pass': return { type: o.type };
    default: return null;
  }
};

/** Compra: de 3 a 6 barcos del catalogo sin pasarse de las 1600 monedas. */
export const parseFleet = (x: unknown): ShipClass[] | null => {
  const o = obj(x); const s = o?.ships;
  if (!Array.isArray(s) || s.length < MIN_SHIPS_TO_PLAY || s.length > MAX_SHIPS_PER_MATCH) return null;
  if (!s.every((c) => typeof c === 'string' && (SHIP_CLASSES as readonly string[]).includes(c))) return null;
  const fleet = [...s] as ShipClass[];
  return fleetCost(fleet) <= STARTING_GOLD ? fleet : null;
};

/** Despliegue: 3 barcos (indice en la compra, celda y rumbo). Sin capitanes de momento. */
export const parsePlacements = (x: unknown): Placement[] | null => {
  const p = obj(x)?.placements;
  if (!Array.isArray(p) || p.length !== 3) return null;
  const out: Placement[] = [];
  for (const e of p) {
    const o = obj(e);
    if (!o || !isInt(o.fleetIndex, 0, MAX_SHIPS_PER_MATCH - 1) || !isInt(o.cell, 0, 255) || !isInt(o.heading, 0, 5)) return null;
    out.push({ fleetIndex: o.fleetIndex, captain: null, cell: o.cell, heading: o.heading });
  }
  return out;
};
