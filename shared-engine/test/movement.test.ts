import test from 'node:test';
import assert from 'node:assert/strict';
import { type Cube, cube, distance, pathTo, search, successors, bestReachableToward, reachableHexes, key, type StepCost } from '../src/index.ts';

const open: StepCost = (c) => (Math.abs(c.x) <= 12 && Math.abs(c.y) <= 12 && Math.abs(c.z) <= 12 ? 1 : null);
const O = cube(0, 0, 0);

test('2 hexagonos rectos cuestan 2 PA; avanzar y virar con giro libre: 3 PA', () => {
  const r = search({ hex: O, heading: 0 }, 8, open);
  assert.equal(pathTo(r, cube(2, -2, 0))!.cost, 2);
  const p = pathTo(r, cube(2, -3, 1))!; // E, E, giro libre a SE, avanzar
  assert.equal(p.cost, 3);
  assert.equal(p.steps.filter((s) => s.type === 'freeTurn').length, 1);
});

test('ejemplo: 4 hexagonos con giros tras el 2 y el 4 cuestan 4 PA y cambian el rumbo 120 grados', () => {
  const r = search({ hex: O, heading: 0 }, 8, open);
  const p = pathTo(r, cube(2, -4, 2), 2)!;
  assert.equal(p.cost, 4);
  assert.equal(p.heading, 2);
  assert.equal(p.steps.filter((s) => s.type === 'freeTurn').length, 2);
});

test('girar en seco cuesta 1 PA por 60 grados; dar la vuelta a 180 grados = 3 PA', () => {
  const r = search({ hex: O, heading: 0 }, 8, open);
  assert.equal(pathTo(r, O, 3)!.cost, 3);
  assert.equal(pathTo(r, cube(-1, 1, 0))!.cost, 4);
});

test('giro libre solo con rectoAcum >= 2 y un solo giro libre cada vez', () => {
  const recto = { hex: O, heading: 0, straight: 2 };
  const libres = successors(recto, open).filter((s) => s.type === 'freeTurn');
  assert.equal(libres.length, 2);
  assert.ok(libres.every((s) => s.cost === 0 && s.state.straight === 0));
  assert.equal(successors(libres[0].state, open).filter((s) => s.type === 'freeTurn').length, 0);
  // con rectoAcum < 2 el giro cuesta 1 PA
  const corto = successors({ hex: O, heading: 0, straight: 1 }, open).filter((s) => s.type === 'pivot');
  assert.ok(corto.length === 2 && corto.every((s) => s.cost === 1));
});

test('un giro de pago reinicia rectoAcum = 0 (manifiesto 1.0.13)', () => {
  const pivots = successors({ hex: O, heading: 0, straight: 1 }, open).filter((s) => s.type === 'pivot');
  assert.ok(pivots.every((s) => s.state.straight === 0));
});

test('aguas someras cuestan 2 PA por hexagono y tierra/barcos/bases son infranqueables', () => {
  const somera: StepCost = (c) => (c.x === 1 && c.z === 0 ? 2 : open(c));
  const r = search({ hex: O, heading: 0 }, 8, somera);
  assert.equal(pathTo(r, cube(1, -1, 0))!.cost, 2);
  assert.equal(pathTo(r, cube(2, -2, 0))!.cost, 3);
  const bloqueado: StepCost = (c) => (c.x === 1 && c.z === 0 ? null : open(c));
  const r2 = search({ hex: O, heading: 0 }, 6, bloqueado);
  assert.equal(pathTo(r2, cube(1, -1, 0)), null);
  assert.ok(pathTo(r2, cube(2, -2, 0))!.cost > 2);
});

test('la busqueda nunca supera los PA disponibles y el clamp elige el ultimo hexagono alcanzable', () => {
  const r = search({ hex: O, heading: 0 }, 3, open);
  for (const h of reachableHexes(r).values()) assert.ok(h.cost <= 3);
  const best = bestReachableToward(r, cube(9, -9, 0), distance);
  assert.equal(key(best.hex), key(cube(3, -3, 0)));
  assert.equal(best.cost, 3);
});
