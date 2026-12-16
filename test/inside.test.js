const { test } = require('node:test');
const assert = require('node:assert');
for (const m of ['nbt', 'players']) require('../src/' + m + '.js');
const N = PSE.nbt, P = PSE.players;
const tag = (slot, id, extra = {}) => N.C({ Slot: N.B(slot), id: N.Str(id), Count: N.B(1), Damage: N.S(0), ...extra });
const box = () => tag(3, 'minecraft:lime_shulker_box', { tag: N.C({ BlockEntityTag: N.C({ Lock: N.Str('k'), Items: N.List(10, [
  tag(0, 'minecraft:diamond'),
  tag(5, 'minecraft:firework', { tag: N.C({ Seed: { t: 4, v: 7n } }) }),
]) }) }) });
const items = t => t.v.tag.v.BlockEntityTag.v.Items.v;
test('what is inside a shulker is read', () => {
  assert.deepEqual(P.itemFromTag(box()).inside.map(i => [i.slot, i.id]), [[0, 'minecraft:diamond'], [5, 'minecraft:firework']]);
});
test('a shulker nobody touched is written back exactly as it was', () => {
  const t = box();
  assert.deepEqual(P.itemToTag(P.itemFromTag(t)), t);
});
test('changing one item inside keeps the others, their extra data and the box lock', () => {
  const it = P.itemFromTag(box());
  it.inside[0] = { ...it.inside[0], count: 64 };
  const out = P.itemToTag(it);
  assert.equal(items(out)[0].v.Count.v, 64);
  assert.equal(items(out)[1].v.tag.v.Seed.v, 7n);
  assert.equal(out.v.tag.v.BlockEntityTag.v.Lock.v, 'k');
});
test('items can be put into a brand new shulker', () => {
  const out = P.itemToTag({ slot: 0, id: 'minecraft:red_shulker_box', inside: [{ slot: 2, id: 'minecraft:golden_apple', count: 9 }] });
  assert.deepEqual(items(out).map(t => [t.v.Slot.v, t.v.id.v, t.v.Count.v]), [[2, 'minecraft:golden_apple', 9]]);
});
test('emptying a shulker removes its items and nothing else', () => {
  const out = P.itemToTag({ ...P.itemFromTag(box()), inside: [] });
  assert.ok(!out.v.tag.v.BlockEntityTag.v.Items);
  assert.equal(out.v.tag.v.BlockEntityTag.v.Lock.v, 'k');
});
test('a shulker inside a chest item opens too', () => {
  const chest = tag(0, 'minecraft:chest', { tag: N.C({ BlockEntityTag: N.C({ Items: N.List(10, [box()]) }) }) });
  assert.equal(P.itemFromTag(chest).inside[0].inside[0].id, 'minecraft:diamond');
});
