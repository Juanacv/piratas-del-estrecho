// Bot por utilidad: para cada barco enumera ruta + accion + ruta, valora economia, combate y peligro, y ejecuta lo mejor.
// Solo usa informacion publica: no mira el contenido de los cofres sin abrir ni el generador aleatorio.
import {
  act, type Action, BASE_CANNON_RANGE, cannonDamage, type CaptainTrait, cellDistance, CELLS, cubeOf, deployFleet, enterCosts, EXPLORE_PA,
  fastSearch, type FastSearch, freeBaseCells, type GameState, hasLineOfSight, cellOf, type Ingot, NEIGHBOR, neighborCells, nextRandom,
  type Placement, type PlayerId, rivalOf, type RngState, type Ship, shipsOf, type Side, stepsTo, activationPa, arcHexes, inBoard, DIRS, add, scale,
  resolveBoarding, isOwnBaseShallow, chestSize, MAX_ROUNDS,
} from '../../shared-engine/src/index.ts';

export interface Style {
  readonly attack: number;    // valor de danar al rival (1 = lo mismo que cuesta recibir ese dano)
  readonly hunt: number;      // interes por acercarse a barcos rivales
  readonly caution: number;   // peso del dano esperado
  readonly shipValue: number; // valor de un barco intacto en monedas al empezar la partida
  readonly gamma: number;     // descuento por ronda
  readonly camp: number;      // interes por bloquear la base rival desde fuera de su zona roja (monedas)
}
export const STYLES: Readonly<Record<string, Style>> = {
  mercader: { attack: 0.5, hunt: 0, caution: 0.8, shipValue: 500, gamma: 0.9, camp: 0 },
  equilibrado: { attack: 1, hunt: 0.15, caution: 0.5, shipValue: 600, gamma: 0.9, camp: 0 },
  corsario: { attack: 1.3, hunt: 0.4, caution: 0.35, shipValue: 800, gamma: 0.9, camp: 100 },
  cazador: { attack: 2, hunt: 1, caution: 0.2, shipValue: 1000, gamma: 0.92, camp: 300 },
  bloqueador: { attack: 1.5, hunt: 0.3, caution: 0.2, shipValue: 900, gamma: 0.92, camp: 900 },
};

const EXPECTED_INGOT = 82.5;
const sum = (a: readonly number[]): number => a.reduce((s, v) => s + v, 0);

// ---------- tablas ----------
interface ArcCell { cell: number; side: Side; dist: number }
const ARCS: ArcCell[][] = []; // [(cell * 6 + rumbo) * 4 + alcance]
for (let c = 0; c < CELLS; c++) for (let h = 0; h < 6; h++) for (let r = 0; r < 4; r++) {
  const l: ArcCell[] = [];
  if (r > 0) for (const side of ['port', 'starboard'] as const) for (const x of arcHexes(cubeOf(c), h, side, r)) {
    if (inBoard(x)) { const cell = cellOf(x); l.push({ cell, side, dist: cellDistance(c, cell) }); }
  }
  ARCS.push(l);
}
/** Eje (0..2) en el que dos celdas estan alineadas a distancia <= 3, o -1. */
const AXIS = new Int8Array(CELLS * CELLS).fill(-1);
for (let c = 0; c < CELLS; c++) for (let d = 0; d < 6; d++) for (let k = 1; k <= 3; k++) {
  const x = add(cubeOf(c), scale(DIRS[d], k));
  if (inBoard(x)) AXIS[c * CELLS + cellOf(x)] = d % 3;
}

