// Partida completa: despliegue, rondas, activaciones, reservas y recuento. Estado serializable en JSON; `act` valida y muta.
import { inArc, isEnfilade, type Side } from './arcs.ts';
import { baseCannonStrike, BASE_CANNON_RANGE, canRepair, repairHp } from './base.ts';
import { barrelCandidates, type Ingot, MAX_PER_BARREL, pickBarrelHex, pickupBarrel, resolveBoarding } from './boarding.ts';
import { type CaptainTrait, effectiveStats, type EffectiveStats } from './captains.ts';
import { GRACE_ROUNDS, WIN_BONUS, type Inventory, MAX_ACTIVE_SHIPS, MAX_ROUNDS, removeSunkShips, type ShipClass, SHIPS, type ShipSpec, validateLoadout } from './catalog.ts';
import { boardingExchange, canBoard, cannonDamage, nextShot } from './combat.ts';
import { CENTRAL_ISLAND_INGOTS, EXPLORE_PA, NORMAL_ISLAND_INGOTS, rollChest } from './exploration.ts';
import { CELLS, cellDistance, cellOf, cubeOf, type MoveStep, NEIGHBOR, neighborCells } from './grid.ts';
import { mod6 } from './hex.ts';
import { hasLineOfSight } from './los.ts';
import { DEFAULT_MAP_CONFIG, type GameMap, generateMap, type Island, type MapConfig } from './map.ts';
import { nextRandom, randInt, type RngState } from './rng.ts';
import { compareScores, finalScore, type ScoreInput } from './scoring.ts';
import { activationPa, windChangesAtRound } from './wind.ts';

export type PlayerId = 0 | 1;
export const rivalOf = (p: PlayerId): PlayerId => (p === 0 ? 1 : 0);

/**
 * Lo unico que se puede cambiar sin tocar el codigo: el catalogo (para probar equilibrio con bots sin modificar el oficial)
 * y la generacion del mapa. Las demas reglas son las del manifiesto.
 */
export interface Rules {
  readonly catalog: Readonly<Record<ShipClass, ShipSpec>>;
  readonly map: MapConfig;
}
export const DEFAULT_RULES: Rules = { catalog: SHIPS, map: DEFAULT_MAP_CONFIG };
/** Ronda en la que se regeneran los tesoros de la mitad de las islas (manifiesto 1.0.21, refill_round). */
export const REFILL_ROUND = 8;
/** Lingotes del cofre de una isla. */
export const chestSize = (isl: Pick<Island, 'central'>): number => (isl.central ? CENTRAL_ISLAND_INGOTS : NORMAL_ISLAND_INGOTS);
/** Jugador que abre la ronda: el Jugador 1 las impares y el Jugador 2 las pares (manifiesto 1.0.18). */
export const firstPlayer = (round: number): PlayerId => (round % 2 === 0 ? 1 : 0);

export interface PlayerSetup {
  readonly active: readonly ShipClass[]; readonly reserve: readonly ShipClass[];
  /** Mazo de capitanes disponible en esta partida. */
  readonly captains: readonly CaptainTrait[];
}
export interface Ship {
  readonly id: number; readonly owner: PlayerId; readonly slot: number; readonly cls: ShipClass; readonly captain: CaptainTrait | null;
  readonly stats: EffectiveStats;
  cell: number; heading: number; hp: number; hold: Ingot[]; sunk: boolean; activatedRound: number;
}
export interface Player {
  fleet: ShipClass[];             // barcos comprados aun sin desplegar (solo fase de despliegue)
  reserve: ShipClass[];
  captains: CaptainTrait[];       // libres; los hundidos no vuelven durante la partida
  slots: (number | null)[];       // id del barco vivo en cada hueco
  deposited: Ingot[];
  lost: ShipClass[];
  usedReserve: number;
}
export interface Activation {
  readonly ship: number; pa: number; straight: number;
  firedSides: Side[]; boarded: boolean; explored: boolean; moved: boolean;
}
export interface Barrel { readonly cell: number; ingots: Ingot[] }
export interface GameState {
  readonly rules: Rules; readonly rng: RngState; readonly map: GameMap;
  phase: 'deploy' | 'play' | 'over';
  round: number; current: PlayerId; wind: number;
  readonly players: readonly [Player, Player];
  readonly ships: Ship[]; barrels: Barrel[];
  activation: Activation | null;
  passedRound: [number, number];  // ronda en la que cada jugador ha pasado (ya no activa mas barcos en ella)
  lastRound: number;              // se adelanta con la ronda de gracia
  refilled: number[];             // islas regeneradas en el ultimo reabastecimiento (informacion publica)
  winner: PlayerId | 'draw' | null;
}

