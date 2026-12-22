import test from 'node:test';
import assert from 'node:assert/strict';
import {
  act, ACTIVATION_SECONDS, meanIslandDistance, REFILL_ROUND, type Action, CELLS, cellDistance, createGame, cubeOf, deployFleet, distance, enterCosts, fastSearch, freeBaseCells, type GameState,
  generateMap, isOwnBaseShallow, key, makeRng, MOVE_STATES, neighborCells, NEIGHBOR, onBorder, type PlayerId, type PlayerSetup, randInt, RuleError,
  scoreOf, search, settle, shipsOf, shotPreview, stateKey, stepsTo, UNREACHED,
} from '../src/index.ts';

const setup = (o: Partial<PlayerSetup> = {}): PlayerSetup => ({ active: ['sloop', 'schooner', 'frigate'], reserve: [], captains: [], ...o });
const started = (seed = 1, a = setup(), b = setup()): GameState => {
  const g = createGame(seed, [a, b]);
  for (const p of [0, 1] as const) {
    deployFleet(g, p, freeBaseCells(g, p).slice(0, 3).map((cell, i) => ({ fleetIndex: i, captain: g.players[p].captains[i] ?? null, cell, heading: 0 })));
  }
  return g;
};
/** Celda de mar profundo cuyos vecinos (radio r) son todos mar profundo, lejos de las bases. */
const openSea = (g: GameState, r = 1): number => {
  for (let c = 0; c < CELLS; c++) {
    if (onBorder(cubeOf(c)) || g.map.bases.some((b) => cellDistance(b, c) <= 3 + r)) continue;
    let ok = true;
    for (let d = 0; d < CELLS && ok; d++) if (cellDistance(c, d) <= r && (g.map.terrain[d] !== 'deep' || onBorder(cubeOf(d)))) ok = false;
    if (ok) return c;
  }
  throw new Error('sin mar abierto');
};

test('mapas: 7 islas, 60 lingotes, someras adyacentes a su tierra y canales navegables (200 semillas)', () => {
  for (let seed = 0; seed < 200; seed++) {
    const m = generateMap(makeRng(seed));
    assert.equal(m.islands.length, 7);
    assert.equal(m.islands.filter((i) => i.central).length, 1);
    assert.equal(m.islands[0].land.length, 3);
    assert.notEqual(m.bases[0], m.bases[1]);
    for (let c = 0; c < CELLS; c++) {
      if (m.terrain[c] === 'shallow') assert.ok(neighborCells(c).some((n) => m.terrain[n] === 'base' || (m.terrain[n] === 'land' && m.islandOf[n] === m.islandOf[c])));
      if (m.terrain[c] === 'land') assert.ok(!onBorder(cubeOf(c)));
    }
    for (const b of m.bases) assert.equal(neighborCells(b).filter((n) => m.terrain[n] === 'shallow').length, 6);
    for (const i of m.islands) for (const s of i.shallows) for (const b of m.bases) assert.ok(cellDistance(s, b) > 2);
    // todo el mar esta conectado
    const seen = new Set([neighborCells(m.bases[0])[0]]);
    for (const c of seen) for (const n of neighborCells(c)) if (m.terrain[n] === 'deep' || m.terrain[n] === 'shallow') seen.add(n);
    assert.equal(seen.size, m.terrain.filter((t) => t === 'deep' || t === 'shallow').length);
  }
});