/** Coste exacto (PA) desde cada (celda, rumbo) hasta el conjunto objetivo, ignorando barcos: Dijkstra inverso. */
const costTo = (goals: readonly number[], enter: Uint8Array): Float32Array => {
  const best = new Uint8Array(CELLS * 18).fill(255);
  const buckets: number[][] = Array.from({ length: 128 }, () => []);
  const relax = (s: number, c: number): void => { if (c < best[s] && c < 128) { best[s] = c; buckets[c].push(s); } };
  for (const g of goals) for (let i = 0; i < 18; i++) relax(g * 18 + i, 0);
  for (let c = 0; c < 128; c++) for (let i = 0; i < buckets[c].length; i++) {
    const s = buckets[c][i]; if (best[s] !== c) continue;
    const cl = Math.floor(s / 18), st = s % 3, h = Math.floor((s % 18) / 3);
    if (st > 0) {
      const p = NEIGHBOR[cl * 6 + ((h + 3) % 6)];
      if (p >= 0 && enter[p] > 0) { relax(p * 18 + h * 3 + st - 1, c + enter[cl]); if (st === 2) relax(p * 18 + h * 3 + 2, c + enter[cl]); }
    } else for (const d of [1, 5]) {
      const b = cl * 18 + ((h + d) % 6) * 3;
      relax(b, c + 1); relax(b + 1, c + 1); relax(b + 2, c);
    }
  }
  const out = new Float32Array(CELLS * 6);
  for (let c = 0; c < CELLS; c++) for (let h = 0; h < 6; h++) out[c * 6 + h] = best[c * 18 + h * 3];
  return out;
};

interface Nav { toBase: Float32Array; toIsland: Float32Array[]; islandHome: number[] }
interface EnemyInfo { ship: Ship; value: number; cargo: number }
interface TurnInfo { enter: Uint8Array; enemies: EnemyInfo[]; threat: Float32Array; boardThreat: Float32Array }
interface Cand { state: number; action: Action | null; value: number; hold: readonly number[]; pa: number; fired: Side[]; done: boolean; chest: { isl: number; explored: boolean } | null }

export class Bot {
  readonly p: PlayerId; readonly style: Style;
  private rng: RngState; private nav: Nav | null = null; private los = new Int8Array(CELLS * CELLS).fill(-1);
  private claims = new Map<number, { isl: number; n: number }>();
  private claimsRound = 0;
  private threatCache = new Map<string, { one: Float32Array; near: Uint8Array }>();
  private econCache = new Map<string, { value: number; isl: number }>();
  /** Aplica una accion del bot. El cliente grafico lo sustituye para grabar las acciones y reproducirlas con animacion. */
  exec: (g: GameState, a: Action) => void = (g, a) => { act(g, this.p, a); };
  constructor(p: PlayerId, style: Style, seed: number) { this.p = p; this.style = style; this.rng = { s: seed | 0 }; }

  private navOf(g: GameState): Nav {
    if (this.nav) return this.nav;
    const enter = new Uint8Array(CELLS);
    g.map.terrain.forEach((t, c) => { enter[c] = t === 'deep' ? 1 : t === 'shallow' ? 2 : 0; });
    const toBase = costTo(neighborCells(g.map.bases[this.p]), enter);
    const toIsland = g.map.islands.map((i) => costTo(i.shallows, enter));
    const islandHome = g.map.islands.map((i) => Math.min(...i.shallows.map((c) => {
      let m = 0; for (let h = 0; h < 6; h++) m += toBase[c * 6 + h]; return m / 6;
    })));
    return (this.nav = { toBase, toIsland, islandHome });
  }
  private sees(g: GameState, a: number, b: number): boolean {
    const k = a * CELLS + b;
    if (this.los[k] < 0) {
      const v = hasLineOfSight(cubeOf(a), cubeOf(b), (c) => { const t = g.map.terrain[cellOf(c)]; return t === 'land' || t === 'base'; }) ? 1 : 0;
      this.los[k] = v; this.los[b * CELLS + a] = v;
    }
    return this.los[k] === 1;
  }
  private roundsLeft(g: GameState): number { return g.lastRound - g.round; }
  /** Lo que vale un barco vivo: decae hacia el final de la partida, cuando ya no puede hacer mas viajes. */
  private shipValue(g: GameState, s: Ship): number {
    return this.style.shipValue * (0.15 + 0.85 * (this.roundsLeft(g) / MAX_ROUNDS)) * (0.5 + s.stats.hold / 14);
  }

