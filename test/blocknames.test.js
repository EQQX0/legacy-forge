const test = require('node:test'), assert = require('node:assert');
globalThis.window = globalThis;
globalThis.PSE = {};
require('../ui/blocks.js');
const name = id => PSE.blockInfo.name(id);
test('the newer blocks have names instead of numbers', () => {
  const ids = [];
  for (const [a, b] of [[255, 260], [263, 279], [291, 293], [295, 321], [323, 346], [348, 352], [354, 355], [357, 364]]) for (let i = a; i <= b; i++) ids.push(i);
  assert.deepEqual(ids.filter(i => /^Block \d/.test(name(i))), []);
  assert.deepEqual([312, 338, 343, 349, 299].map(name), ['Prismarine slab', 'Birch sign', 'Birch wall sign', 'Lantern', 'Stripped dark oak log']);
});
test('typed text finds its block', () => {
  const list = [{ id: 'all', name: 'All' }, { id: '1:0', name: 'Stone' }, { id: '98:0', name: 'Stone bricks' }, { id: '349', name: 'Lantern' }, { id: '169:0', name: 'Sea lantern' }];
  const find = t => PSE.blockInfo.find(list, t)?.id ?? null;
  assert.equal(find('stone'), '1:0');
  assert.equal(find('  LANTERN '), '349');
  assert.equal(find('sea'), '169:0');
  assert.equal(find('brick'), '98:0');
  assert.equal(find('ston'), null);
  assert.equal(find(''), null);
});