test('fastSearch da los mismos costes que search y sus pasos son legales', () => {
  for (let seed = 0; seed < 10; seed++) {
    const g = started(seed); const s = g.ships[seed % 6]; const enter = enterCosts(g);
    const slow = search({ hex: cubeOf(s.cell), heading: s.heading }, 8, (c) => {
      for (let i = 0; i < CELLS; i++) if (key(cubeOf(i)) === key(c)) return enter[i] || null;
      return null;
    });
    const fast = fastSearch(s.cell, s.heading, 0, 8, enter);
    let n = 0;
    for (let st = 0; st < MOVE_STATES; st++) {
      if (fast.cost[st] === UNREACHED) continue;
      n++;
      const node = slow.nodes.get(stateKey({ hex: cubeOf(Math.floor(st / 18)), heading: Math.floor((st % 18) / 3), straight: st % 3 }));
      assert.equal(node?.cost, fast.cost[st]);
      let cell = s.cell, h = s.heading;
      for (const k of stepsTo(fast, st)) { if (k === 'F') cell = NEIGHBOR[cell * 6 + h]; else h = (h + (k === 'S' ? 1 : 5)) % 6; }
      assert.deepEqual([cell, h], [Math.floor(st / 18), Math.floor((st % 18) / 3)]);
    }
    assert.equal(n, slow.nodes.size);
  }
});

test('despliegue: solo en la base propia, sin repetir hexagono ni capitan', () => {
  const g = createGame(3, [setup({ captains: ['lobo_de_mar'] }), setup()]);
  const cells = freeBaseCells(g, 0);
  const place = (o: object = {}) => cells.slice(0, 3).map((cell, i) => ({ fleetIndex: i, captain: null, cell, heading: 0, ...o }));
  assert.throws(() => deployFleet(g, 0, place({ cell: cells[0] })), RuleError);
  assert.throws(() => deployFleet(g, 0, place({ captain: 'lobo_de_mar' })), RuleError);
  assert.throws(() => deployFleet(g, 0, place({ cell: freeBaseCells(g, 1)[0] })), RuleError);
  assert.equal(g.ships.length, 0);
  deployFleet(g, 0, place());
  assert.equal(g.phase, 'deploy');
  deployFleet(g, 1, freeBaseCells(g, 1).slice(0, 3).map((cell, i) => ({ fleetIndex: i, captain: null, cell, heading: 0 })));
  assert.equal(g.phase, 'play'); assert.equal(g.round, 1);
});

test('mover: ruta ilegal no cambia nada; PA y giro libre se conservan entre movimientos de la misma activacion', () => {
  const g = started(5); const s = g.ships[0]; const c = openSea(g, 2);
  s.cell = NEIGHBOR[c * 6 + 3]; s.heading = 0; g.wind = 2; // traves: 8 PA
  act(g, 0, { type: 'activate', ship: s.id });
  assert.equal(g.activation!.pa, 8);
  const before = JSON.stringify(g);
  assert.throws(() => act(g, 0, { type: 'move', steps: ['S', 'S', 'S', 'S', 'S', 'S', 'S', 'S', 'S'] }), RuleError);
  assert.equal(JSON.stringify(g), before);
  act(g, 0, { type: 'move', steps: ['F'] });
  act(g, 0, { type: 'move', steps: ['F', 'S'] });
  assert.equal(g.activation!.pa, 6);           // el giro sale gratis
  assert.throws(() => act(g, 1, { type: 'pass' }), RuleError);
  act(g, 0, { type: 'endActivation' });
  assert.throws(() => act(g, 0, { type: 'activate', ship: s.id }), RuleError);
});