  // ---------- despliegue ----------
  deploy(g: GameState): void {
    const pl = g.players[this.p];
    const active = pl.fleet.slice(0, 3); // los 3 primeros de la compra a los huecos, el resto a la reserva
    const caps = [...pl.captains]; const order = active.map((c, i) => ({ i, cost: g.rules.catalog[c].cost })).sort((a, b) => b.cost - a.cost);
    const capOf = new Map<number, CaptainTrait | null>(); for (const o of order) capOf.set(o.i, caps.shift() ?? null);
    const free = freeBaseCells(g, this.p); const used = new Set<number>(); const isl = new Set<number>();
    const out: Placement[] = active.map((_, i) => {
      const b = this.bestSpawn(g, free.filter((c) => !used.has(c)), isl);
      used.add(b.cell); isl.add(b.isl);
      return { fleetIndex: i, captain: capOf.get(i) ?? null, cell: b.cell, heading: b.heading };
    });
    deployFleet(g, this.p, out);
  }
  private bestSpawn(g: GameState, cells: readonly number[], taken: ReadonlySet<number>): { cell: number; heading: number; isl: number } {
    const nav = this.navOf(g); let best = { cell: cells[0], heading: 0, isl: -1 }; let bv = Infinity;
    for (const cell of cells) for (let h = 0; h < 6; h++) g.map.islands.forEach((isl, i) => {
      if (isl.explored && isl.chest.length === 0) return;
      const v = nav.toIsland[i][cell * 6 + h] + (taken.has(i) ? 8 : 0) - (isl.central ? 3 : 0) + nextRandom(this.rng) * 0.5;
      if (v < bv) { bv = v; best = { cell, heading: h, isl: i }; }
    });
    return best;
  }

  // ---------- turno ----------
  /** Un turno: desplegar reservas si hay hueco y luego activar un barco (o pasar si no queda ninguno). */
  playTurn(g: GameState): void {
    const pl = g.players[this.p];
    for (let slot = 0; slot < pl.slots.length; slot++) {
      if (pl.slots[slot] !== null || pl.reserve.length === 0) continue;
      const cells = freeBaseCells(g, this.p); if (cells.length === 0) break;
      const b = this.bestSpawn(g, cells, new Set());
      this.exec(g, { type: 'deployReserve', slot, reserveIndex: 0, captain: pl.captains[0] ?? null, cell: b.cell, heading: b.heading });
    }
    if (this.claimsRound !== g.round) { this.claims.clear(); this.claimsRound = g.round; } // los objetivos duran toda la ronda
    this.econCache.clear();
    const todo = shipsOf(g, this.p).filter((s) => s.activatedRound !== g.round);
    if (todo.length === 0) { this.exec(g, { type: 'pass' }); return; }
    // el barco que mas gana actuando ahora
    const info = this.turnInfo(g);
    let pick = todo[0]; let bv = -Infinity;
    for (const s of todo) {
      const pa = activationPa(s.stats.basePa, s.heading, g.wind);
      const stay = this.position(g, info, s, s.cell, s.heading, s.hold);
      const v = todo.length === 1 ? 0 : (this.plan(g, info, s, pa, 0, [], false, false, 1)?.value ?? stay) - stay;
      if (v > bv) { bv = v; pick = s; }
    }
    this.activate(g, pick);
  }

  private activate(g: GameState, s: Ship): void {
    this.exec(g, { type: 'activate', ship: s.id });
    let info = this.turnInfo(g); let acted = false;
    for (let i = 0; i < 8 && g.activation && !s.sunk; i++) {
      const a = g.activation;
      const best = this.plan(g, info, s, a.pa, a.straight, a.firedSides, a.boarded, acted || a.moved, 2);
      if (!best) break;
      if (best.action?.type === 'repair') { this.exec(g, best.action); break; }
      if (best.steps.length) this.exec(g, { type: 'move', steps: best.steps });
      if (!best.action) break;
      if (best.action.type === 'load') this.loadBest(g, s); // la bodega puede haber cambiado por un barril en ruta
      else this.exec(g, best.action);
      acted = true;
      if (best.action.type === 'explore') this.loadBest(g, s);
      info = this.turnInfo(g);
    }
    if (!s.sunk) this.claim(g, s);
    if (g.activation?.ship === s.id) this.exec(g, { type: 'endActivation' });
  }
  private loadBest(g: GameState, s: Ship): void {
    const isl = g.map.islands[g.map.islandOf[s.cell]];
    const take = [...isl.chest].sort((a, b) => b - a).slice(0, s.stats.hold - s.hold.length);
    if (take.length) this.exec(g, { type: 'load', ingots: take });
  }
  private claim(g: GameState, s: Ship): void {
    const t = this.econ(g, s, s.cell, s.heading, s.hold);
    if (t.isl >= 0) this.claims.set(s.id, { isl: t.isl, n: s.stats.hold - s.hold.length });
    this.econCache.clear();
  }

