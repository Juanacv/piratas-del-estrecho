import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SHIPS, STARTING_GOLD, CAPTAIN_COST, MAX_ACTIVE_SHIPS, MAX_SHIPS_PER_MATCH, fleetCost, canAfford, validateLoadout, canDeployReserve, removeSunkShips, canPlay, isBankrupt, goldAfterReset,
  modelReach, modelVariant, TEAM_COLORS, effectiveStats, activationPa, windChangesAtRound, windDelta,
  cannonDamage, nextShot, boardingExchange, canBoard, baseCannonStrike, inBaseCannonZone, isDamaged,
  canRepair, repairHp, resolveBoarding, barrelCandidates, pickBarrelHex, pickupBarrel, canPickupBarrel,
  canExplore, rollChest, rollIngot, finalScore, compareScores, cube, offsetToCube, arcHexes, key, type Ingot, type Terrain,
} from '../src/index.ts';

test('catalogo oficial: precios, PA, bodegas y doble andanada', () => {
  assert.deepEqual(Object.values(SHIPS).map((s) => s.cost), [250, 350, 500, 800, 1100]);
  assert.deepEqual(Object.values(SHIPS).map((s) => s.basePa), [8, 7, 6, 5, 5]); // manifiesto 1.0.18
  assert.deepEqual(Object.values(SHIPS).map((s) => s.maxHp), [50, 60, 80, 100, 120]);
  assert.deepEqual(Object.values(SHIPS).map((s) => s.hold), [5, 5, 6, 8, 10]); // manifiesto 1.0.20
  assert.deepEqual(Object.values(SHIPS).map((s) => s.boardingDmg), [8, 11, 15, 20, 25]);
  assert.deepEqual(Object.values(SHIPS).map((s) => s.doubleBroadside), [false, false, false, true, true]);
  for (const s of Object.values(SHIPS)) assert.equal(s.boardingDmg, Math.floor((s.fireDmg + 1) / 2)); // round(0.5 x ataque)
});

test('viento: vectores del manifiesto 1.0.18 (Galeon 5 PA, Fragata 5 PA, suelo 3)', () => {
  assert.equal(activationPa(SHIPS.galleon.basePa, 0, 0), 6);
  assert.equal(activationPa(SHIPS.galleon.basePa, 1, 0), 6);
  assert.equal(activationPa(SHIPS.galleon.basePa, 2, 0), 5);
  assert.equal(activationPa(SHIPS.galleon.basePa, 3, 0), 4);
  assert.equal(activationPa(SHIPS.frigate.basePa, 0, 0), 6);
  assert.equal(activationPa(SHIPS.sloop.basePa, 3, 0), 7);
  assert.equal(activationPa(3, 3, 0), 3); // suelo minimo
  assert.equal(windDelta(5, 0), 1);
  assert.deepEqual(Array.from({ length: 15 }, (_, i) => i + 1).filter(windChangesAtRound), [1, 5, 9, 13]);
});

test('dano de canones: vectores del manifiesto', () => {
  assert.equal(cannonDamage(50, 2, false, 15), 28);
  assert.equal(cannonDamage(50, 1, true, 15), 64);
  assert.equal(cannonDamage(50, 3, false, 0), 17);
  assert.equal(cannonDamage(15, 1, false, 5), 14);
  assert.equal(cannonDamage(50, 4, false, 0), 0);
  // Maestro Artillero: +15 % redondeado, Blindaje de Roble: +5 % de defensa
  assert.equal(effectiveStats('galleon', 'maestro_artillero').fireDmg, 58);
  assert.equal(effectiveStats('galleon', 'blindaje_roble').defensePct, 30);
});

