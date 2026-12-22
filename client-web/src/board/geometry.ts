// Geometria del tablero: centro de cada celda en el mundo 3D y conversion inversa (punto del plano -> celda).
// Hexagonos pointy-top en odd-r, como el motor: x = R*sqrt(3)*(col + 0.5*(row&1)), z = R*1.5*row. La pantalla mira hacia -z.
import { BOARD_COLS, BOARD_ROWS, cellOf, cube, HEX_RADIUS_WORLD, inBoard } from '@engine';

export const R = HEX_RADIUS_WORLD;
const SQ3 = Math.sqrt(3);

export const cellX = (cell: number): number => { const row = Math.floor(cell / BOARD_COLS), col = cell % BOARD_COLS; return R * SQ3 * (col + 0.5 * (row & 1)); };
export const cellZ = (cell: number): number => R * 1.5 * Math.floor(cell / BOARD_COLS);

/** Centro del tablero en el mundo. */
export const BOARD_CENTER = { x: (R * SQ3 * (BOARD_COLS - 0.5)) / 2, z: (R * 1.5 * (BOARD_ROWS - 1)) / 2 };

/** Rumbo del motor (D0 = E, sentido horario en pantalla) a rotacion sobre el eje Y de un modelo que mira a +x. */
export const headingToRot = (h: number): number => (-h * Math.PI) / 3;

/** Celda bajo un punto del plano y = 0, o null si queda fuera del tablero. */
export const pointToCell = (x: number, z: number): number | null => {
  const q = ((SQ3 / 3) * x - z / 3) / R;
  const r = ((2 / 3) * z) / R;
  const y = -q - r;
  let rx = Math.round(q), ry = Math.round(y), rz = Math.round(r);
  const dx = Math.abs(rx - q), dy = Math.abs(ry - y), dz = Math.abs(rz - r);
  if (dx > dy && dx > dz) rx = -ry - rz; else if (dy > dz) ry = -rx - rz; else rz = -rx - ry;
  const c = cube(rx, ry, rz);
  return inBoard(c) ? cellOf(c) : null;
};

/** Vertices de un hexagono pointy-top de radio r en el plano XZ (vertice hacia +z y -z). */
export const hexCorners = (r: number): [number, number][] =>
  Array.from({ length: 6 }, (_, k) => { const a = (Math.PI / 180) * (30 + 60 * k); return [r * Math.cos(a), r * Math.sin(a)] as [number, number]; });