  // ---------- valoracion ----------
  private turnInfo(g: GameState): TurnInfo {
    const enter = enterCosts(g);
    const enemies = shipsOf(g, rivalOf(this.p)).map((ship) => ({ ship, value: this.shipValue(g, ship), cargo: sum(ship.hold) }));
    // threat[celda * 3 + eje] = dano bruto (sin defensa) que pueden hacer los rivales en su proximo turno a un barco alli
    const threat = new Float32Array(CELLS * 3); const boardThreat = new Float32Array(CELLS);
    this.econCache.clear();
    for (const e of enemies) {
      const s = e.ship;
      // las amenazas solo dependen del barco rival, su posicion y el viento (los bloqueos por barcos propios se ignoran)
      const ck = `${s.id},${s.cell},${s.heading},${g.wind}`;
      const hit = this.threatCache.get(ck);
      if (hit) {
        for (let i = 0; i < threat.length; i++) threat[i] += hit.one[i];
        for (let i = 0; i < CELLS; i++) if (hit.near[i]) boardThreat[i] += s.stats.boardingDmg;
        continue;
      }
      const one = new Float32Array(CELLS * 3);
      const own = enter[s.cell]; enter[s.cell] = g.map.terrain[s.cell] === 'deep' ? 1 : 2;
      const pa = activationPa(s.stats.basePa, s.heading, g.wind);
      const r = fastSearch(s.cell, s.heading, 0, Math.max(0, pa - 2), enter); enter[s.cell] = own;
      const near = new Uint8Array(CELLS); const seen = new Uint8Array(CELLS * 6);
      const dmg = [0, 1, 2, 3].map((d) => [cannonDamage(s.stats.fireDmg, d, false, 0), cannonDamage(s.stats.fireDmg, d, true, 0)]);
      for (const st of r.states) {
        const c = Math.floor(st / 18), h = Math.floor((st % 18) / 3);
        if (seen[c * 6 + h]) continue; seen[c * 6 + h] = 1;
        for (const x of ARCS[(c * 6 + h) * 4 + s.stats.range]) {
          if (!this.sees(g, c, x.cell)) continue;
          const ax = AXIS[c * CELLS + x.cell];
          for (let k = 0; k < 3; k++) { const v = dmg[x.dist][k === ax ? 1 : 0]; if (v > one[x.cell * 3 + k]) one[x.cell * 3 + k] = v; }
        }
        for (let d = 0; d < 6; d++) { const n = NEIGHBOR[c * 6 + d]; if (n >= 0) near[n] = 1; }
      }
      if (this.threatCache.size > 400) this.threatCache.clear();
      this.threatCache.set(ck, { one, near });
      for (let i = 0; i < threat.length; i++) threat[i] += one[i];
      for (let i = 0; i < CELLS; i++) if (near[i]) boardThreat[i] += s.stats.boardingDmg;
    }
    return { enter, enemies, threat, boardThreat };
  }

