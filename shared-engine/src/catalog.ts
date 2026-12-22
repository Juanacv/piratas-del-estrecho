// Catalogo de barcos segun el manifiesto 1.0.20 ([Ships.Catalog]). Valores BASE, sin viento ni capitan.
export type ShipClass = 'sloop' | 'schooner' | 'brigantine' | 'frigate' | 'galleon';
export interface ShipSpec {
  readonly name: string;
  readonly cost: number;
  readonly maxHp: number;
  readonly basePa: number;
  readonly fireDmg: number;      // base_fire_dmg
  readonly range: number;        // alcance en hexagonos
  readonly defensePct: number;   // defensa frente a canones
  readonly boardingDmg: number;  // dano de abordaje (50 % del ataque base, redondeado)
  readonly hold: number;         // capacidad de bodega (lingotes)
  readonly doubleBroadside: boolean;
  readonly masts: number;
  readonly modelScale: number;   // escala del modelo 3D relativa al Galeon
}
export const SHIPS: Readonly<Record<ShipClass, ShipSpec>> = {
  sloop:      { name: 'Balandro',  cost: 250,  maxHp: 50,  basePa: 8, fireDmg: 15, range: 1, defensePct: 5,  boardingDmg: 8,  hold: 5,  doubleBroadside: false, masts: 1, modelScale: 0.60 },
  schooner:   { name: 'Goleta',    cost: 350,  maxHp: 60,  basePa: 7, fireDmg: 22, range: 2, defensePct: 10, boardingDmg: 11, hold: 5,  doubleBroadside: false, masts: 2, modelScale: 0.72 },
  brigantine: { name: 'Bergantín', cost: 500,  maxHp: 80,  basePa: 6, fireDmg: 30, range: 2, defensePct: 15, boardingDmg: 15, hold: 6,  doubleBroadside: false, masts: 2, modelScale: 0.80 },
  frigate:    { name: 'Fragata',   cost: 800,  maxHp: 100, basePa: 5, fireDmg: 40, range: 3, defensePct: 20, boardingDmg: 20, hold: 8,  doubleBroadside: true,  masts: 3, modelScale: 0.90 },
  galleon:    { name: 'Galeón',    cost: 1100, maxHp: 120, basePa: 5, fireDmg: 50, range: 3, defensePct: 25, boardingDmg: 25, hold: 10, doubleBroadside: true,  masts: 3, modelScale: 1.00 },
};
export const SHIP_CLASSES = Object.keys(SHIPS) as ShipClass[];

export const STARTING_GOLD = 1600;
export const CAPTAIN_COST = 100;
/** Extra al monedero para el ganador de la partida (mas puntuacion por valor de lingotes; empate: nadie). Manifiesto 1.0.22. */
export const WIN_BONUS = 600;
export const MAX_ACTIVE_SHIPS = 3;
export const MIN_SHIPS_TO_PLAY = 3;
export const MAX_RESERVE_SHIPS = 3;
export const MAX_SHIPS_PER_MATCH = MAX_ACTIVE_SHIPS + MAX_RESERVE_SHIPS; // 6
export const MAX_ROUNDS = 15;
export const GRACE_ROUNDS = 2;
/** Tiempo de cada turno: una activacion de un barco (manifiesto 1.0.23). */
export const ACTIVATION_SECONDS = 20;
export const PRE_GAME_SECONDS = 180;

/** Barcos ocupan exactamente 1 hexagono. Medidas del hexagono para el modelo 3D (hex_radius_world = 1.15). */
export const HEX_RADIUS_WORLD = 1.15;
export const HEX_FACE_TO_FACE = Math.sqrt(3) * HEX_RADIUS_WORLD; // 1.992
/** Alcance maximo (desde el origen del modelo, por proa y por popa) = 0.90 x semiancho x escala. */
export const modelReach = (cls: ShipClass): number => 0.9 * (HEX_FACE_TO_FACE / 2) * SHIPS[cls].modelScale;

export const TEAM_COLORS = { 1: '#2f7bd9', 2: '#d93a30' } as const;

/** Modelo a mostrar segun los PV actuales: <= 50 % dañado, > 50 % intacto (reparar por encima del 50 % lo restaura). */
export const modelVariant = (hp: number, maxHp: number): 'intact' | 'damaged' => (hp * 2 <= maxHp ? 'damaged' : 'intact');

export const fleetCost = (fleet: readonly ShipClass[]): number => fleet.reduce((s, c) => s + SHIPS[c].cost, 0);

/** Presupuesto ilimitado: lo unico que se exige es poder pagar la compra. */
export const canAfford = (gold: number, ships: readonly ShipClass[], captains = 0): boolean =>
  fleetCost(ships) + captains * CAPTAIN_COST <= gold;

export interface Loadout { readonly active: readonly ShipClass[]; readonly reserve: readonly ShipClass[] }
/** 3 barcos activos exactos (los 3 huecos) y hasta 3 de reserva: 6 barcos como maximo por partida. */
export const validateLoadout = (l: Loadout): { ok: boolean; reason?: string } => {
  if (l.active.length !== MAX_ACTIVE_SHIPS) return { ok: false, reason: `hacen falta exactamente ${MAX_ACTIVE_SHIPS} barcos activos` };
  if (l.reserve.length > MAX_RESERVE_SHIPS) return { ok: false, reason: `maximo ${MAX_RESERVE_SHIPS} barcos de reserva (${MAX_SHIPS_PER_MATCH} por partida)` };
  return { ok: true };
};
/** Un hueco vacio solo se rellena cuando se hunde su barco, y solo con un barco de reserva. */
export const canDeployReserve = (activeCount: number, reserveCount: number, slotSunk: boolean): boolean =>
  slotSunk && activeCount < MAX_ACTIVE_SHIPS && reserveCount > 0;

/** Inventario persistente del jugador: los barcos pueden perderse, los capitanes nunca. */
export interface Inventory { readonly ships: readonly ShipClass[]; readonly captains: readonly string[] }

/** Quita del inventario los barcos hundidos (uno por cada hundido). Los capitanes se conservan siempre. No muta la entrada. */
export const removeSunkShips = (inv: Inventory, sunk: readonly ShipClass[]): Inventory => {
  const ships = [...inv.ships];
  for (const c of sunk) {
    const i = ships.indexOf(c);
    if (i < 0) throw new Error(`no se puede perder un ${c} que no esta en el inventario`);
    ships.splice(i, 1);
  }
  return { ships, captains: inv.captains };
};

/** Con la perdida permanente hay que conservar al menos MIN_SHIPS_TO_PLAY barcos para poder jugar. */
export const canPlay = (inv: Inventory): boolean => inv.ships.length >= MIN_SHIPS_TO_PLAY;

/** Precio del barco mas barato: umbral para saber si aun se puede reunir la flota minima. */
export const CHEAPEST_SHIP_COST = Math.min(...Object.values(SHIPS).map((s) => s.cost));

/** Quiebra: faltan barcos para jugar y el oro no alcanza para comprarlos (cada uno cuesta al menos el mas barato). */
export const isBankrupt = (inv: Inventory, gold: number): boolean => {
  const missing = MIN_SHIPS_TO_PLAY - inv.ships.length;
  return missing > 0 && gold < missing * CHEAPEST_SHIP_COST;
};

/** Si hay quiebra el oro vuelve al inicial (1600), conservando barcos y capitanes. */
export const goldAfterReset = (inv: Inventory, gold: number): number => (isBankrupt(inv, gold) ? STARTING_GOLD : gold);
