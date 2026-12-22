/** Generador determinista (mulberry32). El estado es un entero serializable: misma semilla => misma partida. */
export interface RngState { s: number }
export const nextRandom = (r: RngState): number => {
  r.s = (r.s + 0x6d2b79f5) | 0;
  let t = r.s;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
export const makeRng = (seed: number): (() => number) => {
  const r: RngState = { s: seed | 0 };
  return () => nextRandom(r);
};
export const randInt = (rng: () => number, n: number): number => Math.min(n - 1, Math.floor(rng() * n));
