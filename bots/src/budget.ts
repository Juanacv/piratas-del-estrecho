// Liga de presupuesto: todas las flotas maximales que caben en el oro inicial, con unos precios dados.
// node src/budget.ts tune|matrix [mapas]   (PRICES='{"sloop":250}' y PATCH='{"sloop":{"hold":5}}' opcionales)
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { DEFAULT_RULES, type Rules, SHIP_CLASSES, type ShipClass, SHIPS, type ShipSpec, STARTING_GOLD } from '../../shared-engine/src/index.ts';
import { STYLES } from './bot.ts';
import { matrix, pct } from './league.ts';
import { Pool } from './pool.ts';
import type { Entrant, Fleet } from './sim.ts';

const patch = JSON.parse(process.env.PATCH ?? '{}') as Partial<Record<ShipClass, Partial<ShipSpec>>>;
const prices = JSON.parse(process.env.PRICES ?? '{}') as Partial<Record<ShipClass, number>>;
const catalog = Object.fromEntries(SHIP_CLASSES.map((c) => [c, { ...SHIPS[c], ...patch[c], cost: prices[c] ?? SHIPS[c].cost }])) as Record<ShipClass, ShipSpec>;
const RULES: Rules = { ...DEFAULT_RULES, catalog };
const LETTER: Record<ShipClass, string> = { sloop: 'S', schooner: 'G', brigantine: 'B', frigate: 'F', galleon: 'K' };

/** Flotas de 3 a 6 barcos que caben en el oro y a las que ya no se puede anadir otro barco. Activos: los 3 mas caros. */
export const budgetFleets = (gold = STARTING_GOLD): Fleet[] => {
  const out: Fleet[] = [];
  const rec = (i: number, cur: ShipClass[], cost: number): void => {
    if (cur.length >= 3 && !(cur.length < 6 && SHIP_CLASSES.some((k) => cost + catalog[k].cost <= gold))) {
      const ships = [...cur].sort((a, b) => catalog[b].cost - catalog[a].cost);
      out.push({ name: ships.map((c) => LETTER[c]).join(''), ships, captains: 0, fixed: [] });
    }
    if (cur.length === 6) return;
    for (let j = i; j < SHIP_CLASSES.length; j++) if (cost + catalog[SHIP_CLASSES[j]].cost <= gold) rec(j, [...cur, SHIP_CLASSES[j]], cost + catalog[SHIP_CLASSES[j]].cost);
  };
  rec(0, [], 0);
  return out;
};

const [phase = 'matrix', nArg] = process.argv.slice(2);
const tag = Object.entries(prices).map(([k, v]) => `${LETTER[k as ShipClass]}${v}`).join('-') || 'precios-actuales';
const dir = new URL('../resultados/', import.meta.url); mkdirSync(dir, { recursive: true });
const file = new URL(`presupuesto-${tag}.json`, dir);
const fleets = budgetFleets(); const pool = new Pool(); const t0 = Date.now();
if (phase === 'tune') {
  // cada flota elige el mejor estilo predefinido contra todas las demas (que juegan 'equilibrado')
  const presets = Object.entries(STYLES); const n = Number(nArg ?? 2);
  const field = fleets.map((fleet) => ({ fleet, style: STYLES.equilibrado }));
  const res = await pool.run(fleets.flatMap((fleet) => presets.flatMap(([, style]) => field.map((b) => ({ a: { fleet, style }, b, seed: 31000, n, rules: RULES })))));
  let at = 0;
  const es: Entrant[] = fleets.map((fleet) => {
    let best = presets[0]; let bv = -1;
    for (const p of presets) { let v = 0; for (let k = 0; k < field.length; k++) v += pct(res[at++]); if (v > bv) { bv = v; best = p; } }
    return { fleet, style: best[1] };
  });
  writeFileSync(file, JSON.stringify(es));
  console.log(es.map((e) => `${e.fleet.name}:${presets.find(([, s]) => s === e.style)![0]}`).join(' '));
} else {
  const es: Entrant[] = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : fleets.map((fleet) => ({ fleet, style: STYLES.equilibrado }));
  const m = await matrix(pool, es, RULES, Number(nArg ?? 8));
  const rows = es.map((e, i) => ({ e, v: m[i].filter((_, j) => j !== i).reduce((s, t) => s + pct(t), 0) / (es.length - 1) })).sort((a, b) => b.v - a.v);
  console.log(`precios: ${SHIP_CLASSES.map((c) => `${LETTER[c]} ${catalog[c].cost}`).join(', ')} | ${es.length} flotas`);
  for (const r of rows) console.log(`  ${r.e.fleet.name.padEnd(7)} ${String(r.e.fleet.ships.reduce((s, c) => s + catalog[c].cost, 0)).padStart(5)}  ${r.v.toFixed(0).padStart(3)} %`);
  // valor de cada clase: % medio de las flotas que la incluyen, ponderado por cuantas lleva
  for (const c of SHIP_CLASSES) {
    let w = 0, s = 0; for (const r of rows) { const k = r.e.fleet.ships.filter((x) => x === c).length; w += k; s += k * r.v; }
    console.log(`  clase ${catalog[c].name.padEnd(10)} ${w ? (s / w).toFixed(0) : '-'} % (en flotas que la usan)`);
  }
  writeFileSync(new URL(`presupuesto-${tag}-matriz.json`, dir), JSON.stringify({ entrants: es, matrix: m }));
}
console.log(`(${((Date.now() - t0) / 1000).toFixed(0)} s)`);
await pool.close();
