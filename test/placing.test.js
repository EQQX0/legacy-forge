const { test } = require('node:test');
const assert = require('node:assert');
require('../src/placing.js');
require('../src/javablocks.js');
const put = globalThis.PSE.placing.data;
const N = [0, 0, -1], S = [0, 0, 1], E = [1, 0, 0], W = [-1, 0, 0], UP = [0, 1, 0], DOWN = [0, -1, 0], ways = [N, S, W, E];
// Looking that way and a little down, as when building on the ground.
const look = v => [v[0] + .05, -.4, v[2] + .05], all = (id, d, face, high) => ways.map(w => put(id, d, face, look(w), high));

test('stairs rise away from you, and hang upside down from above or the upper half of a side', () => {
  assert.deepEqual(all(53, 0, UP), [3, 2, 1, 0]);
  assert.deepEqual(all(53, 0, DOWN), [7, 6, 5, 4]);
  assert.equal(put(53, 0, S, look(N), .2), 3);
  assert.equal(put(53, 0, S, look(N), .8), 7);
});
test('logs lie along the side that was clicked and keep their wood', () => {
  assert.deepEqual([UP, DOWN, E, W, N, S].map(f => put(17, 2, f, look(N))), [2, 2, 6, 6, 10, 10]);
  assert.deepEqual([UP, E, N].map(f => put(299, 0, f, look(N))), [0, 4, 8]);
  assert.deepEqual([UP, E, N].map(f => put(155, 2, f, look(N))), [2, 3, 4]);
  assert.equal(put(155, 1, E, look(N)), 1);
});
test('fronts face you, and what points goes the way you look', () => {
  assert.deepEqual(all(54, 0, UP), [3, 2, 5, 4]);
  assert.deepEqual(all(61, 0, UP), [3, 2, 5, 4]);
  assert.deepEqual(all(86, 0, UP), [0, 2, 3, 1]);
  assert.deepEqual(all(107, 0, UP), [2, 0, 1, 3]);
  assert.equal(put(33, 0, UP, [0, -1, .1]), 1);
  assert.equal(put(33, 0, UP, [0, 1, .1]), 0);
  assert.equal(put(218, 0, UP, [0, -1, .1]), 0);
  assert.deepEqual(all(63, 0, UP), [0, 8, 12, 4]);
});
test('what hangs on a wall hangs on the one that was clicked', () => {
  const walls = (id, d = 0) => ways.map(f => put(id, d, f, look(f.map(n => -n)), .2));
  assert.deepEqual(walls(50), [4, 3, 2, 1]);
  assert.equal(put(50, 0, UP, look(N)), 5);
  assert.deepEqual(walls(65), [2, 3, 4, 5]);
  assert.deepEqual(walls(77), [4, 3, 2, 1]);
  assert.deepEqual(walls(96), [0, 1, 2, 3]);
  assert.deepEqual(walls(154), [3, 2, 5, 4]);
  assert.deepEqual(walls(106), [1, 4, 8, 2]);
});
test('slabs go to the half that was clicked, and plain blocks keep their number', () => {
  assert.deepEqual([put(44, 3, UP, look(N)), put(44, 3, DOWN, look(N)), put(44, 3, S, look(N), .9), put(44, 3, S, look(N), .1)], [3, 11, 11, 3]);
  assert.deepEqual(all(35, 14, UP), [14, 14, 14, 14]);
  assert.equal(put(1, 0, [0, 0, 0], look(N)), 0);
});
