const { test } = require('node:test');
const assert = require('node:assert');
globalThis.window = globalThis;
require('../data/catalog.js');
for (const m of ['nbt', 'players', 'variants']) require('../src/' + m + '.js');
const N = PSE.nbt, P = PSE.players, V = PSE.variants;
const speed = { attr: 'generic.movementSpeed', amount: 1, op: 1, slot: 'mainhand' };
const mods = t => t.v.tag.v.AttributeModifiers.v;
const saved = () => N.C({ id: N.Str('minecraft:stick'), Count: N.B(1), Damage: N.S(0), tag: N.C({ AttributeModifiers: N.List(10, [N.C({
  AttributeName: N.Str('generic.attackDamage'), Name: N.Str('mine'), Amount: N.D(99), Operation: N.I(0),
  UUIDMost: { t: 4, v: 5n }, UUIDLeast: { t: 4, v: 6n } })]) }) });
test('an attribute is written the way the game reads it', () => {
  const m = mods(P.itemToTag({ id: 'minecraft:diamond_sword', attrs: [speed] }))[0].v;
  assert.equal(m.AttributeName.v, 'generic.movementSpeed');
  assert.equal(m.Amount.v, 1);
  assert.equal(m.Operation.v, 1);
  assert.equal(m.Slot.v, 'mainhand');
  assert.equal(m.UUIDMost.t, 4);
  assert.notEqual(m.UUIDMost.v, 0n);
});
test('two attributes get different ids', () => {
  const [a, b] = mods(P.itemToTag({ id: 'minecraft:stick', attrs: [speed, speed] }));
  assert.notEqual(a.v.UUIDMost.v, b.v.UUIDMost.v);
});
test('an item nobody touched keeps its attributes exactly', () => {
  assert.deepEqual(P.itemToTag(P.itemFromTag(saved())), saved());
});
test('changing the amount keeps that attribute\'s own id and name', () => {
  const it = P.itemFromTag(saved());
  it.attrs = [{ ...it.attrs[0], amount: 5 }];
  const m = mods(P.itemToTag(it))[0].v;
  assert.deepEqual([m.Amount.v, m.Name.v, m.UUIDMost.v, m.Slot], [5, 'mine', 5n, undefined]);
});
test('removing the last attribute removes the list', () => {
  assert.ok(!P.itemToTag({ ...P.itemFromTag(saved()), attrs: [] }).v.tag.v.AttributeModifiers);
});
test('a new attribute starts on the part of the body the item goes on', () => {
  assert.deepEqual(['diamond_helmet', 'iron_chestplate', 'golden_leggings', 'leather_boots', 'shield', 'diamond_sword'].map(id => V.slotFor('minecraft:' + id)),
    ['head', 'chest', 'legs', 'feet', 'offhand', 'mainhand']);
});
test('what is typed is turned into what the game stores, and back', () => {
  assert.equal(V.toAmount('generic.movementSpeed', 1, 100), 1);
  assert.equal(V.toAmount('generic.maxHealth', 0, 10), 20);
  assert.equal(V.fromAmount('generic.maxHealth', 0, 20), 10);
  assert.equal(V.fromAmount('generic.movementSpeed', 0, .1), .1);
});
test('the tooltip says what the item does', () => {
  const lines = V.tooltip({ id: 'minecraft:stick', attrs: [speed, { attr: 'generic.maxHealth', amount: 20, op: 0, slot: 'head' }] }).filter(l => l.kind === 'attr').map(l => l.text);
  assert.deepEqual(lines, ['+100% Speed (in main hand)', '+10 Extra hearts (on head)']);
});
test('only potions and tipped arrows take potion effects', () => {
  for (const id of ['minecraft:potion', 'splash_potion', 'minecraft:lingering_potion', 'minecraft:tipped_arrow', '373']) assert.ok(V.isPotion(id), id);
  for (const id of ['minecraft:diamond_sword', 'minecraft:apple', 'minecraft:arrow', '']) assert.ok(!V.isPotion(id), id);
});
