// Tablero indexado por celda (0..255 = row * 16 + col): tablas precalculadas y busqueda rapida con enteros.
// `fastSearch` da los mismos costes que `search` (movement.ts); hay una prueba que lo comprueba.
import { BOARD_COLS, BOARD_ROWS, type Cube, cubeToOffset, distance, inBoard, neighbor, offsetToCube } from './hex.ts';

export const CELLS = BOARD_COLS * BOARD_ROWS;
export const cellOf = (c: Cube): number => { const o = cubeToOffset(c); return o.row * BOARD_COLS + o.col; };
export const cubeOf = (cell: number): Cube => CUBES[cell];
const CUBES: readonly Cube[] = Array.from({ length: CELLS }, (_, i) => offsetToCube({ col: i % BOARD_COLS, row: Math.floor(i / BOARD_COLS) }));

/** NEIGHBOR[cell * 6 + dir] = celda vecina o -1 fuera del tablero. */
export const NEIGHBOR = new Int16Array(CELLS * 6);
for (let c = 0; c < CELLS; c++) for (let d = 0; d < 6; d++) {
  const n = neighbor(CUBES[c], d);
  NEIGHBOR[c * 6 + d] = inBoard(n) ? cellOf(n) : -1;
}
const DIST = new Uint8Array(CELLS * CELLS);
for (let a = 0; a < CELLS; a++) for (let b = 0; b < CELLS; b++) DIST[a * CELLS + b] = distance(CUBES[a], CUBES[b]);
export const cellDistance = (a: number, b: number): number => DIST[a * CELLS + b];
export const neighborCells = (c: number): number[] => {
  const out: number[] = [];
  for (let d = 0; d < 6; d++) { const n = NEIGHBOR[c * 6 + d]; if (n >= 0) out.push(n); }
  return out;
};

/** Estado de movimiento = cell * 18 + rumbo * 3 + rectoAcum (0..2). */
export const MOVE_STATES = CELLS * 18;
export const UNREACHED = 127;
export interface FastSearch { readonly cost: Int8Array; readonly prev: Int16Array; readonly states: number[] }

/** Dijkstra por cubos de coste. `enter[cell]` = coste de entrar (1, 2) o 0 si es infranqueable. */
export const fastSearch = (cell: number, heading: number, straight: number, pa: number, enter: Uint8Array): FastSearch => {
  const cost = new Int8Array(MOVE_STATES).fill(UNREACHED);
  const prev = new Int16Array(MOVE_STATES).fill(-1);
  const states: number[] = [];
  const buckets: number[][] = Array.from({ length: pa + 1 }, () => []);
  const s0 = cell * 18 + heading * 3 + straight;
  cost[s0] = 0; buckets[0].push(s0);
  const relax = (to: number, c: number, from: number): void => {
    if (c <= pa && c < cost[to]) { cost[to] = c; prev[to] = from; buckets[c].push(to); }
  };
  for (let c = 0; c <= pa; c++) {
    const b = buckets[c];
    for (let i = 0; i < b.length; i++) { // el cubo puede crecer mientras se recorre (giros libres)
      const s = b[i];
      if (cost[s] !== c) continue;
      states.push(s);
      const st = s % 3, h = ((s - st) / 3) % 6, cl = Math.floor(s / 18);
      const n = NEIGHBOR[cl * 6 + h];
      if (n >= 0 && enter[n] > 0) relax(n * 18 + h * 3 + Math.min(2, st + 1), c + enter[n], s);
      const tc = st === 2 ? 0 : 1;
      relax(cl * 18 + ((h + 1) % 6) * 3, c + tc, s);
      relax(cl * 18 + ((h + 5) % 6) * 3, c + tc, s);
    }
  }
  return { cost, prev, states };
};

/** Pasos elementales de una ruta: avanzar, virar a estribor (+60) o a babor (-60). */
export type MoveStep = 'F' | 'S' | 'P';
export const stepsTo = (r: FastSearch, state: number): MoveStep[] => {
  const out: MoveStep[] = [];
  for (let s = state; r.prev[s] >= 0; s = r.prev[s]) {
    const p = r.prev[s];
    if (Math.floor(p / 18) !== Math.floor(s / 18)) out.push('F');
    else out.push(Math.floor((s % 18) / 3) === (Math.floor((p % 18) / 3) + 1) % 6 ? 'S' : 'P');
  }
  return out.reverse();
};