test('disparo, hundimiento con perdida de carga y capitan, y reserva solo al inicio del turno', () => {
  const g = started(7, setup({ active: ['galleon', 'sloop', 'sloop'] }), setup({ reserve: ['sloop'], captains: ['lobo_de_mar', 'contrabandista'] }));
  const G = g.ships[0], T = g.ships[3]; const c = openSea(g, 1);
  G.cell = c; G.heading = 0; T.cell = NEIGHBOR[c * 6 + 1]; T.heading = 0; T.hold = [150, 100]; T.hp = 40; g.wind = 2;
  assert.equal(T.captain, 'lobo_de_mar');
  act(g, 0, { type: 'activate', ship: 0 });
  assert.throws(() => act(g, 0, { type: 'fire', side: 'port', target: T.id }), RuleError);
  assert.deepEqual(shotPreview(g, G, 'starboard', T), { damage: 48, enfilade: false, distance: 1 });
  act(g, 0, { type: 'fire', side: 'starboard', target: T.id });
  assert.equal(T.sunk, true); assert.deepEqual(T.hold, []); assert.deepEqual(G.hold, []);
  assert.deepEqual(g.barrels, [{ cell: NEIGHBOR[c * 6 + 1], ingots: [150, 100] }]); // tonel en el hexagono del hundimiento
  assert.equal(g.activation!.pa, 3); // Galeon 5 PA de traves - 2 del disparo assert.equal(scoreOf(g, 0), 0);
  act(g, 0, { type: 'pass' });
  const dep: Action = { type: 'deployReserve', slot: 0, reserveIndex: 0, captain: 'lobo_de_mar', cell: freeBaseCells(g, 1)[0], heading: 0 };
  assert.throws(() => act(g, 1, dep), RuleError);               // el capitan se hundio con su barco
  assert.throws(() => act(g, 1, { ...dep, captain: null, slot: 1 }), RuleError); // hueco ocupado
  act(g, 1, { ...dep, captain: null });
  assert.equal(shipsOf(g, 1).length, 3); assert.deepEqual(g.players[1].reserve, []);
});

test('explorar, cargar, descargar en la base y cobrar', () => {
  const g = started(9); const s = g.ships[0]; const isl = g.map.islands[1];
  s.cell = isl.shallows[0];
  act(g, 0, { type: 'activate', ship: 0 });
  assert.throws(() => act(g, 0, { type: 'load', ingots: [50] }), RuleError);
  act(g, 0, { type: 'explore' });
  assert.equal(isl.chest.length, 8);
  assert.throws(() => act(g, 0, { type: 'load', ingots: isl.chest.slice(0, 6) }), RuleError); // bodega 5
  const four = isl.chest.slice(0, 4);
  act(g, 0, { type: 'load', ingots: four });
  assert.equal(isl.chest.length, 4);
  act(g, 0, { type: 'endActivation' });
  // colocar fuera de la base y entrar
  const ring = freeBaseCells(g, 0).find((c) => neighborCells(c).some((n) => g.map.terrain[n] === 'deep'))!; const d = neighborCells(ring).find((n) => g.map.terrain[n] === 'deep')!;
  act(g, 1, { type: 'pass' }); // ahora es turno del rival: pasa y vuelve el Jugador 1
  s.cell = d; s.activatedRound = 0;
  s.heading = [0, 1, 2, 3, 4, 5].find((h) => NEIGHBOR[d * 6 + h] === ring)!;
  act(g, 0, { type: 'activate', ship: 0 });
  act(g, 0, { type: 'move', steps: ['F'] });
  const v = four.reduce((a, b) => a + b, 0);
  assert.equal(scoreOf(g, 0), v); assert.equal(s.hold.length, 0);
  while (g.phase === 'play') act(g, g.current, { type: 'pass' });
  assert.equal(g.round, 15); assert.equal(g.winner, 0);
  assert.equal(settle(g, 0, { ships: ['sloop', 'schooner', 'frigate'], captains: [] }, 10).gold, 10 + v + 600); // ganador
  assert.equal(settle(g, 1, { ships: ['sloop', 'schooner', 'frigate'], captains: [] }, 10).gold, 10);
});

test('canones de base: tambien contra un barco que no se activa', () => {
  const g = started(11); const s = g.ships[2];
  s.cell = freeBaseCells(g, 1)[0];
  act(g, 0, { type: 'pass' });
  assert.equal(s.hp, 50);
  act(g, 1, { type: 'pass' }); act(g, 1, { type: 'pass' }); // la ronda 2 la abre el Jugador 2
  act(g, 0, { type: 'pass' });
  assert.equal(s.sunk, true);
});

test('aniquilacion: el rival tiene 2 rondas de gracia y luego acaba', () => {
  const g = started(13);
  for (const s of shipsOf(g, 1)) { s.cell = freeBaseCells(g, 0)[0]; s.hp = 1; }
  act(g, 0, { type: 'pass' }); act(g, 1, { type: 'pass' });
  assert.equal(shipsOf(g, 1).length, 0); assert.equal(g.round, 2); // hundidos en la ronda 1
  act(g, 0, { type: 'pass' }); assert.equal(g.round, 3);
  act(g, 0, { type: 'pass' }); assert.equal(g.phase, 'over');
});

