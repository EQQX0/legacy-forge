const { test } = require('node:test');
const assert = require('node:assert');
globalThis.window = globalThis;
require('../data/catalog.js');
for (const m of ['nbt', 'schematic']) require('../src/' + m + '.js');
const F = PSE.schematic;
// A 7 wide, 9 long box with doors at the given x, z spots.
const house = (...doors) => {
  const w = 7, h = 3, l = 9, blocks = new Uint16Array(w * h * l), data = new Uint8Array(w * h * l);
  for (const [x, z, id = 64] of doors) { blocks[z * w + x] = id; blocks[(l + z) * w + x] = id; data[(l + z) * w + x] = 8; }
  return { w, h, l, blocks, data, tiles: [] };
};
test('a building faces the side its door is closest to', () => {
  assert.deepEqual(F.front(house([3, 8])), { side: 'south', door: true });
  assert.deepEqual(F.front(house([3, 0])), { side: 'north', door: true });
  assert.deepEqual(F.front(house([0, 4])), { side: 'west', door: true });
  assert.deepEqual(F.front(house([6, 4, 197])), { side: 'east', door: true });
});
test('the outside door counts for more than rooms inside', () => {
  assert.equal(F.front(house([3, 0], [2, 4], [4, 4])).side, 'north');
});
test('turning the building turns the front with it', () => {
  assert.equal(F.front(F.rotate(house([3, 8]))).side, 'west');
});
test('without a door the arrow still turns with the building', () => {
  const sides = [house()];
  for (let i = 0; i < 4; i++) sides.push(F.rotate(sides[i]));
  assert.deepEqual(sides.map(s => F.front(s).side), ['south', 'west', 'north', 'east', 'south']);
});
test('without a door it says so', () => {
  assert.deepEqual(F.front(house()), { side: 'south', door: false });
});
