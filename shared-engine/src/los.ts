import { type Cube, cubeLine } from './hex.ts';

export type LandPredicate = (c: Cube) => boolean;

const clear = (line: Cube[], isLand: LandPredicate): boolean =>
  line.slice(1, -1).every((h) => !isLand(h));

/**
 * Linea de vision por cube_linedraw. Solo la tierra bloquea (los barcos no).
 * Si la linea pasa exactamente por una arista comun, basta con que uno de los dos hexagonos no sea tierra:
 * se trazan dos lineas (empate resuelto a cada lado) y vale con que una este despejada.
 */
export const hasLineOfSight = (from: Cube, to: Cube, isLand: LandPredicate): boolean =>
  clear(cubeLine(from, to, 1), isLand) || clear(cubeLine(from, to, -1), isLand);
