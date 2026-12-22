// node src/balance.ts tune|matrix starter|open [partidas por cruce / 2]
// tune guarda los estilos ajustados en resultados/estilos-<grupo>.json; matrix los usa si existen.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { CAPTAIN_TRAITS, DEFAULT_RULES, type Rules, SHIP_CLASSES, type ShipClass, SHIPS, type ShipSpec } from '../../shared-engine/src/index.ts';
import { STYLES } from './bot.ts';
import { matrix, OPEN, pct, printMatrix, STARTER, tune } from './league.ts';
import { Pool } from './pool.ts';
import type { Entrant } from './sim.ts';

const [phase = 'matrix', group = 'starter', nArg] = process.argv.slice(2);
const RULES: Rules = DEFAULT_RULES;
const fleets = group === 'open' ? OPEN : STARTER;
const dir = new URL('../resultados/', import.meta.url); mkdirSync(dir, { recursive: true });
const stylesFile = new URL(`estilos-${group}.json`, dir);
const pool = new Pool(); const t0 = Date.now();
if (phase === 'tune') {
  // una generacion por llamada; se reanuda desde el archivo
  const prev = existsSync(stylesFile) ? JSON.parse(readFileSync(stylesFile, 'utf8')) : null;
  const start = prev?.gen !== undefined ? prev : undefined;
  const es = await tune(pool, fleets, RULES, 1, Number(nArg ?? 4), true, start);
  writeFileSync(stylesFile, JSON.stringify({ gen: (start?.gen ?? 0) + 1, entrants: es }, null, 1));
  for (const e of es) console.log('  ', e.fleet.name.padEnd(9), Object.entries(e.style).map(([k, v]) => `${k}=${(v as number).toFixed(2)}`).join(' '));
} else if (phase === 'variants') {
  // las 5 clases (6 barcos iguales, sin capitanes) en liga, con varias versiones del catalogo
  const mono = OPEN.slice(0, 5).map((f) => ({ ...f, captains: 0, fixed: [] as never[] }));
  const st: Entrant[] = existsSync(stylesFile) ? (((x) => x.entrants ?? x)(JSON.parse(readFileSync(stylesFile, 'utf8')))) : [];
  const es = mono.map((fleet) => ({ fleet, style: st.find((e) => e.fleet.name === fleet.name)?.style ?? STYLES.equilibrado }));
  const base = RULES;
  type Patch = Partial<Record<ShipClass, Partial<ShipSpec>>>;
  const patch = (p: Patch): Rules => ({
    ...base, catalog: Object.fromEntries(SHIP_CLASSES.map((c) => [c, { ...SHIPS[c], ...p[c] }])) as Record<ShipClass, ShipSpec>,
  });
  // VARIANTS='{"nombre": {"galleon": {"basePa": 5}}}' para probar otras sin tocar el codigo
  const VARIANTS: Record<string, Rules> = process.env.VARIANTS
    ? Object.fromEntries(Object.entries(JSON.parse(process.env.VARIANTS) as Record<string, Patch>).map(([k, v]) => [k, patch(v)]))
    : {
    'manifiesto': base,
  };
  const n = Number(nArg ?? 12);
  console.log('% medio de victorias de cada clase contra las otras 4 (6 barcos iguales, sin capitanes)');
  console.log('variante'.padEnd(26) + mono.map((f) => f.name.padStart(6)).join('') + '  diferencia');
  for (const [name, rules] of Object.entries(VARIANTS)) {
    const m = await matrix(pool, es, rules, n);
    const av = m.map((row, i) => row.filter((_, j) => j !== i).reduce((s, t) => s + pct(t), 0) / (row.length - 1));
    console.log(name.padEnd(26) + av.map((v) => v.toFixed(0).padStart(6)).join('') + (Math.max(...av) - Math.min(...av)).toFixed(0).padStart(8));
  }
} else if (phase === 'extra') {
  // 1) capitanes: la misma flota con 3 capitanes de un rasgo contra ella misma sin capitanes
  const base = fleets.find((f) => f.name.startsWith(group === 'open' ? 'KFG' : 'B2GS'))!;
  const st: Entrant[] = existsSync(stylesFile) ? (((x) => x.entrants ?? x)(JSON.parse(readFileSync(stylesFile, 'utf8')))) : [];
  const style = st.find((e) => e.fleet.name === base.name)?.style ?? STYLES.equilibrado;
  const traits = CAPTAIN_TRAITS;
  const n = Number(nArg ?? 25);
  const res = await pool.run(traits.map((t) => ({ a: { fleet: { ...base, fixed: [t, t, t] }, style }, b: { fleet: { ...base, fixed: [] }, style }, seed: 5000, n, rules: RULES })));
  console.log(`capitanes (${base.name}, 3 capitanes iguales contra ninguno):`);
  traits.forEach((t, i) => console.log('  ', t.padEnd(18), `${pct(res[i]).toFixed(0)} % | oro ${(res[i].deposited[0] - res[i].deposited[1]).toFixed(0)} por ${res[i].games} partidas -> ${((res[i].deposited[0] - res[i].deposited[1]) / res[i].games).toFixed(0)} por partida`));
  // 2) Galeones con cada estilo predefinido contra la mejor flota del grupo abierto
  if (group === 'open') {
    const foe = st.find((e) => e.fleet.name === '6B')!; const k = fleets.find((f) => f.name === '6K')!;
    const r2 = await pool.run(Object.values(STYLES).map((style) => ({ a: { fleet: k, style }, b: foe, seed: 7000, n, rules: RULES })));
    console.log('6K con cada estilo contra 6B ajustada:');
    Object.keys(STYLES).forEach((name, i) => console.log('  ', name.padEnd(12), `${pct(r2[i]).toFixed(0)} % | oro ${(r2[i].deposited[0] / r2[i].games).toFixed(0)} vs ${(r2[i].deposited[1] / r2[i].games).toFixed(0)} | hunde ${(r2[i].lost[1] / r2[i].games).toFixed(1)} pierde ${(r2[i].lost[0] / r2[i].games).toFixed(1)}`));
  }
} else {
  const es: Entrant[] = existsSync(stylesFile) ? (((x) => x.entrants ?? x)(JSON.parse(readFileSync(stylesFile, 'utf8')))) : fleets.map((fleet) => ({ fleet, style: STYLES.equilibrado }));
  const m = await matrix(pool, es, RULES, Number(nArg ?? 60));
  console.log(`=== ${group}: % de victorias de la fila contra la columna (mapas nuevos, ambos turnos) ===`);
  printMatrix(es, m);
  const all = m.flat(); const g = all.reduce((s, t) => s + t.games, 0);
  console.log(`empieza primero: ${(100 * all.reduce((s, t) => s + t.firstPoints, 0) / g).toFixed(1)} % | empates ${(100 * all.reduce((s, t) => s + t.draws, 0) / g).toFixed(1)} % | rondas ${(all.reduce((s, t) => s + t.rounds, 0) / g).toFixed(1)} | partidas ${g}`);
  writeFileSync(new URL(`matriz-${group}.json`, dir), JSON.stringify({ entrants: es, matrix: m }));
}
console.log(`(${((Date.now() - t0) / 1000).toFixed(0)} s)`);
await pool.close();