export type Action =
  | { type: 'deployReserve'; slot: number; reserveIndex: number; captain: CaptainTrait | null; cell: number; heading: number }
  | { type: 'activate'; ship: number }
  | { type: 'move'; steps: readonly MoveStep[] }
  | { type: 'fire'; side: Side; target: number }
  | { type: 'board'; target: number }
  | { type: 'explore' }
  | { type: 'load'; ingots: readonly Ingot[] }
  | { type: 'repair' }
  | { type: 'endActivation' }
  /** Pasar: el jugador no activa mas barcos en esta ronda (los que no se activaron cuentan como pasados). */
  | { type: 'pass' };

export type GameEvent =
  | { type: 'moved'; ship: number; cell: number; heading: number }
  | { type: 'unloaded'; ship: number; ingots: Ingot[] }
  | { type: 'pickedBarrel'; ship: number; cell: number; ingots: Ingot[] }
  | { type: 'fired'; ship: number; target: number; damage: number; enfilade: boolean; distance: number }
  | { type: 'boarded'; ship: number; target: number; damageDealt: number; damageTaken: number; looted: number }
  | { type: 'barrel'; cell: number; ingots: Ingot[] }
  | { type: 'explored'; ship: number; island: number; chest: Ingot[] }
  | { type: 'loaded'; ship: number; island: number; ingots: Ingot[] }
  | { type: 'repaired'; ship: number; hp: number }
  | { type: 'baseCannon'; ship: number; damage: number }
  | { type: 'sunk'; ship: number; cause: 'cannon' | 'boarding' | 'base'; lost: Ingot[] }
  | { type: 'deployed'; ship: number }
  | { type: 'wind'; wind: number }
  | { type: 'refill'; islands: number[] }
  | { type: 'over'; winner: PlayerId | 'draw' };

export class RuleError extends Error {}
const need = (cond: boolean, msg: string): void => { if (!cond) throw new RuleError(msg); };

// Hasta el despliegue todos los barcos comprados estan en `fleet`; al desplegar, los 3 elegidos van a los huecos y el resto a la reserva.
const newPlayer = (s: PlayerSetup): Player => ({
  fleet: [...s.active, ...s.reserve], reserve: [], captains: [...s.captains],
  slots: Array<number | null>(MAX_ACTIVE_SHIPS).fill(null), deposited: [], lost: [], usedReserve: 0,
});

export const createGame = (seed: number, setups: readonly [PlayerSetup, PlayerSetup], rules: Rules = DEFAULT_RULES): GameState => {
  for (const s of setups) { const v = validateLoadout(s); need(v.ok, v.reason ?? 'flota no valida'); }
  const rng: RngState = { s: seed | 0 };
  const map = generateMap(() => nextRandom(rng), rules.map);
  return {
    rules, rng, map, phase: 'deploy', round: 0, current: 0, wind: 0,
    players: [newPlayer(setups[0]), newPlayer(setups[1])],
    ships: [], barrels: [], activation: null, passedRound: [0, 0], lastRound: MAX_ROUNDS, refilled: [], winner: null,
  };
};

// ---------- consultas ----------
export const shipAt = (g: GameState, cell: number): Ship | undefined => g.ships.find((s) => !s.sunk && s.cell === cell);
export const shipsOf = (g: GameState, p: PlayerId): Ship[] => g.ships.filter((s) => !s.sunk && s.owner === p);
export const isOwnBaseShallow = (g: GameState, p: PlayerId, cell: number): boolean => cellDistance(g.map.bases[p], cell) === 1;
/** Isla neutral a cuyas aguas someras pertenece la celda. */
export const islandAtShallow = (g: GameState, cell: number): Island | null =>
  g.map.terrain[cell] === 'shallow' && g.map.islandOf[cell] >= 0 ? g.map.islands[g.map.islandOf[cell]] : null;
