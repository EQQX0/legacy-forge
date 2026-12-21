const { test } = require('node:test');
const assert = require('node:assert');
globalThis.window = globalThis;
require('../data/catalog.js');
for (const m of ['nbt', 'players', 'variants']) require('../src/' + m + '.js');
const N = PSE.nbt, P = PSE.players, V = PSE.variants;
const speed = { attr: 'generic.movementSpeed', amount: 1, op: 1, slot: 'mainhand' };
const mods = t => t.v.tag.v.AttributeModifiers.v;
const stick = m => N.C({ id: N.Str('minecraft:stick'), Count: N.B(1), Damage: N.S(0), tag: N.C({ AttributeModifiers: N.List(10, [N.C(m)]) }) });
// What the site wrote before, which the game ignores.
const saved = () => stick({ AttributeName: N.Str('generic.attackDamage'), Amount: N.D(99), Operation: N.I(0), UUIDMost: { t: 4, v: 5n }, UUIDLeast: { t: 4, v: 6n } });
const good = () => stick({ ID: N.I(4), UUID: N.I(77), Amount: N.D(99), Operation: N.I(0) });
test('an attribute is written the way the game reads it', () => {
  const m = mods(P.itemToTag({ id: 'minecraft:diamond_sword', attrs: [speed] }))[0].v;
  assert.equal(m.ID.v, 3);
  assert.equal(m.Amount.v, 1);
  assert.equal(m.Operation.v, 1);
  assert.equal(m.Slot.v, 'mainhand');
  assert.equal(m.UUID.t, 3);
  assert.notEqual(m.UUID.v, 0);
});
test('two attributes get different ids', () => {
  const [a, b] = mods(P.itemToTag({ id: 'minecraft:stick', attrs: [speed, speed] }));
  assert.notEqual(a.v.UUID.v, b.v.UUID.v);
});
test('an item nobody touched keeps its attributes exactly', () => {
  assert.deepEqual(P.itemToTag(P.itemFromTag(good())), good());
});
test('changing the amount keeps that attribute\'s own id', () => {
  const it = P.itemFromTag(good());
  it.attrs = [{ ...it.attrs[0], amount: 5 }];
  const m = mods(P.itemToTag(it))[0].v;
  assert.deepEqual([m.Amount.v, m.ID.v, m.UUID.v, m.Slot], [5, 4, 77, undefined]);
});
test('removing the last attribute removes the list', () => {
  assert.ok(!P.itemToTag({ ...P.itemFromTag(saved()), attrs: [] }).v.tag.v.AttributeModifiers);
});
test('an attribute with no slot is written without one, so it works anywhere', () => {
  assert.ok(!('Slot' in mods(P.itemToTag({ id: 'minecraft:stick', attrs: [{ ...speed, slot: '' }] }))[0].v));
});
test('what is typed is turned into what the game stores, and back', () => {
  assert.equal(V.toAmount('generic.movementSpeed', 1, 100), 1);
  assert.equal(V.toAmount('generic.maxHealth', 0, 10), 20);
  assert.equal(V.fromAmount('generic.maxHealth', 0, 20), 10);
  assert.equal(V.fromAmount('generic.movementSpeed', 0, .1), .1);
});
test('the tooltip says what the item does', () => {
  const lines = V.tooltip({ id: 'minecraft:stick', attrs: [speed, { attr: 'generic.maxHealth', amount: 20, op: 0, slot: 'head' }] }).filter(l => l.kind === 'attr').map(l => l.text);
  assert.deepEqual(lines, ['+100% Speed (in main hand)', '+10 Max health (hearts) (on head)']);
});
test('only potions and tipped arrows take potion effects', () => {
  for (const id of ['minecraft:potion', 'splash_potion', 'minecraft:lingering_potion', 'minecraft:tipped_arrow', '373']) assert.ok(V.isPotion(id), id);
  for (const id of ['minecraft:diamond_sword', 'minecraft:apple', 'minecraft:arrow', '']) assert.ok(!V.isPotion(id), id);
});
// The numbers below are the ones a real PS4 save uses for each attribute.
test('the PS4 knows attributes by number, so items are written with the number', () => {
  const m = mods(P.itemToTag({ id: 'minecraft:diamond_sword', attrs: [speed, { attr: 'generic.attackDamage', amount: 4, op: 0, slot: '' }] }));
  assert.deepEqual(m.map(a => a.v.ID.v), [3, 4]);
  assert.equal(m[0].v.UUID.t, 3);
  assert.ok(!m[0].v.AttributeName);
});
test('an item saved the old way is repaired the next time it is written', () => {
  const m = mods(P.itemToTag(P.itemFromTag(saved())))[0].v;
  assert.equal(m.ID.v, 4);
  assert.ok(!m.AttributeName && !m.UUIDMost);
});
test('hearts change the attribute the game reads, not a second one', () => {
  const bytes = N.write('', N.C({ Attributes: N.List(10, [N.C({ ID: N.I(0), Base: N.D(20) })]) }));
  const out = P.setStats(bytes, { maxHealth: 60 });
  const list = N.read(out).tag.v.Attributes.v;
  assert.deepEqual(list.map(a => [a.v.ID.v, a.v.Base.v]), [[0, 60]]);
  assert.equal(P.read(out).maxHealth, 60);
});
