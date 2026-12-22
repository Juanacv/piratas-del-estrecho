import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import type { Rules } from '../../shared-engine/src/index.ts';
import { type Entrant, type MatchResult, playMatch } from './sim.ts';

/** Enfrentamiento: `n` mapas desde `seed`, cada uno jugado dos veces cambiando quien empieza. */
export interface Job { readonly a: Entrant; readonly b: Entrant; readonly seed: number; readonly n: number; readonly rules: Rules }
export interface Tally {
  games: number; aPoints: number; firstPoints: number; draws: number;
  score: [number, number]; deposited: [number, number]; lost: [number, number]; lostCost: [number, number]; rounds: number; annihilated: [number, number];
}
export const runJob = (j: Job): Tally => {
  const t: Tally = { games: 0, aPoints: 0, firstPoints: 0, draws: 0, score: [0, 0], deposited: [0, 0], lost: [0, 0], lostCost: [0, 0], rounds: 0, annihilated: [0, 0] };
  const add = (r: MatchResult, flip: boolean): void => {
    const pts = r.winner === 'draw' ? 0.5 : r.winner === 0 ? 1 : 0;
    t.games++; t.firstPoints += pts; t.aPoints += flip ? 1 - pts : pts; if (r.winner === 'draw') t.draws++; t.rounds += r.rounds;
    for (const k of [0, 1] as const) {
      const i = flip ? 1 - k : k;
      t.score[k] += r.scores[i]; t.deposited[k] += r.deposited[i]; t.lost[k] += r.lost[i]; t.lostCost[k] += r.lostCost[i];
      if (r.lost[i] === (k === 0 ? j.a : j.b).fleet.ships.length) t.annihilated[k]++;
    }
  };
  for (let i = 0; i < j.n; i++) {
    add(playMatch(j.seed + i, j.a, j.b, j.rules).result, false);
    add(playMatch(j.seed + i, j.b, j.a, j.rules).result, true);
  }
  return t;
};
/** n = 0: una sola partida, devuelve el resultado sin agregar (para la campana). */
if (!isMainThread) parentPort!.on('message', ({ i, job }: { i: number; job: Job }) =>
  parentPort!.postMessage({ i, t: job.n === 0 ? playMatch(job.seed, job.a, job.b, job.rules).result : runJob(job) }));

export class Pool {
  private workers = Array.from({ length: Number(process.env.WORKERS ?? Math.max(1, Math.floor(availableParallelism() / 2) - 1)) }, () => new Worker(new URL(import.meta.url)));
  run(jobs: readonly Job[]): Promise<Tally[]> { return this.runAny<Tally>(jobs); }
  runSingle(jobs: readonly Job[]): Promise<MatchResult[]> { return this.runAny<MatchResult>(jobs.map((j) => ({ ...j, n: 0 }))); }
  private runAny<T>(jobs: readonly Job[]): Promise<T[]> {
    return new Promise((resolve, reject) => {
      const out: T[] = Array(jobs.length); let next = 0, done = 0;
      if (jobs.length === 0) { resolve(out); return; }
      const feed = (w: Worker): void => { if (next < jobs.length) { w.postMessage({ i: next, job: jobs[next] }); next++; } };
      for (const w of this.workers) {
        w.removeAllListeners();
        w.on('error', reject);
        w.on('message', ({ i, t }: { i: number; t: T }) => { out[i] = t; if (++done === jobs.length) resolve(out); else feed(w); });
        feed(w);
      }
    });
  }
  async close(): Promise<void> { await Promise.all(this.workers.map((w) => w.terminate())); }
}
