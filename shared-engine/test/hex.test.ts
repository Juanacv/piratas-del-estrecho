import test from 'node:test';
import assert from 'node:assert/strict';
import { cube, cubeToOffset, distance, neighbors, offsetToCube, DIRS, key } from '../src/index.ts';

test('vectores de distancia del manifiesto', () => {
  assert.equal(distance(offsetToCube({ col: 0, row: 0 }), offsetToCube({ col: 15, row: 15 })), 23);
  assert.equal(distance(offsetToCube({ col: 15, row: 0 }), offsetToCube({ col: 0, row: 15 })), 22);
  assert.equal(distance(offsetToCube({ col: 1, row: 1 }), offsetToCube({ col: 14, row: 14 })), 19);
});

test('conversion odd-r -> cubica', () => {
  assert.deepEqual(offsetToCube({ col: 1, row: 1 }), cube(1, -2, 1));
  assert.deepEqual(offsetToCube({ col: 14, row: 14 }), cube(7, -21, 14));
});

test('ida y vuelta offset <-> cubica en las 256 celdas', () => {
  for (let row = 0; row < 16; row++) for (let col = 0; col < 16; col++) {
    const c = offsetToCube({ col, row });
    assert.equal(c.x + c.y + c.z, 0);
    assert.deepEqual(cubeToOffset(c), { col, row });
  }
});

test('los 6 vecinos cubicos coinciden con la tabla odd-r', () => {
  for (let row = 1; row < 15; row++) for (let col = 1; col < 15; col++) {
    const expected = (row & 1)
      ? [[col + 1, row], [col - 1, row], [col, row - 1], [col + 1, row - 1], [col, row + 1], [col + 1, row + 1]]
      : [[col + 1, row], [col - 1, row], [col - 1, row - 1], [col, row - 1], [col - 1, row + 1], [col, row + 1]];
    const got = neighbors(offsetToCube({ col, row })).map((n) => cubeToOffset(n)).map((o) => `${o.col},${o.row}`).sort();
    assert.deepEqual(got, expected.map((e) => e.join(',')).sort());
  }
});

test('direcciones D0..D5 en sentido horario', () => {
  assert.equal(DIRS.length, 6);
  assert.equal(key(cube(3, -3, 0)), '3,0');
});
