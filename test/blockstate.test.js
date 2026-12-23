const test = require('node:test'), assert = require('node:assert');
globalThis.window = globalThis;
globalThis.PSE = {};
require('../ui/blocks.js');
require('../src/blockstate.js');
const S = PSE.blockState;

test('a stair says which way it rises and whether it is upside down', () => {
  assert.equal(S.describe(53, 0), 'rising to the east');
  assert.equal(S.describe(53, 7), 'rising to the north, upside down');
});
test('a slab says which half, a log which way it lies', () => {
  assert.equal(S.describe(44, 0), 'bottom half');
  assert.equal(S.describe(44, 8), 'top half');
  assert.equal(S.describe(17, 0), 'upright');
  assert.equal(S.describe(17, 4), 'east to west');
  assert.equal(S.describe(17, 8), 'north to south');
});
test('water tells source from flowing, crops tell their growth, and plain blocks say nothing', () => {
  assert.equal(S.describe(9, 0), 'source');
  assert.equal(S.describe(8, 3), 'flowing, level 3');
  assert.equal(S.describe(59, 5), 'growth 5 of 7');
  assert.equal(S.describe(1, 0), '');
});
test('variants of one block keep their own names', () => {
  assert.equal(S.variant(5, 1), 'Spruce planks');
  assert.equal(S.variant(35, 14), 'Red wool');
  assert.equal(S.variant(2, 0), 'Grass');
});
