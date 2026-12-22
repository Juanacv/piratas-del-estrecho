import { type CaptainTrait, CAPTAIN_TRAITS, createGame, DEFAULT_RULES, type GameState, makeRng, type PlayerId, randInt, type Rules, scoreOf, type ShipClass } from '../../shared-engine/src/index.ts';
import { Bot, type Style } from './bot.ts';

export interface Fleet { readonly name: string; readonly ships: readonly ShipClass[]; readonly captains: number; readonly fixed?: readonly CaptainTrait[] }
export interface Entrant { readonly fleet: Fleet; readonly style: Style }
export interface MatchResult {
  winner: PlayerId | 'draw'; scores: [number, number]; lostShips: [ShipClass[], ShipClass[]]; deposited: [number, number]; lost: [number, number]; lostCost: [number, number]; rounds: number;
}
export const playMatch = (seed: number, a: Entrant, b: Entrant, rules: Rules = DEFAULT_RULES): { result: MatchResult; game: GameState } => {
  const rng = makeRng(seed ^ 0x5bd1e995);
  const setup = (e: Entrant) => ({
    active: e.fleet.ships.slice(0, 3), reserve: e.fleet.ships.slice(3),
    captains: e.fleet.fixed ? [...e.fleet.fixed] : Array.from({ length: e.fleet.captains }, () => CAPTAIN_TRAITS[randInt(rng, CAPTAIN_TRAITS.length)]),
  });
  const g = createGame(seed, [setup(a), setup(b)], rules);
  const bots = [new Bot(0, a.style, seed * 2 + 1), new Bot(1, b.style, seed * 2 + 2)];
  bots[0].deploy(g); bots[1].deploy(g);
  for (let n = 0; g.phase === 'play'; n++) {
    if (n > 2000) throw new Error('la partida no termina');
    bots[g.current].playTurn(g);
  }
  const by = <T>(f: (p: PlayerId) => T): [T, T] => [f(0), f(1)];
  return {
    game: g,
    result: {
      winner: g.winner!, scores: by((p) => scoreOf(g, p)), deposited: by((p) => g.players[p].deposited.reduce((s, v) => s + v, 0)),
      lostShips: by((p) => [...g.players[p].lost]), lost: by((p) => g.players[p].lost.length), lostCost: by((p) => g.players[p].lost.reduce((s, c) => s + g.rules.catalog[c].cost, 0)), rounds: g.round,
    },
  };
};