/** Coste de entrar en cada celda: 1 profundo, 2 someras, 0 infranqueable (tierra, penon o barco vivo). */
export const enterCosts = (g: GameState): Uint8Array => {
  const out = new Uint8Array(CELLS);
  for (let c = 0; c < CELLS; c++) out[c] = g.map.terrain[c] === 'deep' ? 1 : g.map.terrain[c] === 'shallow' ? 2 : 0;
  for (const s of g.ships) if (!s.sunk) out[s.cell] = 0;
  return out;
};
const blocksSight = (g: GameState) => (c: { x: number; y: number; z: number }): boolean => {
  const cell = cellOf(c); const t = g.map.terrain[cell];
  return t === 'land' || t === 'base';
};
/** Dano previsto de un disparo, o null si el objetivo no esta en el abanico, alcance o linea de vision. */
export const shotPreview = (g: GameState, from: Ship, side: Side, target: Ship): { damage: number; enfilade: boolean; distance: number } | null => {
  const a = cubeOf(from.cell), t = cubeOf(target.cell);
  if (!inArc(a, from.heading, side, from.stats.range, t) || !hasLineOfSight(a, t, blocksSight(g))) return null;
  const distance = cellDistance(from.cell, target.cell);
  const enfilade = isEnfilade(a, t, target.heading, from.stats.range);
  return { damage: cannonDamage(from.stats.fireDmg, distance, enfilade, target.stats.defensePct), enfilade, distance };
};
export const scoreInput = (g: GameState, p: PlayerId): ScoreInput => ({
  depositedInBase: g.players[p].deposited,
  onSurvivingShips: shipsOf(g, p).flatMap((s) => s.hold),
  fleetValueAfloat: shipsOf(g, p).reduce((v, s) => v + g.rules.catalog[s.cls].cost, 0),
});
export const scoreOf = (g: GameState, p: PlayerId): number => finalScore(scoreInput(g, p));

// ---------- despliegue ----------
export interface Placement { readonly fleetIndex: number; readonly captain: CaptainTrait | null; readonly cell: number; readonly heading: number }

const spawnShip = (g: GameState, p: PlayerId, slot: number, cls: ShipClass, captain: CaptainTrait | null, cell: number, heading: number): Ship => {
  const pl = g.players[p];
  need(isOwnBaseShallow(g, p, cell), 'hay que desplegar en las aguas someras de la base propia');
  need(!shipAt(g, cell), 'el hexagono esta ocupado');
  need(Number.isInteger(heading) && heading >= 0 && heading < 6, 'rumbo no valido');
  if (captain) {
    const i = pl.captains.indexOf(captain);
    need(i >= 0, 'capitan no disponible');
    pl.captains.splice(i, 1);
  }
  const stats = effectiveStats(cls, captain, g.rules.catalog);
  const ship: Ship = { id: g.ships.length, owner: p, slot, cls, captain, stats, cell, heading, hp: stats.maxHp, hold: [], sunk: false, activatedRound: 0 };
  g.ships.push(ship); pl.slots[slot] = ship.id;
  return ship;
};

/**
 * Pre-fase de despliegue: el jugador elige 3 de sus barcos comprados (`fleetIndex`), uno por hueco (posicion en la lista),
 * y los coloca en las aguas someras de su base. Los demas pasan a la reserva. Con ambos desplegados empieza la ronda 1.
 */
export const deployFleet = (g: GameState, p: PlayerId, placements: readonly Placement[]): GameEvent[] => {
  need(g.phase === 'deploy', 'no es la fase de despliegue');
  const pl = g.players[p];
  need(pl.fleet.length > 0, 'la flota ya esta desplegada');
  need(placements.length === MAX_ACTIVE_SHIPS && new Set(placements.map((x) => x.fleetIndex)).size === MAX_ACTIVE_SHIPS
    && placements.every((x) => pl.fleet[x.fleetIndex] !== undefined), 'hay que colocar los 3 barcos');
  need(new Set(placements.map((x) => x.cell)).size === MAX_ACTIVE_SHIPS, 'dos barcos en el mismo hexagono');
  const caps = [...pl.captains];
  for (const x of placements) {
    need(isOwnBaseShallow(g, p, x.cell) && x.heading >= 0 && x.heading < 6, 'posicion no valida');
    if (x.captain) { const i = caps.indexOf(x.captain); need(i >= 0, 'capitan no disponible'); caps.splice(i, 1); }
  }
  const ev: GameEvent[] = [];
  placements.forEach((x, slot) => ev.push({ type: 'deployed', ship: spawnShip(g, p, slot, pl.fleet[x.fleetIndex], x.captain, x.cell, x.heading).id }));
  const chosen = new Set(placements.map((x) => x.fleetIndex));
  pl.reserve = pl.fleet.filter((_, i) => !chosen.has(i));
  pl.fleet = [];
  if (g.players.every((q) => q.fleet.length === 0)) { g.phase = 'play'; startRound(g, 1, ev); }
  return ev;
};