test('doble andanada: 2 PA + 1 PA solo en Fragata y Galeon; el resto, un unico disparo', () => {
  const g = SHIPS.galleon.doubleBroadside;
  assert.deepEqual(nextShot(4, g, [], 'port'), { allowed: true, cost: 2 });
  assert.deepEqual(nextShot(2, g, ['port'], 'starboard'), { allowed: true, cost: 1 });
  assert.equal(nextShot(2, g, ['port'], 'port').allowed, false);
  assert.equal(nextShot(1, g, [], 'port').allowed, false);
  assert.equal(nextShot(3, SHIPS.brigantine.doubleBroadside, ['port'], 'starboard').allowed, false);
});

test('arcos y punto ciego: vector 11 del manifiesto (Galeon mirando al Este)', () => {
  const O = cube(0, 0, 0);
  const k = (hs: Parameters<typeof key>[0][]) => hs.map(key).sort();
  assert.deepEqual(k(arcHexes(O, 0, 'port', 1)), k([cube(0, 1, -1), cube(1, 0, -1)]));
  assert.deepEqual(k(arcHexes(O, 0, 'starboard', 1)), k([cube(0, -1, 1), cube(-1, 0, 1)]));
  for (const s of ['port', 'starboard'] as const) {
    const todos = k(arcHexes(O, 0, s, 3));
    assert.ok(!todos.includes(key(cube(1, -1, 0))) && !todos.includes(key(cube(-1, 1, 0))));
  }
});

test('abordaje: dano mutuo, minimo 2 PA, adyacente y 1 por activacion', () => {
  // Galeon (ataque 25) contra Bergantin (15): el Galeon sufre 15 y el Bergantin 25
  const r = boardingExchange(120, SHIPS.galleon.boardingDmg, 80, SHIPS.brigantine.boardingDmg);
  assert.equal(r.attackerNewHp, 105);
  assert.equal(r.defenderNewHp, 55);
  assert.equal(boardingExchange(10, 25, 20, 25).defenderSunk, true);
  assert.equal(canBoard(2, 1, false), true);
  assert.equal(canBoard(1, 1, false), false);
  assert.equal(canBoard(3, 2, false), false);
  assert.equal(canBoard(3, 1, true), false);
});

test('saqueo: casos A, B y C del manifiesto', () => {
  const full = (n: number, v: Ingot): Ingot[] => Array<Ingot>(n).fill(v);
  const A = resolveBoarding(full(8, 100), 10, [150, 100]);
  assert.equal(A.attackerHold.length, 10);
  assert.deepEqual(A.barrel, []);
  const B = resolveBoarding(full(9, 100), 10, [150, 100]);
  assert.equal(B.attackerHold.length, 10);
  assert.deepEqual(B.barrel, [100]);
  const C1 = resolveBoarding([50, 50, ...full(8, 150)], 10, [100, 50]);
  assert.deepEqual(C1.barrel, [50, 50]);
  assert.equal(C1.attackerHold.length, 10);
  const C2 = resolveBoarding(full(10, 150), 10, [50, 50]);
  assert.deepEqual(C2.attackerHold, full(10, 150));
  assert.deepEqual(C2.barrel, [50, 50]);
  assert.deepEqual(resolveBoarding([], 4, [150, 100, 50]).defenderHold, [50]);
});

test('barril: mar profundo libre, a mas de 2 de las bases, recogida a distancia <= 1', () => {
  const hexes = [cube(0, 0, 0), cube(1, -1, 0), cube(5, -5, 0), cube(6, -6, 0), cube(7, -7, 0)];
  const terr = (c: { x: number }): Terrain => (c.x === 6 ? 'shallow' : 'deep');
  const out = barrelCandidates(hexes, terr, [cube(0, 0, 0)], (c) => c.x === 5, () => false);
  assert.deepEqual(out.map((h) => h.x), [7]);
  assert.deepEqual(barrelCandidates(hexes, terr, [cube(0, 0, 0)], () => false, (c) => c.x === 7).map((h) => h.x), [5]);
  assert.equal(pickBarrelHex([], () => 0.5), null);
  assert.equal(pickBarrelHex(out, () => 0.999)!.x, 7);
  assert.equal(canPickupBarrel(cube(0, 0, 0), cube(1, -1, 0)), true);
  assert.equal(canPickupBarrel(cube(0, 0, 0), cube(2, -2, 0)), false);
  assert.deepEqual(pickupBarrel([100, 100, 100], 4, [50, 150]), { hold: [150, 100, 100, 100], barrel: [50] });
});

