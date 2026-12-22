import { type Cube, DIRS, add, eq, mod6, scale } from './hex.ts';

/** Sector [Di, Dj] (direcciones consecutivas): a*Di + b*Dj con a,b >= 0 y 1 <= a+b <= maxRange (incluye ambos rayos). */
export const sector = (di: number, dj: number, maxRange: number): Cube[] => {
  const out: Cube[] = [];
  for (let n = 1; n <= maxRange; n++) {
    for (let a = 0; a <= n; a++) {
      const v1 = scale(DIRS[mod6(di)], a);
      const v2 = scale(DIRS[mod6(dj)], n - a);
      out.push(add(v1, v2));
    }
  }
  return out;
};

export type Side = 'starboard' | 'port';

/** Offsets relativos del abanico lateral. A distancia n contiene n + 1 hexagonos. */
export const arcOffsets = (bow: number, side: Side, range: number): Cube[] =>
  side === 'starboard' ? sector(bow + 1, bow + 2, range) : sector(bow + 4, bow + 5, range);

export const arcHexes = (origin: Cube, bow: number, side: Side, range: number): Cube[] =>
  arcOffsets(bow, side, range).map((v) => add(origin, v));

export const inArc = (origin: Cube, bow: number, side: Side, range: number, target: Cube): boolean =>
  arcHexes(origin, bow, side, range).some((h) => eq(h, target));

/** Eje longitudinal del objetivo: k*D(d) por proa y k*D(d+3) por popa, k = 1..alcance (max. 3 => 6 hexagonos). */
export const enfiladeHexes = (target: Cube, targetBow: number, range: number): Cube[] => {
  const k = Math.min(range, 3);
  const out: Cube[] = [];
  for (let i = 1; i <= k; i++) {
    out.push(add(target, scale(DIRS[mod6(targetBow)], i)));
    out.push(add(target, scale(DIRS[mod6(targetBow + 3)], i)));
  }
  return out;
};

export const isEnfilade = (attacker: Cube, target: Cube, targetBow: number, attackerRange: number): boolean =>
  enfiladeHexes(target, targetBow, attackerRange).some((h) => eq(h, attacker));