  private econ(g: GameState, s: Ship, cell: number, h: number, hold: readonly number[]): { value: number; isl: number } {
    const ck = `${s.id},${cell},${h},${hold.length},${sum(hold)},${this.claims.size}`;
    const hit = this.econCache.get(ck); if (hit) return hit;
    const r = this.econRaw(g, s, cell, h, hold); this.econCache.set(ck, r); return r;
  }
  private econRaw(g: GameState, s: Ship, cell: number, h: number, hold: readonly number[]): { value: number; isl: number } {
    const nav = this.navOf(g); const pa = s.stats.basePa + 0.3; const R = this.roundsLeft(g); const gm = this.style.gamma;
    const V = sum(hold); const free = s.stats.hold - hold.length;
    const tb = nav.toBase[cell * 6 + h] / pa;
    let value = V * 0.5, isl = -1;
    if (tb <= R) value = Math.max(value, V * Math.pow(gm, tb));
    for (let i = 0; i < g.map.islands.length; i++) {
      const I = g.map.islands[i]; if (I.explored && I.chest.length === 0) continue;
      let taken = 0; for (const [id, c] of this.claims) if (c.isl === i && id !== s.id && !g.ships[id].sunk) taken += c.n;
      const count = I.explored ? I.chest.length : chestSize(I);
      const avail = Math.max(0, count - taken);
      const home = nav.islandHome[i] / pa;
      const open = I.explored ? 0 : EXPLORE_PA;
      const unit = I.explored ? sum(I.chest) / I.chest.length : EXPECTED_INGOT;
      // ir directamente con lo que haya en la bodega
      const n1 = Math.min(free, avail); const t1 = (nav.toIsland[i][cell * 6 + h] + open) / pa;
      if (n1 > 0) {
        const f = t1 + home <= R ? Math.pow(gm, t1 + home) : t1 <= R ? 0.5 * Math.pow(gm, t1) : 0;
        const v = (V + n1 * unit) * f; if (v > value) { value = v; isl = i; }
      }
      // descargar primero y volver a salir
      if (V > 0 || hold.length === 0) {
        const n2 = Math.min(s.stats.hold, avail); const t2 = tb + home + open / pa;
        if (V > 0 && n2 > 0 && tb <= R) {
          const f = t2 + home <= R ? Math.pow(gm, t2 + home) : 0;
          const v = V * Math.pow(gm, tb) + n2 * unit * f; if (v > value) { value = v; isl = -1; }
        }
      }
    }
    for (const b of g.barrels) { // un barril vale como un cofre pequeno ya abierto
      if (free === 0) break;
      const t = Math.max(0, cellDistance(cell, b.cell) - 1) / pa;
      if (t + tb <= R) value = Math.max(value, (V + sum(b.ingots.slice(0, free))) * Math.pow(gm, t + tb));
    }
    return { value, isl };
  }

  private position(g: GameState, info: TurnInfo, s: Ship, cell: number, h: number, hold: readonly number[], hp = s.hp): number {
    const st = this.style; const own = this.shipValue(g, s); const cargo = sum(hold);
    let v = this.econ(g, s, cell, h, hold).value;
    let left = hp;
    if (cellDistance(g.map.bases[rivalOf(this.p)], cell) <= BASE_CANNON_RANGE) {
      const d = Math.ceil(s.stats.maxHp / 2);
      if (d >= left) return v - cargo - own - 200;
      left -= d; v -= (own * d) / s.stats.maxHp;
    }
    const dmg = (info.threat[cell * 3 + (h % 3)] * (100 - s.stats.defensePct)) / 100;
    if (dmg > 0) {
      const lose = dmg >= left ? own * (left / s.stats.maxHp) * 0.6 + own * 0.4 + cargo * 0.8 : own * (dmg / s.stats.maxHp) * 0.6;
      v -= st.caution * lose;
    }
    if (info.boardThreat[cell] > 0 && cargo > 0) v -= st.caution * 0.5 * Math.min(cargo, 200);
    if (st.camp > 0 && info.enemies.length > 0) {
      const base = g.map.bases[rivalOf(this.p)]; const d = cellDistance(base, cell);
      let cover = 0;
      if (d > BASE_CANNON_RANGE && d <= 6) for (const x of ARCS[(cell * 6 + h) * 4 + s.stats.range]) if (cellDistance(x.cell, base) <= 2) cover++;
      const t = Math.max(0, d - 4) / (s.stats.basePa + 0.3);
      v += st.camp * (0.6 * Math.pow(0.85, t) + 0.4 * Math.min(1, cover / 5)) * (this.roundsLeft(g) / MAX_ROUNDS) * (cargo > 0 ? 0.3 : 1);
    }
    if (st.hunt > 0) {
      let best = 0;
      for (const e of info.enemies) {
        const t = Math.max(0, cellDistance(cell, e.ship.cell) - s.stats.range) / (s.stats.basePa + 0.3);
        if (t > this.roundsLeft(g)) continue;
        const ratio = Math.min(1, (s.stats.fireDmg * 0.8 * (1 - e.ship.stats.defensePct / 100)) / e.ship.hp);
        best = Math.max(best, ratio * (e.value + e.cargo) * Math.pow(0.85, t));
      }
      v += st.hunt * best;
    }
    return v;
  }
  private hitValue(e: EnemyInfo, dmg: number): number {
    const m = e.ship.stats.maxHp;
    if (dmg >= e.ship.hp) return this.style.attack * (e.value * (0.4 + 0.6 * (e.ship.hp / m)) + e.cargo);
    return this.style.attack * e.value * 0.6 * (dmg / m);
  }