test('canones de base: radio 2, -50 % de los PV maximos', () => {
  assert.deepEqual(baseCannonStrike(120, 120), { damage: 60, newHp: 60, sunk: false });
  assert.deepEqual(baseCannonStrike(60, 120), { damage: 60, newHp: 0, sunk: true });
  assert.deepEqual(baseCannonStrike(45, 120), { damage: 60, newHp: 0, sunk: true });
  assert.deepEqual(baseCannonStrike(95, 120), { damage: 60, newHp: 35, sunk: false });
  const base = offsetToCube({ col: 1, row: 1 });
  assert.equal(inBaseCannonZone(base, cube(base.x + 2, base.y - 2, base.z)), true);
  assert.equal(inBaseCannonZone(base, cube(base.x + 3, base.y - 3, base.z)), false);
});

test('reparacion: solo en aguas someras, +15 isla / +30 base, activacion completa', () => {
  assert.equal(canRepair('deep', false, 60, 100), false);
  assert.equal(canRepair('shallow', false, 60, 100), true);
  assert.equal(canRepair('shallow', true, 60, 100), false);
  assert.equal(canRepair('shallow', false, 100, 100), false);
  assert.equal(repairHp(60, 100, 'island'), 75);
  assert.equal(repairHp(60, 100, 'ownBase'), 90);
  assert.equal(repairHp(90, 100, 'ownBase'), 100);
});

test('modelo 3D: variante por PV (>50 % intacto, <=50 % danado), escala y color de equipo', () => {
  assert.equal(modelVariant(61, 120), 'intact');
  assert.equal(modelVariant(60, 120), 'damaged');
  assert.equal(modelVariant(61, 120) === 'intact' && isDamaged(61, 120) === false, true);
  assert.equal(modelVariant(30, 100) === 'damaged' && modelVariant(repairHp(30, 100, 'ownBase') + 1, 100) === 'intact', true);
  assert.equal(modelReach('galleon').toFixed(2), '0.90');
  assert.equal(modelReach('sloop').toFixed(2), '0.54');
  assert.deepEqual(TEAM_COLORS, { 1: '#2f7bd9', 2: '#d93a30' });
});

test('flota: presupuesto ilimitado, 3 activos exactos, hasta 3 reservas (6 barcos) y sustitucion solo por hundimiento', () => {
  assert.equal(STARTING_GOLD, 1600);
  assert.equal(canAfford(1600, ['frigate', 'schooner', 'schooner'], 1), true);                 // 1.600 exactas (vector 1)
  assert.equal(fleetCost(['frigate', 'schooner', 'schooner']) + CAPTAIN_COST, 1600);
  assert.equal(canAfford(1600, ['galleon', 'galleon'], 0), false);
  assert.equal(MAX_ACTIVE_SHIPS, 3);
  assert.equal(validateLoadout({ active: ['galleon', 'galleon', 'galleon'], reserve: ['galleon', 'galleon', 'galleon'] }).ok, true); // 6 barcos
  assert.equal(validateLoadout({ active: ['sloop', 'sloop', 'sloop'], reserve: ['sloop', 'sloop', 'sloop', 'sloop'] }).ok, false); // 7 barcos
  assert.equal(MAX_SHIPS_PER_MATCH, 6);
  assert.equal(validateLoadout({ active: ['galleon', 'galleon'], reserve: ['sloop'] }).ok, false);
  assert.equal(canDeployReserve(2, 1, true), true);
  assert.equal(canDeployReserve(3, 1, false), false);
  assert.equal(canDeployReserve(2, 0, true), false);
});

