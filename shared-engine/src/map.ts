// Generador de mapas: 2 bases en esquinas al azar, isla central (3 tierras, 12 lingotes) y 6 normales (2-3 tierras, 6 lingotes).
import type { Terrain } from './base.ts';
import type { Ingot } from './boarding.ts';
import { onBorder } from './hex.ts';
import { CELLS, cellDistance, cubeOf, neighborCells } from './grid.ts';
import { randInt } from './rng.ts';

export interface Island {
  readonly id: number; readonly central: boolean; readonly land: readonly number[]; readonly shallows: readonly number[];
  explored: boolean;
  /** Lingotes que quedan en el cofre. Vacio hasta que alguien explora (el contenido se sortea al abrirlo). */
  chest: Ingot[];
}
export interface GameMap {
  readonly terrain: readonly Terrain[];
  /** Isla a la que pertenecen la tierra y las someras de cada celda; -1 si ninguna. */
  readonly islandOf: readonly number[];
  readonly islands: Island[];
  readonly bases: readonly [number, number];
}
export interface MapConfig {
  readonly normalIslands: number;
  readonly minLandGap: number;      // distancia minima entre tierras de islas distintas (4 => siempre queda canal)
  readonly minBaseGap: number;      // distancia minima tierra - penon de base (5 => someras fuera de la zona roja)
  readonly maxUnfairness: number;   // diferencia maxima, en hex, entre las distancias medias de cada base a las islas
}
export const DEFAULT_MAP_CONFIG: MapConfig = { normalIslands: 6, minLandGap: 4, minBaseGap: 5, maxUnfairness: 0.5 };

/** Penones de base en las 4 esquinas, a 1 hex del borde para que quepan sus 6 aguas someras. */
export const BASE_CORNERS: readonly number[] = [1 * 16 + 1, 1 * 16 + 14, 14 * 16 + 1, 14 * 16 + 14]; // NO, NE, SO, SE

const landCells = Array.from({ length: CELLS }, (_, i) => i).filter((c) => !onBorder(cubeOf(c)));
const isFree = (c: number, used: readonly number[], gap: number): boolean => used.every((u) => cellDistance(u, c) >= gap);

const growIsland = (start: number, size: number, ok: (c: number) => boolean, rng: () => number): number[] | null => {
  if (!ok(start)) return null;
  const land = [start];
  while (land.length < size) {
    const opts = [...new Set(land.flatMap(neighborCells))].filter((c) => !land.includes(c) && ok(c));
    if (opts.length === 0) return null;
    land.push(opts[randInt(rng, opts.length)]);
  }
  return land;
};

const tryMap = (rng: () => number, cfg: MapConfig): GameMap | null => {
  const b1 = randInt(rng, 4); const b2 = (b1 + 1 + randInt(rng, 3)) % 4;
  const bases: [number, number] = [BASE_CORNERS[b1], BASE_CORNERS[b2]];
  const lands: number[][] = [];
  const ok = (c: number): boolean =>
    !onBorder(cubeOf(c)) && isFree(c, bases, cfg.minBaseGap) && isFree(c, lands.flat(), cfg.minLandGap);
  const central = growIsland([7 * 16 + 7, 7 * 16 + 8, 8 * 16 + 7, 8 * 16 + 8][randInt(rng, 4)], 3, ok, rng);
  if (!central) return null;
  lands.push(central);
  for (let i = 0; i < cfg.normalIslands; i++) {
    let placed: number[] | null = null;
    for (let t = 0; t < 60 && !placed; t++) placed = growIsland(landCells[randInt(rng, landCells.length)], 2 + randInt(rng, 2), ok, rng);
    if (!placed) return null;
    lands.push(placed);
  }
  const toBase = (base: number): number =>
    lands.reduce((s, l) => s + Math.min(...l.map((c) => cellDistance(c, base))), 0) / lands.length;
  if (Math.abs(toBase(bases[0]) - toBase(bases[1])) > cfg.maxUnfairness) return null;

  const terrain: Terrain[] = Array<Terrain>(CELLS).fill('deep');
  const islandOf = Array<number>(CELLS).fill(-1);
  for (const b of bases) { for (const n of neighborCells(b)) terrain[n] = 'shallow'; terrain[b] = 'base'; }
  const islands = lands.map((land, id): Island => {
    const shallows = [...new Set(land.flatMap(neighborCells))].filter((c) => !land.includes(c));
    for (const c of shallows) { terrain[c] = 'shallow'; islandOf[c] = id; }
    for (const c of land) { terrain[c] = 'land'; islandOf[c] = id; }
    return { id, central: id === 0, land, shallows, explored: false, chest: [] };
  });
  return { terrain, islandOf, islands, bases };
};

export const generateMap = (rng: () => number, cfg: MapConfig = DEFAULT_MAP_CONFIG): GameMap => {
  for (let i = 0; i < 20000; i++) { const m = tryMap(rng, cfg); if (m) return m; }
  throw new Error('no se ha podido generar un mapa con esta configuracion');
};