// ---------- flujo de rondas ----------
const isAnnihilated = (g: GameState, p: PlayerId): boolean => shipsOf(g, p).length === 0 && g.players[p].reserve.length === 0;

const finish = (g: GameState, ev: GameEvent[]): void => {
  const d = compareScores(scoreInput(g, 0), scoreInput(g, 1));
  g.phase = 'over'; g.activation = null; g.winner = d > 0 ? 0 : d < 0 ? 1 : 'draw';
  ev.push({ type: 'over', winner: g.winner });
};
/** Distancia media de unas islas a una base (desde la tierra mas cercana). */
export const meanIslandDistance = (g: GameState, ids: readonly number[], base: number): number =>
  ids.reduce((s, id) => s + Math.min(...g.map.islands[id].land.map((c) => cellDistance(c, base))), 0) / ids.length;
/**
 * Islas que se regeneran: la mitad (3 de 7), al azar entre las combinaciones cuya distancia media a las dos bases difiere
 * como mucho 0,5 hex (si ninguna lo cumple, entre todas).
 */
const refillChoice = (g: GameState): number[] => {
  const all = g.map.islands.map((i) => i.id);
  const k = Math.floor(all.length / 2);
  const combos: number[][] = [];
  const rec = (i: number, cur: number[]): void => {
    if (cur.length === k) { combos.push(cur); return; }
    for (let j = i; j < all.length; j++) rec(j + 1, [...cur, all[j]]);
  };
  rec(0, []);
  const fair = combos.filter((c) => Math.abs(meanIslandDistance(g, c, g.map.bases[0]) - meanIslandDistance(g, c, g.map.bases[1])) <= 0.5);
  const pool = fair.length > 0 ? fair : combos;
  return pool[randInt(() => nextRandom(g.rng), pool.length)];
};
const startRound = (g: GameState, round: number, ev: GameEvent[]): void => {
  if (round > g.lastRound) { finish(g, ev); return; }
  g.round = round;
  if (round === REFILL_ROUND) { // lo que quedara en esos cofres se pierde y se sortea de nuevo al explorar
    const ids = refillChoice(g);
    for (const id of ids) { const isl = g.map.islands[id]; isl.explored = false; isl.chest = []; }
    g.refilled = ids;
    ev.push({ type: 'refill', islands: ids });
  }
  if (windChangesAtRound(round)) { g.wind = randInt(() => nextRandom(g.rng), 6); ev.push({ type: 'wind', wind: g.wind }); }
  beginTurn(g, firstPlayer(round), ev);
};
// Turnos barco a barco (manifiesto 1.0.23): cada turno es una activacion y los jugadores se alternan; quien abre la ronda
// tambien se alterna. Si un jugador ya no tiene nada que hacer en la ronda, el otro sigue con sus barcos seguidos.

/** Turnos que le quedan a un jugador en la ronda: barcos sin activar, mas uno si puede desplegar una reserva. */
export const pendingTurns = (g: GameState, p: PlayerId): number => {
  if (g.passedRound[p] === g.round) return 0;
  const pl = g.players[p];
  const reserve = pl.reserve.length > 0 && pl.slots.some((x) => x === null) && freeBaseCells(g, p).length > 0 ? 1 : 0;
  return shipsOf(g, p).filter((s) => s.activatedRound !== g.round).length + reserve;
};
const beginTurn = (g: GameState, p: PlayerId, ev: GameEvent[]): void => {
  g.current = p; g.activation = null;
  if (pendingTurns(g, p) === 0) advance(g, ev);
};
/** Tras cada activacion (o al pasar): turno del rival si le queda algo; si no, del mismo jugador; si no, ronda siguiente. */
const advance = (g: GameState, ev: GameEvent[]): void => {
  if (g.phase !== 'play') return;
  if (isAnnihilated(g, 0) && isAnnihilated(g, 1)) { finish(g, ev); return; }
  const rival = rivalOf(g.current);
  if (pendingTurns(g, rival) > 0) beginTurn(g, rival, ev);
  else if (pendingTurns(g, g.current) > 0) g.activation = null;
  else startRound(g, g.round + 1, ev);
};