test('aleatorias: 150 partidas con acciones al azar respetan los invariantes y son reproducibles', () => {
  const play = (seed: number): GameState => {
    const all = ['sloop', 'schooner', 'brigantine', 'frigate', 'galleon'] as const;
    const g = started(seed, setup({ reserve: ['galleon', 'sloop'], captains: ['casco_reforzado'] }), setup({ active: [all[seed % 5], 'brigantine', 'galleon'], reserve: ['sloop'] }));
    const rng = makeRng(seed + 1000);
    for (let n = 0; g.phase === 'play' && n < 5000; n++) {
      const p = g.current as PlayerId; const mine = shipsOf(g, p); const foes = shipsOf(g, p === 0 ? 1 : 0);
      const foe = foes.length ? foes[randInt(rng, foes.length)].id : 0;
      const opts: Action[] = [
        { type: 'move', steps: [(['F', 'F', 'F', 'S', 'P'] as const)[randInt(rng, 5)]] }, { type: 'move', steps: ['F'] }, { type: 'move', steps: ['F'] },
        { type: 'fire', side: 'port', target: foe }, { type: 'fire', side: 'starboard', target: foe }, { type: 'board', target: foe },
        { type: 'explore' }, { type: 'load', ingots: [50] }, { type: 'repair' }, { type: 'endActivation' }, { type: 'pass' },
        { type: 'deployReserve', slot: randInt(rng, 3), reserveIndex: 0, captain: null, cell: freeBaseCells(g, p)[0] ?? 0, heading: 0 },
      ];
      if (!g.activation && mine.length) opts.push(...mine.flatMap((s): Action[] => [{ type: 'activate', ship: s.id }, { type: 'activate', ship: s.id }]));
      const before = JSON.stringify(g);
      try { act(g, p, opts[randInt(rng, opts.length)]); } catch (e) { assert.ok(e instanceof RuleError, String(e)); assert.equal(JSON.stringify(g), before); }
      const alive = g.ships.filter((s) => !s.sunk);
      assert.equal(new Set(alive.map((s) => s.cell)).size, alive.length);
      for (const s of alive) {
        assert.ok(s.hp > 0 && s.hp <= s.stats.maxHp && s.hold.length <= s.stats.hold);
        assert.ok(g.map.terrain[s.cell] === 'deep' || g.map.terrain[s.cell] === 'shallow');
        assert.ok(!(s.hold.length && isOwnBaseShallow(g, s.owner, s.cell) && g.activation?.ship === s.id && g.activation.moved));
      }
      for (const q of [0, 1] as const) assert.ok(shipsOf(g, q).length <= 3);
      for (const b of g.barrels) assert.ok((g.map.terrain[b.cell] === 'deep' || g.map.terrain[b.cell] === 'shallow') && b.ingots.length <= 2); // los de hundimiento pueden caer en someras o cerca de una base
      void distance;
      const total = g.map.islands.reduce((s, i) => s + i.chest.length, 0) + alive.reduce((s, x) => s + x.hold.length, 0) + g.players.reduce((s, x) => s + x.deposited.length, 0) + g.barrels.reduce((s, x) => s + x.ingots.length, 0);
      assert.ok(total <= 60);
    }
    assert.equal(g.phase, 'over');
    return g;
  };
  for (let s = 0; s < 150; s++) play(s);
  assert.equal(JSON.stringify(play(42)), JSON.stringify(play(42)));
});

