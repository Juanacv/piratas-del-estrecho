import test from 'node:test';
import assert from 'node:assert/strict';
import { arcHexes, arcOffsets, cube, enfiladeHexes, hasLineOfSight, inArc, isEnfilade, key } from '../src/index.ts';

const O = cube(0, 0, 0);
const keys = (hs: { x: number; z: number }[]) => hs.map((h) => `${h.x},${h.z}`).sort();

test('arcos con proa al Este: estribor al sur, babor al norte (rango 1)', () => {
  assert.deepEqual(keys(arcOffsets(0, 'starboard', 1)), keys([cube(0, -1, 1), cube(-1, 0, 1)]));
  assert.deepEqual(keys(arcOffsets(0, 'port', 1)), keys([cube(0, 1, -1), cube(1, 0, -1)]));
});

test('un abanico de rango 3 tiene 2 + 3 + 4 = 9 hexagonos', () => {
  for (let bow = 0; bow < 6; bow++) for (const side of ['starboard', 'port'] as const) {
    assert.equal(arcHexes(O, bow, side, 3).length, 9);
    assert.equal(arcHexes(O, bow, side, 1).length, 2);
    assert.equal(arcHexes(O, bow, side, 2).length, 5);
  }
});

test('estribor y babor nunca se solapan ni incluyen proa/popa', () => {
  for (let bow = 0; bow < 6; bow++) {
    const s = new Set(keys(arcHexes(O, bow, 'starboard', 3)));
    const p = keys(arcHexes(O, bow, 'port', 3));
    assert.ok(p.every((k) => !s.has(k)));
    assert.equal(inArc(O, bow, 'starboard', 3, enfiladeHexes(O, bow, 3)[0]), false);
  }
});

test('enfilada: 3 hexagonos por proa y 3 por popa (6 como maximo)', () => {
  const t = cube(0, 0, 0);
  assert.equal(enfiladeHexes(t, 0, 3).length, 6);
  assert.equal(enfiladeHexes(t, 0, 1).length, 2);
  assert.equal(isEnfilade(cube(2, -2, 0), t, 0, 3), true);
  assert.equal(isEnfilade(cube(-3, 3, 0), t, 0, 3), true);
  assert.equal(isEnfilade(cube(0, -1, 1), t, 0, 3), false);
  assert.equal(isEnfilade(cube(4, -4, 0), t, 0, 3), false);
});

test('linea de vision: la tierra bloquea, los empates en arista usan el hexagono libre', () => {
  const a = cube(0, 0, 0), b = cube(4, -4, 0);
  assert.equal(hasLineOfSight(a, b, () => false), true);
  assert.equal(hasLineOfSight(a, b, (c) => key(c) === key(cube(2, -2, 0))), false);
  // objetivo a 2 con la linea exactamente sobre una arista: (1,0,-1) y (1,-1,0)
  const t = cube(2, -1, -1);
  assert.equal(hasLineOfSight(a, t, (c) => key(c) === key(cube(1, 0, -1))), true);
  assert.equal(hasLineOfSight(a, t, (c) => key(c) === key(cube(1, -1, 0))), true);
  assert.equal(hasLineOfSight(a, t, (c) => key(c) === key(cube(1, 0, -1)) || key(c) === key(cube(1, -1, 0))), false);
});