  /** Mejor continuacion desde el estado actual. `depth` = cuantas acciones encadenadas se consideran. */
  private plan(
    g: GameState, info: TurnInfo, s: Ship, pa: number, straight: number, fired: readonly Side[], boarded: boolean, busy: boolean, depth: number,
  ): { value: number; steps: ReturnType<typeof stepsTo>; action: Action | null } | null {
    const r = fastSearch(s.cell, s.heading, straight, pa, info.enter);
    const { rest, cands } = this.expand(g, info, s, r, pa, s.hold, fired, boarded, null);
    let best: { value: number; state: number; action: Action | null } = { value: rest.value, state: rest.state, action: null };
    cands.sort((a, b) => b.value - a.value);
    for (const c of cands.slice(0, depth > 1 ? 10 : 5)) {
      let v = c.value;
      if (!c.done && c.pa > 0) {
        const r2 = fastSearch(Math.floor(c.state / 18), Math.floor((c.state % 18) / 3), c.state % 3, c.pa, info.enter);
        const e2 = this.expand(g, info, s, r2, c.pa, c.hold, c.fired, boarded, c);
        v = Math.max(v, e2.rest.value + c.value - this.position(g, info, s, Math.floor(c.state / 18), Math.floor((c.state % 18) / 3), c.hold));
        const at = c.value - this.position(g, info, s, Math.floor(c.state / 18), Math.floor((c.state % 18) / 3), c.hold);
        for (const x of e2.cands) if (x.value + at > v) v = x.value + at;
      }
      if (v > best.value) best = { value: v, state: c.state, action: c.action };
    }
    if (!busy && s.hp < s.stats.maxHp && g.map.terrain[s.cell] === 'shallow') {
      const own = isOwnBaseShallow(g, this.p, s.cell);
      if (own || g.map.islandOf[s.cell] >= 0) {
        const hp = Math.min(s.stats.maxHp, s.hp + (own ? 30 : 15));
        const v = this.position(g, info, s, s.cell, s.heading, s.hold, hp) + this.shipValue(g, s) * 0.8 * ((hp - s.hp) / s.stats.maxHp);
        if (v > best.value) return { value: v, steps: [], action: { type: 'repair' } };
      }
    }
    return { value: best.value, steps: stepsTo(r, best.state), action: best.action };
  }

