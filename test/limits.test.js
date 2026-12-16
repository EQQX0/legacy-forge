const { test } = require('node:test');
const assert = require('node:assert');
globalThis.window = globalThis;
require('../data/catalog.js');
for (const m of ['nbt', 'players', 'variants', 'entities']) require('../src/' + m + '.js');
const N = PSE.nbt, P = PSE.players, E = PSE.entities;
const item = o => P.itemFromTag(P.itemToTag({ id: 'minecraft:stick', ...o }));
const player = () => N.write('', N.C({ Health: N.F(20), Pos: N.List(6, [1, 70, 1].map(N.D)) }));
const attr = (a, amount, op = 0) => item({ attrs: [{ attr: 'generic.' + a, amount, op, slot: '' }] }).attrs[0].amount;
test('amount stays between 1 and 127', () => {
  assert.equal(item({ count: 9999 }).count, 127);
  assert.equal(item({ count: -5 }).count, 1);
});
test('enchantment levels stop at 1000', () => {
  assert.equal(item({ ench: [{ id: 16, lvl: 30000 }] }).ench[0].lvl, 1000);
});
test('frost walker stops at 16, because it freezes a circle that grows with the level', () => {
  assert.equal(item({ ench: [{ id: 9, lvl: 1000 }] }).ench[0].lvl, 16);
});
test('every attribute has a highest and a lowest value', () => {
  assert.equal(attr('movementSpeed', 99999, 1), 10);
  assert.equal(attr('movementSpeed', -5, 1), -.9);
  assert.equal(attr('maxHealth', 1e9), 1000);
  assert.equal(attr('maxHealth', -1000), -18);
  assert.equal(attr('attackDamage', 1e300), 2048);
  assert.equal(attr('armor', 500), 30);
  assert.equal(attr('knockbackResistance', 50), 1);
  assert.equal(attr('somethingElse', 1e300), 2048);
  assert.equal(attr('armor', NaN), 0);
  assert.equal(attr('armor', Infinity), 0);
});
test('an effect level fits in the byte it is stored in', () => {
  const b = P.setEffects(player(), [{ id: 1, amp: 500, ticks: -40 }]);
  assert.deepEqual(P.read(b).effects, [{ id: 1, amp: 127, ticks: 20 }]);
});
test('hearts stop at 512 and never reach zero', () => {
  assert.equal(P.read(P.setStats(player(), { health: 1e9, maxHealth: 1e9 })).maxHealth, 1024);
  const low = P.read(P.setStats(player(), { health: 0, maxHealth: 0 }));
  assert.deepEqual([low.health, low.maxHealth], [2, 2]);
});
test('XP level stays between 0 and 21863', () => {
  assert.equal(P.read(P.setStats(player(), { xp: 2e9 })).xp, 21863);
  assert.equal(P.read(P.setStats(player(), { xp: -3 })).xp, 0);
});
test('a player cannot be moved outside the biggest PS4 world', () => {
  assert.deepEqual(P.read(P.setPos(player(), [9e9, -500, -9e9])).pos, [2560, 0, -2560]);
  assert.deepEqual(P.read(P.setPos(player(), [NaN, 70.5, 12.5])).pos, [0, 70.5, 12.5]);
});
test('a mob cannot be added or moved outside the world', () => {
  const c = { chunks: [], tail: new Uint8Array() };
  const e = E.add(c, { id: 'minecraft:pig', pos: [1e9, 70, 3] });
  assert.deepEqual(e.v.Pos.v.map(x => x.v), [2560, 70, 3]);
  E.move(c, e, [5, 9999, -1e9]);
  assert.deepEqual(e.v.Pos.v.map(x => x.v), [5, 320, -2560]);
});
test('a slime stops at size 16', () => {
  const c = { chunks: [], tail: new Uint8Array() };
  assert.equal(E.add(c, { id: 'minecraft:slime', pos: [1, 70, 1], size: 100000 }).v.Size.v, 16);
});
test('mob health stays between 1 and 1024', () => {
  const c = { chunks: [], tail: new Uint8Array() };
  const e = E.add(c, { id: 'minecraft:pig', pos: [1, 70, 1], health: 1e12 });
  assert.equal(e.v.Health.v, 1024);
  E.setOptions(e, { health: .001 });
  assert.equal(e.v.Health.v, 1);
});
