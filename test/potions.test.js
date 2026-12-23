// Colors of potions, mixed from their effects as the game does it.
const { test } = require('node:test');
const assert = require('node:assert');
for (const f of ['../src/nbt', '../data/catalog', '../src/variants', '../src/potions', '../src/players']) require(f + '.js');
const { mix, color, tinted, COLORS } = PSE.potions, P = PSE.players;
const save = it => P.itemFromTag(P.itemToTag({ count: 1, damage: 0, ...it }));

test('one effect gives its own color at any level', () => {
  for (const amp of [0, 1, 4]) assert.equal(mix([{ id: 6, amp }]), 0xf82423);
  assert.equal(color({ brew: 'minecraft:strong_healing' }), 0xf82423);
  assert.equal(color({ brew: 'minecraft:long_poison' }), 0x4e9331);
});
test('effects mix by level, and those without particles do not count', () => {
  assert.equal(mix([{ id: 1, amp: 0 }, { id: 5, amp: 0 }]), 0x876974);
  assert.equal(mix([{ id: 1, amp: 0 }, { id: 5, amp: 2 }]), 0x8d464b);
  assert.equal(mix([{ id: 1, amp: 0 }, { id: 5, amp: 2, quiet: true }]), COLORS[1]);
  assert.equal(color({ brew: 'minecraft:turtle_master' }), 0x755b62);
  assert.equal(color({ brew: 'minecraft:swiftness', potion: [{ id: 5, amp: 0 }] }), 0x876974);
});
test('water has no effects, and a potion of no kind is pink', () => {
  assert.equal(color({ brew: 'minecraft:water' }), 0x385dc6);
  assert.equal(color({ brew: '' }), 0xf800f8);
});
test('every effect there is to choose has a color', () => {
  assert.deepEqual(PSE.catalog.effects.filter(e => !(e.id in COLORS)), []);
});
test('a potion of own effects keeps its mixed color in the save, and it follows the effects', () => {
  const fx = [{ id: 1, amp: 0, ticks: 600 }], a = save({ id: 'minecraft:potion', potion: fx });
  assert.equal(a.tint, COLORS[1]);
  assert.equal(save({ ...a, potion: [{ id: 5, amp: 0, ticks: 600 }] }).tint, COLORS[5]);
  assert.equal(save({ ...a, potion: [] }).tint, null);
  assert.equal(save({ ...a, id: 'minecraft:stone' }).tint, null);
  assert.equal(save({ id: 'minecraft:potion', potion: fx, brew: 'minecraft:healing' }).tint, null);
});
test('a color someone else chose is left alone', () => {
  const a = save({ id: 'minecraft:tipped_arrow', potion: [{ id: 1, amp: 0, ticks: 600 }], tint: 0x123456 });
  assert.equal(a.tint, 0x123456);
  assert.equal(save({ ...a, potion: [{ id: 5, amp: 0, ticks: 600 }] }).tint, 0x123456);
});
test('the tooltip says what a kind of potion does and for how long', () => {
  const fx = (id, brew, potion) => PSE.variants.tooltip({ id: 'minecraft:' + id, brew: 'minecraft:' + brew, potion }).slice(1, -1).map(l => l.text);
  assert.deepEqual(fx('potion', 'long_swiftness'), ['Speed I (8:00)']);
  assert.deepEqual(fx('potion', 'strong_healing'), ['Instant Health II']);
  assert.deepEqual(fx('lingering_potion', 'poison'), ['Poison I (0:11)']);
  assert.deepEqual(fx('tipped_arrow', 'turtle_master'), ['Slowness IV (0:02)', 'Resistance III (0:02)']);
  assert.deepEqual(fx('potion', 'swiftness', [{ id: 5, amp: 0, ticks: 600 }]), ['Speed I (3:00)', 'Strength I (0:30)']);
  assert.deepEqual(fx('potion', 'water'), ['No effects']);
});
