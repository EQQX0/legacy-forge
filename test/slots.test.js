// Moving items between slots, inside one grid or from one to another, and filling the free slots with one item.
const { test } = require('node:test'), assert = require('node:assert');
const h = require('./helpers.js');
const at = list => Object.fromEntries(list.map(i => [i.slot, i.id]));
const T = () => { require('../src/slots.js'); return PSE.slots; };
const bag = () => [{ slot: 0, id: 'sword', count: 1 }, { slot: 5, id: 'bread', count: 64 }];

test('an item moves to a free slot of the same grid, or swaps with what is there', () => {
  const list = bag();
  assert.deepEqual(at(T().move(list, 0, list, 9).to), { 9: 'sword', 5: 'bread' });
  assert.deepEqual(at(T().move(list, 0, list, 5).to), { 5: 'sword', 0: 'bread' });
  assert.deepEqual(list, bag(), 'the lists given stay as they were');
});
test('an item moves from one grid to another and leaves the first', () => {
  const r = T().move(bag(), 5, [{ slot: 1, id: 'pearl', count: 16 }], 5);
  assert.deepEqual(at(r.from), { 0: 'sword' });
  assert.deepEqual(at(r.to), { 1: 'pearl', 5: 'bread' });
  assert.equal(r.to.find(i => i.id === 'bread').count, 64);
});
test('between two grids a full slot swaps: nothing is lost', () => {
  const r = T().move(bag(), 5, [{ slot: 1, id: 'pearl', count: 16 }], 1);
  assert.deepEqual(at(r.from), { 0: 'sword', 5: 'pearl' });
  assert.deepEqual(at(r.to), { 1: 'bread' });
});
test('filling puts a copy in every free place, and leaves full slots and the item itself alone', () => {
  const list = bag(), r = T().fill(list[1], list, [0, 1, 2, 5]);
  assert.equal(r.count, 2);
  assert.deepEqual(at(r.to), { 0: 'sword', 5: 'bread', 1: 'bread', 2: 'bread' });
  assert.ok(r.to.filter(i => i.id === 'bread').every(i => i.count === 64));
  assert.deepEqual(list, bag());
});
test('the copies do not share what is in them', () => {
  const box = { slot: 0, id: 'box', count: 1, inside: [{ slot: 0, id: 'dirt', count: 1 }] }, r = T().fill(box, [], [0, 1]);
  r.to[0].inside[0].count = 9;
  assert.equal(r.to[1].inside[0].count, 1); assert.equal(box.inside[0].count, 1);
});
test('with no free place nothing is filled', () => assert.equal(T().fill(bag()[0], bag(), [0, 5]).count, 0));
test('a real item keeps all its data when it goes from the inventory to the ender chest', async () => {
  const P = PSE.players, raw = P.setItems((await h.open()).get('P_f46412fa5639_398135474_EQQX2.dat'), 'Inventory', [{ slot: 3, id: 'minecraft:diamond_sword', count: 1, name: 'Mine', ench: [{ id: 16, lvl: 255 }] }]);
  const p = P.read(raw), r = T().move(p.items, 3, [], 20);
  const q = P.read(P.setItems(P.setItems(raw, 'Inventory', r.from), 'EnderItems', r.to)), sword = q.ender.find(i => i.slot === 20);
  assert.equal(q.items.length, 0); assert.equal(sword.name, 'Mine'); assert.deepEqual(sword.ench.map(e => [e.id, e.lvl]), [[16, 255]]);
});
