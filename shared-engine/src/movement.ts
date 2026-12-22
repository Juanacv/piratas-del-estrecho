import { type Cube, eq, key, mod6, neighbor } from './hex.ts';

export interface MoveConfig { readonly hexPerFreeTurn: number }
export const DEFAULT_MOVE_CONFIG: MoveConfig = { hexPerFreeTurn: 2 };

/** `straight` = min(rectoAcum, hexPerFreeTurn). */
export interface MoveState { readonly hex: Cube; readonly heading: number; readonly straight: number }
export type StepType = 'forward' | 'freeTurn' | 'pivot';
export interface Successor { readonly state: MoveState; readonly cost: number; readonly type: StepType }
/** Coste de entrar en el hexagono: 1 (mar profundo), 2 (aguas someras) o null (tierra, roca de base, barco vivo). */
export type StepCost = (c: Cube) => number | null;

export const stateKey = (s: MoveState): string => `${s.hex.x},${s.hex.z},${s.heading},${s.straight}`;

export const successors = (s: MoveState, stepCost: StepCost, cfg: MoveConfig = DEFAULT_MOVE_CONFIG): Successor[] => {
  const out: Successor[] = [];
  const ahead = neighbor(s.hex, s.heading);
  const enter = stepCost(ahead);
  if (enter !== null) {
    out.push({
      state: { hex: ahead, heading: s.heading, straight: Math.min(s.straight + 1, cfg.hexPerFreeTurn) },
      cost: enter, type: 'forward',
    });
  }
  for (const d of [1, -1]) {
    const heading = mod6(s.heading + d);
    // un solo giro libre cada vez: tras girar, el contador vuelve a 0
    if (s.straight >= cfg.hexPerFreeTurn) {
      out.push({ state: { hex: s.hex, heading, straight: 0 }, cost: 0, type: 'freeTurn' });
    }
    // giro de pago (rectoAcum < N): 1 PA por 60 grados y reinicia el contador (manifiesto 1.0.13)
    if (s.straight < cfg.hexPerFreeTurn) out.push({ state: { hex: s.hex, heading, straight: 0 }, cost: 1, type: 'pivot' });
  }
  return out;
};

interface Node { state: MoveState; cost: number; prev: string | null; type: StepType | null }
export interface SearchResult { readonly start: MoveState; readonly nodes: ReadonlyMap<string, Node> }

class MinHeap {
  private a: Array<[number, string]> = [];
  get size(): number { return this.a.length; }
  push(item: [number, string]): void {
    const a = this.a; a.push(item);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (a[p][0] <= a[i][0]) break;
      [a[p], a[i]] = [a[i], a[p]]; i = p;
    }
  }
  pop(): [number, string] {
    const a = this.a; const top = a[0]; const last = a.pop()!;
    if (a.length > 0) {
      a[0] = last; let i = 0;
      for (;;) {
        const l = 2 * i + 1, r = l + 1; let m = i;
        if (l < a.length && a[l][0] < a[m][0]) m = l;
        if (r < a.length && a[r][0] < a[m][0]) m = r;
        if (m === i) break;
        [a[m], a[i]] = [a[i], a[m]]; i = m;
      }
    }
    return top;
  }
}

/** Dijkstra sobre el espacio de estados (hexagono, rumbo, min(rectoAcum, N)) = 256 x 6 x 3, limitado a `pa`. */
export const search = (
  start: { hex: Cube; heading: number }, pa: number, stepCost: StepCost, cfg: MoveConfig = DEFAULT_MOVE_CONFIG,
): SearchResult => {
  const s0: MoveState = { hex: start.hex, heading: mod6(start.heading), straight: 0 };
  const nodes = new Map<string, Node>();
  const heap = new MinHeap();
  nodes.set(stateKey(s0), { state: s0, cost: 0, prev: null, type: null });
  heap.push([0, stateKey(s0)]);
  while (heap.size > 0) {
    const [c, k] = heap.pop();
    const node = nodes.get(k)!;
    if (c > node.cost) continue;
    for (const nx of successors(node.state, stepCost, cfg)) {
      const cost = c + nx.cost;
      if (cost > pa) continue;
      const nk = stateKey(nx.state);
      const old = nodes.get(nk);
      if (!old || cost < old.cost) {
        nodes.set(nk, { state: nx.state, cost, prev: k, type: nx.type });
        heap.push([cost, nk]);
      }
    }
  }
  return { start: s0, nodes };
};

export interface PathStep { readonly type: StepType; readonly hex: Cube; readonly heading: number; readonly cumulativeCost: number }
export interface Path { readonly cost: number; readonly heading: number; readonly steps: PathStep[] }

/** Ruta mas barata hasta `hex` (opcionalmente con un rumbo final concreto: rueda del raton). */
export const pathTo = (res: SearchResult, hex: Cube, finalHeading?: number): Path | null => {
  let best: Node | null = null; let bestKey = '';
  for (const [k, n] of res.nodes) {
    if (!eq(n.state.hex, hex)) continue;
    if (finalHeading !== undefined && n.state.heading !== mod6(finalHeading)) continue;
    if (!best || n.cost < best.cost) { best = n; bestKey = k; }
  }
  if (!best) return null;
  const steps: PathStep[] = [];
  for (let k: string | null = bestKey; k; ) {
    const n: Node = res.nodes.get(k)!;
    if (n.type) steps.push({ type: n.type, hex: n.state.hex, heading: n.state.heading, cumulativeCost: n.cost });
    k = n.prev;
  }
  steps.reverse();
  return { cost: best.cost, heading: best.state.heading, steps };
};

/** Hexagonos alcanzables con los PA dados -> coste minimo. */
export const reachableHexes = (res: SearchResult): Map<string, { hex: Cube; cost: number }> => {
  const out = new Map<string, { hex: Cube; cost: number }>();
  for (const n of res.nodes.values()) {
    const k = key(n.state.hex); const o = out.get(k);
    if (!o || n.cost < o.cost) out.set(k, { hex: n.state.hex, cost: n.cost });
  }
  return out;
};

/** "Clamp" de la previsualizacion: ultimo hexagono alcanzable mas cercano al cursor (desempate: menor coste). */
export const bestReachableToward = (res: SearchResult, target: Cube, dist: (a: Cube, b: Cube) => number): { hex: Cube; cost: number } => {
  let best: { hex: Cube; cost: number } | null = null; let bd = Infinity;
  for (const r of reachableHexes(res).values()) {
    const d = dist(r.hex, target);
    if (d < bd || (d === bd && best && r.cost < best.cost)) { best = r; bd = d; }
  }
  return best!;
};