test('pasar la ronda: las rondas impares las abre el Jugador 1 y las pares el Jugador 2', () => {
  const g = createGame(1, [setup(), setup()]);
  for (const p of [0, 1] as const) deployFleet(g, p, freeBaseCells(g, p).slice(0, 3).map((cell, i) => ({ fleetIndex: i, captain: null, cell, heading: 0 })));
  const order: string[] = [];
  while (g.phase === 'play' && g.round <= 3) { order.push(`${g.round}:${g.current}`); act(g, g.current, { type: 'pass' }); }
  assert.deepEqual(order, ['1:0', '1:1', '2:1', '2:0', '3:0', '3:1']);
});

test('tonel al hundirse: los 2 mejores lingotes quedan en el hexagono; el abordaje que no hunde saquea', () => {
  const sinkWith = (th: number[], how: 'fire' | 'board') => {
    const g = createGame(7, [setup({ active: ['galleon', 'sloop', 'sloop'] }), setup()]);
    for (const p of [0, 1] as const) deployFleet(g, p, freeBaseCells(g, p).slice(0, 3).map((cell, i) => ({ fleetIndex: i, captain: null, cell, heading: 0 })));
    const G = g.ships[0], T = g.ships[3]; const c = openSea(g, 1);
    G.cell = c; G.heading = 0; T.cell = NEIGHBOR[c * 6 + 1]; T.heading = 0; g.wind = 2; T.hold = th as never;
    if (how === 'fire') T.hp = 40; // el disparo de 48 lo hunde
    act(g, 0, { type: 'activate', ship: 0 });
    act(g, 0, how === 'fire' ? { type: 'fire', side: 'starboard', target: T.id } : { type: 'board', target: T.id });
    return { g, G, T };
  };
  const a = sinkWith([50, 150, 100, 100], 'fire');
  assert.deepEqual(a.g.barrels, [{ cell: a.T.cell, ingots: [150, 100] }]);
  const b = sinkWith([50, 150, 100], 'board'); // 25 de abordaje contra 40 PV: sobrevive y saquea
  assert.equal(b.T.sunk, false); assert.deepEqual(b.G.hold, [150, 100]); assert.equal(b.g.barrels.length, 0);
  const c2 = (() => { const r = sinkWith([50, 150, 100], 'fire'); return r; })();
  assert.deepEqual(c2.G.hold, []);
});

test('tonel al hundirse por abordaje: sin saqueo, todo al hexagono del hundido', () => {
  const g = createGame(7, [setup({ active: ['galleon', 'sloop', 'sloop'] }), setup()]);
  for (const p of [0, 1] as const) deployFleet(g, p, freeBaseCells(g, p).slice(0, 3).map((cell, i) => ({ fleetIndex: i, captain: null, cell, heading: 0 })));
  const G = g.ships[0], T = g.ships[3]; const c = openSea(g, 1);
  G.cell = c; T.cell = NEIGHBOR[c * 6 + 1]; T.hp = 10; T.hold = [50, 150, 100] as never; g.wind = 2;
  act(g, 0, { type: 'activate', ship: 0 });
  act(g, 0, { type: 'board', target: T.id });
  assert.equal(T.sunk, true); assert.deepEqual(G.hold, []);
  assert.deepEqual(g.barrels, [{ cell: T.cell, ingots: [150, 100] }]);
});

test('reabastecimiento en la ronda 8: la mitad de las islas, a la misma distancia de las dos bases; las demas conservan su cofre', () => {
  for (let seed = 1; seed <= 15; seed++) {
    const g = createGame(seed, [setup(), setup()]);
    for (const p of [0, 1] as const) deployFleet(g, p, freeBaseCells(g, p).slice(0, 3).map((cell, i) => ({ fleetIndex: i, captain: null, cell, heading: 0 })));
    for (const i of g.map.islands) { i.explored = true; i.chest = [50]; }
    while (g.round < REFILL_ROUND) { assert.deepEqual(g.refilled, []); act(g, g.current, { type: 'pass' }); }
    assert.equal(g.refilled.length, 3);
    assert.deepEqual(g.map.islands.filter((i) => !i.explored).map((i) => i.id), g.refilled);
    for (const i of g.map.islands) assert.deepEqual(i.chest, g.refilled.includes(i.id) ? [] : [50]);
    assert.ok(Math.abs(meanIslandDistance(g, g.refilled, g.map.bases[0]) - meanIslandDistance(g, g.refilled, g.map.bases[1])) <= 0.5 + 1e-9);
  }
});

