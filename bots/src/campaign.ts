// Liga persistente: monedero, compras, perdida permanente de barcos y quiebra a lo largo de muchas partidas.
// node src/campaign.ts   (VARIANTS='{"nombre": {"payout": 0.5, "winBonus": 600}}' para comparar)
import { DEFAULT_RULES, type Inventory, makeRng, MAX_SHIPS_PER_MATCH, MIN_SHIPS_TO_PLAY, randInt, type Rules, SHIP_CLASSES, type ShipClass, SHIPS, STARTING_GOLD, removeSunkShips, WIN_BONUS } from '../../shared-engine/src/index.ts';
import { STYLES, type Style } from './bot.ts';
import { Pool } from './pool.ts';

interface Lever { payout: number; winBonus: number; prices?: Partial<Record<ShipClass, number>>; sloopHold?: number }
interface Player { gold: number; inv: Inventory; spend: number; style: Style; wins: number; resets: number }
const PLAYERS = 40, MATCHES = 20;

const run = async (pool: Pool, lv: Lever) => {
  const catalog = Object.fromEntries(SHIP_CLASSES.map((c) => [c, { ...SHIPS[c], cost: lv.prices?.[c] ?? SHIPS[c].cost, ...(c === 'sloop' && lv.sloopHold ? { hold: lv.sloopHold } : {}) }])) as Rules['catalog'];
  const rules: Rules = { ...DEFAULT_RULES, catalog };
  const rng = makeRng(99);
  const styles = [STYLES.mercader, STYLES.equilibrado, STYLES.corsario, STYLES.cazador];
  // jugadores: cuanto de su oro gastan en cada fase de compra (25 %, 50 %, 100 %)
  const ps: Player[] = Array.from({ length: PLAYERS }, (_, i) => ({ gold: STARTING_GOLD, inv: { ships: [], captains: [] }, spend: [0.25, 0.5, 1][i % 3], style: styles[i % 4], wins: 0, resets: 0 }));
  const cost = (c: ShipClass) => catalog[c].cost;
  const buy = (p: Player): void => {
    const ships = [...p.inv.ships]; let budget = Math.max(p.gold * p.spend, 0); let gold = p.gold;
    // primero completar 3 barcos con lo mas caro que quepa repartiendo el oro, luego reservas con el presupuesto
    while (ships.length < MAX_SHIPS_PER_MATCH) {
      const need = Math.max(0, MIN_SHIPS_TO_PLAY - ships.length);
      const cap = need > 0 ? (gold - (need - 1) * cost('sloop')) : Math.min(gold, budget);
      const opts = SHIP_CLASSES.filter((c) => cost(c) <= cap).sort((a, b) => cost(b) - cost(a));
      if (opts.length === 0) break;
      const c = need > 0 ? opts[0] : opts[randInt(rng, Math.min(2, opts.length))];
      ships.push(c); gold -= cost(c); budget -= cost(c);
    }
    p.inv = { ...p.inv, ships }; p.gold = gold;
  };
  const value = (p: Player) => p.inv.ships.reduce((s, c) => s + cost(c), 0);
  const log: string[] = []; let richerWins = 0, decided = 0; let incTop = 0, incOther = 0, nInc = 0;
  for (let m = 0; m < MATCHES; m++) {
    ps.forEach(buy);
    const order = ps.map((_, i) => i).sort(() => rng() - 0.5);
    const pairs = Array.from({ length: PLAYERS / 2 }, (_, k) => [order[2 * k], order[2 * k + 1]]);
    const entrant = (p: Player) => {
      const ships = [...p.inv.ships].sort((a, b) => cost(b) - cost(a));
      return { fleet: { name: '', ships, captains: 0, fixed: [] }, style: p.style };
    };
    const res = await pool.runSingle(pairs.map(([a, b], k) => ({ a: entrant(ps[a]), b: entrant(ps[b]), seed: 700000 + m * 100 + k, n: 0, rules })));
    res.forEach((r, k) => {
      const [a, b] = pairs[k];
      const va = value(ps[a]), vb = value(ps[b]);
      if (r.winner !== 'draw') { incTop += r.deposited[r.winner] * lv.payout + lv.winBonus; incOther += r.deposited[1 - r.winner] * lv.payout; nInc++; }
      if (r.winner !== 'draw' && va !== vb) { decided++; if ((r.winner === 0) === (va > vb)) richerWins++; }
      [a, b].forEach((pi, side) => {
        const p = ps[pi]; const win = r.winner === side;
        p.wins += win ? 1 : 0;
        p.inv = removeSunkShips(p.inv, r.lostShips[side]);
        p.gold += Math.round(r.deposited[side] * lv.payout) + (win ? lv.winBonus : 0);
        const missing = MIN_SHIPS_TO_PLAY - p.inv.ships.length; // quiebra con los precios de la variante
        if (missing > 0 && p.gold < missing * Math.min(...SHIP_CLASSES.map(cost))) { p.gold = STARTING_GOLD; p.resets++; }
      });
    });
    if ([0, 4, 9, 19].includes(m)) {
      const w = ps.map((p) => p.gold + value(p)).sort((x, y) => x - y);
      const gini = w.reduce((s, x, i) => s + (2 * (i + 1) - w.length - 1) * x, 0) / (w.length * w.reduce((s, x) => s + x, 0));
      const k = ps.filter((p) => p.inv.ships.includes('galleon')).length;
      log.push(`tras ${String(m + 1).padStart(2)}: patrimonio mediano ${w[w.length >> 1]}, max ${w[w.length - 1]}, gini ${gini.toFixed(2)}, con Galeon ${Math.round(100 * k / PLAYERS)} %`);
    }
  }
  const bySpend = [0.25, 0.5, 1].map((s) => { const g = ps.filter((p) => p.spend === s); return `${s * 100}%: ${Math.round(100 * g.reduce((a, p) => a + p.wins, 0) / (g.length * MATCHES))} % vic.`; });
  log.push(`cobro medio por partida: ganador ${Math.round(incTop / nInc)}, perdedor ${Math.round(incOther / nInc)}`);
  log.push(`la flota mas cara gana ${Math.round(100 * richerWins / decided)} % | quiebras ${ps.reduce((s, p) => s + p.resets, 0)} | victorias segun cuanto gastan: ${bySpend.join(', ')}`);
  return log;
};

const VARIANTS: Record<string, Lever> = process.env.VARIANTS ? JSON.parse(process.env.VARIANTS) : {
  'manifiesto (100 % de lo descargado + 600 al ganador)': { payout: 1, winBonus: WIN_BONUS },
};
const pool = new Pool(); const t0 = Date.now();
for (const [name, lv] of Object.entries(VARIANTS)) { console.log(`== ${name}`); for (const l of await run(pool, lv)) console.log('  ' + l); }
console.log(`(${((Date.now() - t0) / 1000).toFixed(0)} s)`);
await pool.close();
