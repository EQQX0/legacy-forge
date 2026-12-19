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
test('every block is offered once, with its variants together', () => {
  const B = PSE.blockInfo, listed = new Set(B.list.map(x => x.id));
  const skipped = [34, 36, 260, 314, 315, 316, 317, 318];
  const all = [];
  for (let id = 1; id <= 364; id++) if (!/^Block \d/.test(B.name(id)) && !skipped.includes(id)) all.push(id);
  assert.deepEqual(all.filter(id => !listed.has(id)), []);
  assert.equal(new Set(B.list.map(x => x.name)).size, B.list.length);
  assert.equal(new Set(B.list.map(x => x.id + ':' + x.data)).size, B.list.length);
  assert.equal(new Set(B.families.map(f => f.name)).size, B.families.length);
  const names = f => B.families.find(x => x.name === f).variants.map(v => v.name);
  assert.deepEqual(names('Stone').slice(0, 3), ['Stone', 'Granite', 'Polished granite']);
  assert.equal(names('Wool').length, 16);
  assert.ok(names('Log').includes('Dark oak log') && names('Slab').includes('Prismarine slab'));
});
test('a variant is known by its data, whichever way the block is turned', () => {
  const B = PSE.blockInfo;
  assert.equal(B.kind(17, 9), 1);   // spruce log lying down
  assert.equal(B.kind(44, 11), 3);  // upper cobblestone slab
  assert.equal(B.kind(1, 2), 2);
  assert.equal(B.kind(53, 3), null); // stairs have no variants in their data
});
