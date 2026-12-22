// Coordenadas hexagonales pointy-top. Almacenamiento odd-r (col, row); calculo en cubicas (x + y + z = 0).
export interface Cube { readonly x: number; readonly y: number; readonly z: number }
export interface Offset { readonly col: number; readonly row: number }

const z0 = (n: number): number => (n === 0 ? 0 : n); // evita -0
export const cube = (x: number, y: number, z: number): Cube => ({ x: z0(x), y: z0(y), z: z0(z) });

/** D0..D5 en sentido horario sobre la pantalla: E, SE, SO, O, NO, NE. */
export const DIRS: readonly Cube[] = [
  cube(1, -1, 0), cube(0, -1, 1), cube(-1, 0, 1), cube(-1, 1, 0), cube(0, 1, -1), cube(1, 0, -1),
];
export const DIR_NAMES = ['E', 'SE', 'SO', 'O', 'NO', 'NE'] as const;
export const mod6 = (n: number): number => ((n % 6) + 6) % 6;

export const add = (a: Cube, b: Cube): Cube => cube(a.x + b.x, a.y + b.y, a.z + b.z);
export const sub = (a: Cube, b: Cube): Cube => cube(a.x - b.x, a.y - b.y, a.z - b.z);
export const scale = (a: Cube, k: number): Cube => cube(a.x * k, a.y * k, a.z * k);
export const eq = (a: Cube, b: Cube): boolean => a.x === b.x && a.y === b.y && a.z === b.z;
export const key = (c: Cube): string => `${c.x},${c.z}`;

export const offsetToCube = ({ col, row }: Offset): Cube => {
  const x = col - (row - (row & 1)) / 2;
  return cube(x, -x - row, row);
};
export const cubeToOffset = (c: Cube): Offset => ({ col: c.x + (c.z - (c.z & 1)) / 2, row: c.z });

export const distance = (a: Cube, b: Cube): number =>
  Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y), Math.abs(a.z - b.z));

export const neighbor = (c: Cube, dir: number): Cube => add(c, DIRS[mod6(dir)]);
export const neighbors = (c: Cube): Cube[] => DIRS.map((d) => add(c, d));

export const BOARD_COLS = 16;
export const BOARD_ROWS = 16;
export const inBoard = (c: Cube): boolean => {
  const { col, row } = cubeToOffset(c);
  return col >= 0 && col < BOARD_COLS && row >= 0 && row < BOARD_ROWS;
};
/** Hexagono de borde (fila 0/15, columna 0/15): ahi no puede haber tierra. */
export const onBorder = (c: Cube): boolean => {
  const { col, row } = cubeToOffset(c);
  return col === 0 || col === BOARD_COLS - 1 || row === 0 || row === BOARD_ROWS - 1;
};

interface Frac { x: number; y: number; z: number }
export const cubeRound = (f: Frac): Cube => {
  let rx = Math.round(f.x), ry = Math.round(f.y), rz = Math.round(f.z);
  const dx = Math.abs(rx - f.x), dy = Math.abs(ry - f.y), dz = Math.abs(rz - f.z);
  if (dx > dy && dx > dz) rx = -ry - rz;
  else if (dy > dz) ry = -rx - rz;
  else rz = -rx - ry;
  return cube(rx, ry, rz);
};

/** cube_linedraw. `nudge` (+1 / -1) desplaza ligeramente los extremos para resolver empates en aristas. */
export const cubeLine = (a: Cube, b: Cube, nudge: 1 | -1 = 1): Cube[] => {
  const n = distance(a, b);
  if (n === 0) return [a];
  const e = { x: 1e-6 * nudge, y: 2e-6 * nudge, z: -3e-6 * nudge };
  const out: Cube[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    out.push(cubeRound({
      x: a.x + e.x + (b.x - a.x) * t,
      y: a.y + e.y + (b.y - a.y) * t,
      z: a.z + e.z + (b.z - a.z) * t,
    }));
  }
  return out;
};