const sink = (g: GameState, s: Ship, cause: 'cannon' | 'boarding' | 'base', ev: GameEvent[]): void => {
  s.sunk = true; s.hp = 0;
  const pl = g.players[s.owner];
  pl.slots[s.slot] = null; pl.lost.push(s.cls);
  // los 2 lingotes de mayor valor quedan en un tonel en el hexagono del hundimiento; el resto se pierde
  const kept = [...s.hold].sort((x, y) => y - x).slice(0, MAX_PER_BARREL);
  ev.push({ type: 'sunk', ship: s.id, cause, lost: s.hold.slice(kept.length) });
  s.hold = [];
  dropBarrel(g, kept, ev, s.cell);
  if (g.activation?.ship === s.id) g.activation = null;
  // el rival dispone de 2 rondas de gracia completas tras la ronda en curso
  if (isAnnihilated(g, s.owner)) g.lastRound = Math.min(g.lastRound, g.round + GRACE_ROUNDS);
};

/**
 * Tonel. Con `at` (hundimiento): en ese hexagono, o si ya hay un tonel alli, en el hexagono valido mas cercano.
 * Sin `at` (abordaje): en un hexagono valido al azar (mar profundo libre, a mas de 2 hex de las bases).
 */
const dropBarrel = (g: GameState, ingots: Ingot[], ev: GameEvent[], at?: number): void => {
  if (ingots.length === 0) return;
  const put = (cell: number): void => { g.barrels.push({ cell, ingots }); ev.push({ type: 'barrel', cell, ingots }); };
  if (at !== undefined && !g.barrels.some((b) => b.cell === at)) { put(at); return; }
  let cands = barrelCandidates(Array.from({ length: CELLS }, (_, i) => cubeOf(i)), (c) => g.map.terrain[cellOf(c)],
    g.map.bases.map(cubeOf), (c) => !!shipAt(g, cellOf(c)), (c) => g.barrels.some((b) => b.cell === cellOf(c)));
  if (at !== undefined && cands.length > 0) {
    const d = Math.min(...cands.map((c) => cellDistance(at, cellOf(c))));
    cands = cands.filter((c) => cellDistance(at, cellOf(c)) === d);
  }
  const cell = pickBarrelHex(cands, () => nextRandom(g.rng));
  if (cell) put(cellOf(cell));
};
/** Efectos automaticos (0 PA) al estar en una celda: descarga en la base propia. */
const unload = (g: GameState, s: Ship, ev: GameEvent[]): void => {
  if (s.hold.length === 0 || !isOwnBaseShallow(g, s.owner, s.cell)) return;
  g.players[s.owner].deposited.push(...s.hold);
  ev.push({ type: 'unloaded', ship: s.id, ingots: s.hold });
  s.hold = [];
};
const pickBarrels = (g: GameState, s: Ship, ev: GameEvent[]): void => {
  for (const b of g.barrels) {
    if (cellDistance(b.cell, s.cell) > 1 || s.hold.length >= s.stats.hold) continue;
    const before = b.ingots; const r = pickupBarrel(s.hold, s.stats.hold, before);
    s.hold = r.hold; b.ingots = r.barrel;
    ev.push({ type: 'pickedBarrel', ship: s.id, cell: b.cell, ingots: before.slice(0, before.length - r.barrel.length) });
  }
  g.barrels = g.barrels.filter((b) => b.ingots.length > 0);
};
const baseFire = (g: GameState, s: Ship, ev: GameEvent[]): void => {
  if (s.sunk || cellDistance(g.map.bases[rivalOf(s.owner)], s.cell) > BASE_CANNON_RANGE) return;
  const r = baseCannonStrike(s.hp, s.stats.maxHp);
  s.hp = r.newHp; ev.push({ type: 'baseCannon', ship: s.id, damage: r.damage });
  if (r.sunk) sink(g, s, 'base', ev);
};

