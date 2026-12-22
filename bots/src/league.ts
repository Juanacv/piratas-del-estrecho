import { DEFAULT_RULES, makeRng, randInt, type Rules, type ShipClass } from '../../shared-engine/src/index.ts';
import { type Style, STYLES } from './bot.ts';
import type { Pool, Tally } from './pool.ts';
import type { Entrant, Fleet } from './sim.ts';

const f = (name: string, ships: string, captains: number): Fleet => {
  const m: Record<string, ShipClass> = { S: 'sloop', G: 'schooner', B: 'brigantine', F: 'frigate', K: 'galleon' };
  return { name, ships: [...ships].map((c) => m[c]), captains };
};
/** S Balandro, G Goleta, B Bergantin, F Fragata, K Galeon. Los 3 primeros son los activos. */
export const STARTER: readonly Fleet[] = [
  f('6S+4c', 'SSSSSS', 4), f('4G+2c', 'GGGG', 2), f('F2G+1c', 'FGG', 1), f('F4S', 'FSSSS', 0), f('FBS', 'FBS', 0),
  f('2BS+3c', 'BBS', 3), f('B2GS+1c', 'BGGS', 1), f('K2S+1c', 'KSS', 1),
];
export const OPEN: readonly Fleet[] = [
  f('6S', 'SSSSSS', 3), f('6G', 'GGGGGG', 3), f('6B', 'BBBBBB', 3), f('6F', 'FFFFFF', 3), f('6K', 'KKKKKK', 3),
  f('K2S+3K', 'KSSKKK', 3), f('2GF+3F', 'GGFFFF', 3), f('KFG+KFG', 'KFGKFG', 3),
];

const mutate = (s: Style, rng: () => number): Style => {
  const k = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v * Math.exp((rng() - 0.5) * 1.4)));
  return {
    attack: k(s.attack, 0.1, 5), hunt: k(s.hunt + 0.03, 0, 3), caution: k(s.caution, 0.02, 2),
    shipValue: k(s.shipValue, 100, 3000), gamma: Math.min(0.98, Math.max(0.75, s.gamma + (rng() - 0.5) * 0.08)), camp: k(s.camp + 20, 0, 3000),
  };
};
export interface League { readonly entrants: Entrant[]; readonly matrix: Tally[][] }

/** Cada generacion, cada flota prueba estilos contra el campo actual y se queda con el mejor. */
export const tune = async (pool: Pool, fleets: readonly Fleet[], rules: Rules, gens = 3, n = 4, log = false, start?: { entrants: Entrant[]; gen: number }): Promise<Entrant[]> => {
  const g0 = start?.gen ?? 0; const rng = makeRng(7 + g0); const presets = Object.values(STYLES);
  let cur: Entrant[] = start?.entrants ?? fleets.map((fleet) => ({ fleet, style: STYLES.equilibrado }));
  for (let gen = g0; gen < g0 + gens; gen++) {
    const cands = cur.map((e) => [e.style, ...(gen === 0 ? presets : [presets[randInt(rng, presets.length)]]), ...Array.from({ length: gen === 0 ? 2 : 6 }, () => mutate(rng() < 0.7 ? e.style : presets[randInt(rng, presets.length)], rng))]);
    const jobs = cur.flatMap((e, i) => cands[i].flatMap((style) => cur.map((b) => ({ a: { fleet: e.fleet, style }, b, seed: 10000 * (gen + 1), n, rules }))));
    const res = await pool.run(jobs); let at = 0;
    cur = cur.map((e, i) => {
      let best = e.style, bv = -1;
      for (const style of cands[i]) { let v = 0; for (let k = 0; k < fleets.length; k++) { const t = res[at++]; v += t.aPoints / t.games; } if (v > bv) { bv = v; best = style; } }
      return { fleet: e.fleet, style: best };
    });
    if (log) console.log(`  generacion ${gen + 1}`);
  }
  return cur;
};
export const matrix = async (pool: Pool, es: readonly Entrant[], rules: Rules = DEFAULT_RULES, n = 150): Promise<Tally[][]> => {
  const res = await pool.run(es.flatMap((a) => es.map((b) => ({ a, b, seed: 900000, n, rules }))));
  return es.map((_, i) => res.slice(i * es.length, (i + 1) * es.length));
};
export const pct = (t: Tally): number => (100 * t.aPoints) / t.games;
export const printMatrix = (es: readonly Entrant[], m: readonly (readonly Tally[])[]): void => {
  const w = 9; const L = es.length;
  console.log(''.padEnd(w) + es.map((e) => e.fleet.name.padStart(w)).join('') + '   | media  oro  hundidos  perdidas(oro)');
  es.forEach((e, i) => {
    const o = m[i].filter((_, j) => j !== i); const g = o.reduce((s, t) => s + t.games, 0); const av = (k: (t: Tally) => number): number => o.reduce((s, t) => s + k(t), 0) / g;
    console.log(e.fleet.name.padEnd(w) + m[i].map((t) => pct(t).toFixed(0).padStart(w)).join('')
      + `   | ${(o.reduce((s, t) => s + pct(t), 0) / (L - 1)).toFixed(0).padStart(4)} ${av((t) => t.deposited[0]).toFixed(0).padStart(6)} ${av((t) => t.lost[0]).toFixed(1).padStart(6)} ${av((t) => t.lostCost[0]).toFixed(0).padStart(9)}`);
  });
};