test('cobro: el premio es para el ganador por puntuacion, aunque el rival haya descargado mas', () => {
  const g = started(9);
  g.players[1].deposited = [150, 150];          // 300 descargados
  g.players[0].deposited = [100];               // 100 descargados...
  g.ships[0].hold = [150, 150, 150, 150, 150];  // ...y 750 en bodega: 100 + 375 = 475 > 300
  while (g.phase === 'play') act(g, g.current, { type: 'pass' });
  assert.equal(g.winner, 0);
  assert.equal(settle(g, 0, { ships: ['sloop', 'schooner', 'frigate'], captains: [] }, 0).gold, 100 + 600);
  assert.equal(settle(g, 1, { ships: ['sloop', 'schooner', 'frigate'], captains: [] }, 0).gold, 300);
});

test('turnos barco a barco: J1 J2 J1 J2 J1 J2 | J2 J1 J2 J1 J2 J1, y con menos barcos el rival sigue seguido', () => {
  const g = started(4);
  const seq: string[] = [];
  const turn = (): void => {
    const p = g.current; const s = shipsOf(g, p).find((x) => x.activatedRound !== g.round)!;
    seq.push(`${g.round}:${p + 1}`);
    act(g, p, { type: 'activate', ship: s.id });
    assert.throws(() => act(g, p, { type: 'activate', ship: shipsOf(g, p).find((x) => x.id !== s.id)!.id }), RuleError); // un barco por turno
    act(g, p, { type: 'endActivation' });
  };
  for (let i = 0; i < 12; i++) turn();
  assert.deepEqual(seq, ['1:1', '1:2', '1:1', '1:2', '1:1', '1:2', '2:2', '2:1', '2:2', '2:1', '2:2', '2:1']);
  // ronda 3: el Jugador 2 pasa tras su primer barco y el Jugador 1 juega seguido el que le queda
  seq.length = 0;
  turn(); turn(); turn(); act(g, 1, { type: 'pass' });
  turn();
  assert.deepEqual(seq, ['3:1', '3:2', '3:1', '3:1']);
  assert.equal(g.round, 4); assert.equal(g.current, 1);
  assert.equal(ACTIVATION_SECONDS, 20);
});

test('turnos barco a barco: si el barco activado se hunde al abordar, el turno pasa al rival', () => {
  const g = started(7, setup({ active: ['sloop', 'sloop', 'sloop'] }), setup({ active: ['galleon', 'galleon', 'galleon'] }));
  const S = g.ships[0], K = g.ships[3]; const c = openSea(g, 1);
  S.cell = c; K.cell = NEIGHBOR[c * 6 + 1]; S.hp = 10; g.wind = 2;
  act(g, 0, { type: 'activate', ship: S.id });
  act(g, 0, { type: 'board', target: K.id });
  assert.equal(S.sunk, true); assert.equal(g.activation, null); assert.equal(g.current, 1);
});

test('despliegue: se eligen 3 de los barcos comprados y el resto queda en la reserva', () => {
  const g = createGame(3, [setup({ active: ['sloop', 'schooner', 'frigate'], reserve: ['galleon', 'brigantine'] }), setup()]);
  assert.deepEqual(g.players[0].fleet, ['sloop', 'schooner', 'frigate', 'galleon', 'brigantine']);
  const cells = freeBaseCells(g, 0);
  deployFleet(g, 0, [3, 4, 0].map((fleetIndex, i) => ({ fleetIndex, captain: null, cell: cells[i], heading: 0 })));
  assert.deepEqual(shipsOf(g, 0).map((s) => s.cls), ['galleon', 'brigantine', 'sloop']);
  assert.deepEqual(g.players[0].reserve, ['schooner', 'frigate']);
});