const doMove = (g: GameState, s: Ship, a: Activation, steps: readonly MoveStep[], ev: GameEvent[]): void => {
  // validar la ruta entera antes de mutar
  const enter = enterCosts(g);
  let cell = s.cell, h = s.heading, st = a.straight, pa = a.pa;
  for (const k of steps) {
    if (k === 'F') {
      const n = NEIGHBOR[cell * 6 + h];
      need(n >= 0 && enter[n] > 0, 'hexagono infranqueable');
      pa -= enter[n]; cell = n; st = Math.min(2, st + 1);
    } else {
      need(k === 'S' || k === 'P', 'paso no valido');
      if (st < 2) pa -= 1;
      h = mod6(h + (k === 'S' ? 1 : -1)); st = 0;
    }
    need(pa >= 0, 'no quedan PA suficientes');
  }
  for (const k of steps) {
    if (k === 'F') {
      s.cell = NEIGHBOR[s.cell * 6 + s.heading];
      pickBarrels(g, s, ev); unload(g, s, ev);
    } else s.heading = mod6(s.heading + (k === 'S' ? 1 : -1));
  }
  a.pa = pa; a.straight = st; a.moved ||= steps.length > 0;
  ev.push({ type: 'moved', ship: s.id, cell: s.cell, heading: s.heading });
};