  private expand(
    g: GameState, info: TurnInfo, s: Ship, r: FastSearch, pa: number, hold: readonly number[], fired: readonly Side[], boarded: boolean, prev: Cand | null,
  ): { rest: { value: number; state: number }; cands: Cand[] } {
    const rest = { value: -Infinity, state: r.states[0] }; const cands: Cand[] = [];
    const memo = new Float64Array(CELLS * 6).fill(NaN); const done = new Set<string>();
    const canFire = fired.length === 0 || (s.stats.doubleBroadside && fired.length === 1);
    const shotPa = fired.length === 0 ? 2 : 1;
    const free = s.stats.hold - hold.length;
    for (const st of r.states) { // orden de coste creciente: la primera visita a (celda, rumbo) es la mas barata
      const cell = Math.floor(st / 18), h = Math.floor((st % 18) / 3), k = cell * 6 + h; const left = pa - r.cost[st];
      if (!Number.isNaN(memo[k])) continue;
      const home = hold.length > 0 && isOwnBaseShallow(g, this.p, cell);
      const cur = home ? [] : hold; const gain = home ? sum(hold) : 0;
      const pos = gain + this.position(g, info, s, cell, h, cur) - r.cost[st] * 0.01;
      memo[k] = pos;
      if (pos > rest.value) { rest.value = pos; rest.state = st; }
      if (home && !prev && cell !== s.cell && !done.has('u' + cell)) { // descargar de paso y seguir
        done.add('u' + cell);
        cands.push({ state: st, action: { type: 'move', steps: [] }, value: pos, hold: [], pa: left, fired: [...fired], done: false, chest: null });
      }
      const id = g.map.terrain[cell] === 'shallow' ? g.map.islandOf[cell] : -1;
      if (id >= 0 && free > 0 && prev?.chest?.isl !== id) {
        const I = g.map.islands[id];
        if (!I.explored && left >= EXPLORE_PA) {
          const n = Math.min(free, chestSize(I)); const nh = [...hold, ...Array<number>(n).fill(EXPECTED_INGOT * (n < 6 ? 1.15 : 1))];
          cands.push({ state: st, action: { type: 'explore' }, value: this.position(g, info, s, cell, h, nh), hold: nh, pa: left - EXPLORE_PA, fired: [...fired], done: false, chest: { isl: id, explored: true } });
        } else if (I.explored && I.chest.length > 0) {
          const take = [...I.chest].sort((a, b) => b - a).slice(0, free) as Ingot[]; const nh = [...hold, ...take];
          cands.push({ state: st, action: { type: 'load', ingots: take }, value: this.position(g, info, s, cell, h, nh), hold: nh, pa: left, fired: [...fired], done: false, chest: { isl: id, explored: true } });
        }
      }
      if (canFire && left >= shotPa) for (const x of ARCS[k * 4 + s.stats.range]) {
        if (fired.includes(x.side)) continue;
        for (const e of info.enemies) {
          if (e.ship.cell !== x.cell || !this.sees(g, cell, x.cell)) continue;
          const enf = AXIS[x.cell * CELLS + cell] === e.ship.heading % 3;
          const dmg = cannonDamage(s.stats.fireDmg, x.dist, enf, e.ship.stats.defensePct);
          cands.push({ state: st, action: { type: 'fire', side: x.side, target: e.ship.id }, value: pos + this.hitValue(e, dmg), hold: cur, pa: left - shotPa, fired: [...fired, x.side], done: false, chest: null });
        }
      }
      if (!boarded && left >= 2) for (const e of info.enemies) {
        if (cellDistance(cell, e.ship.cell) !== 1) continue;
        const hp = s.hp - e.ship.stats.boardingDmg; let v = this.hitValue(e, s.stats.boardingDmg) + gain;
        if (hp <= 0) v += -this.shipValue(g, s) - sum(cur);
        else {
          const isInt = cur.every((x) => x === 50 || x === 100 || x === 150);
          const loot = isInt ? resolveBoarding(cur as Ingot[], s.stats.hold, e.ship.hold) : null;
          const nh: readonly number[] = loot ? loot.attackerHold : cur;
          const stolen = loot && s.stats.boardingDmg < e.ship.hp ? e.cargo - sum(loot.defenderHold) : 0;
          v += this.position(g, info, s, cell, h, nh, hp) - this.shipValue(g, s) * 0.6 * (e.ship.stats.boardingDmg / s.stats.maxHp) + this.style.attack * 0.8 * stolen;
        }
        cands.push({ state: st, action: { type: 'board', target: e.ship.id }, value: v, hold: cur, pa: 0, fired: [...fired], done: true, chest: null });
      }
    }
    return { rest, cands };
  }
}