test('capitanes: Lobo de Mar, Casco Reforzado y Contrabandista', () => {
  assert.equal(effectiveStats('brigantine', 'lobo_de_mar').basePa, 7);
  assert.equal(effectiveStats('galleon', 'casco_reforzado').maxHp, 144);
  assert.equal(effectiveStats('sloop', 'contrabandista').hold, 6);
  assert.equal(effectiveStats('sloop', null).basePa, 8);
});

test('exploracion: 2 PA desde aguas someras, 8 lingotes (12 en la isla central)', () => {
  assert.equal(canExplore('shallow', true, 2), true);
  assert.equal(canExplore('deep', true, 4), false);
  assert.equal(canExplore('shallow', false, 4), false);
  assert.equal(canExplore('shallow', true, 1), false);
  let n = 0; const rng = () => ((n = (n * 7 + 13) % 100) / 100);
  assert.equal(rollChest(false, rng).length, 8);
  assert.equal(rollChest(true, rng).length, 12);
  assert.equal(rollIngot(() => 0), 50);
  assert.equal(rollIngot(() => 0.6), 100);
  assert.equal(rollIngot(() => 0.99), 150);
});

test('puntuacion: 100 % base + 50 % bodegas; hundir barcos no puntua; desempates', () => {
  const a = { depositedInBase: [150, 100], onSurvivingShips: [100, 50] };
  assert.equal(finalScore(a), 250 + 75);
  const c = { depositedInBase: [150, 150], onSurvivingShips: [] };
  const d = { depositedInBase: [100, 100], onSurvivingShips: [100, 100] };
  assert.equal(finalScore(c), finalScore(d));
  assert.ok(compareScores(c, d) > 0);
  const e = { depositedInBase: [100], onSurvivingShips: [], fleetValueAfloat: 800 };
  const f = { depositedInBase: [100], onSurvivingShips: [], fleetValueAfloat: 800 };
  assert.equal(compareScores(e, f), 0);
});

test('perdida permanente: los barcos hundidos desaparecen del inventario, los capitanes no', () => {
  const inv = { ships: ['galleon', 'galleon', 'schooner', 'sloop'] as const, captains: ['contrabandista'] as const };
  const out = removeSunkShips(inv, ['galleon']);
  assert.deepEqual(out.ships, ['galleon', 'schooner', 'sloop']); // solo se retira UN galeon
  assert.deepEqual(out.captains, ['contrabandista']);            // el capitan vuelve al mazo
  assert.deepEqual(inv.ships, ['galleon', 'galleon', 'schooner', 'sloop']); // no muta el original
  assert.throws(() => removeSunkShips(inv, ['frigate']));         // no se puede hundir lo que no se tiene
});

test('canPlay: minimo 3 barcos en el inventario', () => {
  assert.equal(canPlay({ ships: ['sloop', 'sloop'], captains: [] }), false);
  assert.equal(canPlay({ ships: ['sloop', 'sloop', 'sloop'], captains: [] }), true);
});

test('quiebra: sin barcos suficientes ni oro para comprarlos, vuelve a 1600', () => {
  const dos = { ships: ['sloop', 'sloop'] as const, captains: [] };
  assert.equal(isBankrupt(dos, 200), true);                            // el mas barato cuesta 250 (1.0.20)
  assert.equal(goldAfterReset(dos, 200), 1600);
  assert.equal(isBankrupt(dos, 250), false);
  assert.equal(goldAfterReset(dos, 250), 250);
  assert.equal(isBankrupt({ ships: [], captains: [] }, 700), true);   // faltan 3 (750)
  assert.equal(isBankrupt({ ships: [], captains: [] }, 750), false);
  assert.equal(isBankrupt({ ships: ['sloop', 'sloop', 'sloop'], captains: [] }, 0), false);
});