/** Aplica una accion del jugador `p`. Lanza RuleError (sin cambiar el estado) si no es legal. */
export const act = (g: GameState, p: PlayerId, action: Action): GameEvent[] => {
  need(g.phase === 'play', 'la partida no esta en juego');
  need(g.current === p, 'no es tu turno');
  const ev: GameEvent[] = [];
  const pl = g.players[p];

  if (action.type === 'deployReserve') {
    need(!g.activation, 'las reservas se despliegan al empezar tu turno, antes de activar un barco');
    need(action.slot >= 0 && action.slot < MAX_ACTIVE_SHIPS && pl.slots[action.slot] === null, 'el hueco no esta vacio');
    const cls = pl.reserve[action.reserveIndex];
    need(cls !== undefined, 'barco de reserva no valido');
    const s = spawnShip(g, p, action.slot, cls, action.captain, action.cell, action.heading);
    pl.reserve.splice(action.reserveIndex, 1); pl.usedReserve++;
    ev.push({ type: 'deployed', ship: s.id });
    return ev;
  }
  if (action.type === 'activate') {
    need(!g.activation, 'ya hay un barco activado');
    const s = g.ships[action.ship];
    need(!!s && !s.sunk && s.owner === p, 'barco no valido');
    need(s.activatedRound !== g.round, 'ese barco ya se ha activado esta ronda');
    s.activatedRound = g.round;
    g.activation = {
      ship: s.id, pa: activationPa(s.stats.basePa, s.heading, g.wind), straight: 0,
      firedSides: [], boarded: false, explored: false, moved: false,
    };
    return ev;
  }
  if (action.type === 'pass') {
    if (g.activation) { const s = g.ships[g.activation.ship]; g.activation = null; baseFire(g, s, ev); }
    // un barco que no se activa cuenta como si pasara: no se libra de los canones de base
    for (const s of shipsOf(g, p)) if (s.activatedRound !== g.round) { s.activatedRound = g.round; baseFire(g, s, ev); }
    g.passedRound[p] = g.round;
    advance(g, ev);
    return ev;
  }

  const a = g.activation;
  if (!a) throw new RuleError('no hay ningun barco activado');
  const s = g.ships[a.ship];
  switch (action.type) {
    case 'move': doMove(g, s, a, action.steps, ev); break;
    case 'fire': {
      const t = g.ships[action.target];
      need(!!t && !t.sunk && t.owner !== p, 'objetivo no valido');
      const n = nextShot(a.pa, s.stats.doubleBroadside, a.firedSides, action.side);
      need(n.allowed, 'disparo no permitido');
      const shot = shotPreview(g, s, action.side, t);
      if (!shot) throw new RuleError('objetivo fuera del abanico, del alcance o de la linea de vision');
      a.pa -= n.cost; a.firedSides.push(action.side);
      t.hp = Math.max(0, t.hp - shot.damage);
      ev.push({ type: 'fired', ship: s.id, target: t.id, ...shot });
      if (t.hp === 0) sink(g, t, 'cannon', ev);
      break;
    }
    case 'board': {
      const t = g.ships[action.target];
      need(!!t && !t.sunk && t.owner !== p, 'objetivo no valido');
      need(canBoard(a.pa, cellDistance(s.cell, t.cell), a.boarded), 'abordaje no permitido');
      const r = boardingExchange(s.hp, s.stats.boardingDmg, t.hp, t.stats.boardingDmg);
      a.pa = 0; a.boarded = true; s.hp = r.attackerNewHp; t.hp = r.defenderNewHp;
      let barrel: Ingot[] = []; let looted = 0;
      // saqueo solo si los dos siguen a flote: si el atacado se hunde, su carga sigue la regla del tonel de hundimiento
      if (!r.attackerSunk && !r.defenderSunk) {
        const loot = resolveBoarding(s.hold, s.stats.hold, t.hold);
        looted = t.hold.length - loot.defenderHold.length;
        s.hold = loot.attackerHold; t.hold = loot.defenderHold; barrel = loot.barrel;
      }
      ev.push({ type: 'boarded', ship: s.id, target: t.id, damageDealt: s.stats.boardingDmg, damageTaken: t.stats.boardingDmg, looted });
      if (r.defenderSunk) sink(g, t, 'boarding', ev);
      if (r.attackerSunk) sink(g, s, 'boarding', ev);
      dropBarrel(g, barrel, ev);
      break;
    }
    case 'explore': {
      const isl = islandAtShallow(g, s.cell);
      if (!isl || isl.explored) throw new RuleError('no hay ninguna isla sin explorar al lado');
      need(a.pa >= EXPLORE_PA, 'no quedan PA suficientes');
      a.pa -= EXPLORE_PA; a.explored = true; isl.explored = true;
      isl.chest = rollChest(isl.central, () => nextRandom(g.rng));
      ev.push({ type: 'explored', ship: s.id, island: isl.id, chest: [...isl.chest] });
      break;
    }
    case 'load': { // 0 PA; tambien vale para lo que quede en un cofre ya abierto por cualquiera
      const isl = islandAtShallow(g, s.cell);
      if (!isl || !isl.explored) throw new RuleError('no hay ningun cofre abierto al lado');
      need(s.hold.length + action.ingots.length <= s.stats.hold, 'no cabe en la bodega');
      const left = [...isl.chest];
      for (const i of action.ingots) { const k = left.indexOf(i); need(k >= 0, 'ese lingote no esta en el cofre'); left.splice(k, 1); }
      isl.chest = left; s.hold.push(...action.ingots);
      ev.push({ type: 'loaded', ship: s.id, island: isl.id, ingots: [...action.ingots] });
      break;
    }
    case 'repair': {
      const used = a.moved || a.explored || a.boarded || a.firedSides.length > 0;
      need(canRepair(g.map.terrain[s.cell], used, s.hp, s.stats.maxHp), 'reparacion no permitida');
      const own = isOwnBaseShallow(g, p, s.cell);
      need(own || islandAtShallow(g, s.cell) !== null, 'no se puede reparar en la base enemiga');
      s.hp = repairHp(s.hp, s.stats.maxHp, own ? 'ownBase' : 'island'); a.pa = 0;
      ev.push({ type: 'repaired', ship: s.id, hp: s.hp });
      break;
    }
    case 'endActivation': g.activation = null; baseFire(g, s, ev); advance(g, ev); break;
  }
  // si el barco activado se hunde en su propia activacion (abordaje), el turno termina
  if (!g.activation && action.type !== 'endActivation') advance(g, ev);
  return ev;
};

// ---------- despues de la partida ----------
/**
 * Inventario y monedero tras la partida: se pierden los hundidos, se cobra el 100 % del oro descargado en la base y el
 * ganador (mas puntuacion por valor de lingotes) recibe WIN_BONUS (con empate, ninguno).
 */
export const settle = (g: GameState, p: PlayerId, inv: Inventory, gold: number): { inventory: Inventory; gold: number } => {
  need(g.phase === 'over', 'la partida no ha terminado');
  const unloaded = g.players[p].deposited.reduce((s, v) => s + v, 0);
  return { inventory: removeSunkShips(inv, g.players[p].lost), gold: gold + unloaded + (g.winner === p ? WIN_BONUS : 0) };
};
/** Celdas libres de las aguas someras de la base propia. */
export const freeBaseCells = (g: GameState, p: PlayerId): number[] => neighborCells(g.map.bases[p]).filter((c) => !shipAt(g, c));
