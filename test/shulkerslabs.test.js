// The PS4 has the plain shulker box as block 229 and the purple one as 260, and calls two slabs stone_slab_3 and stone_slab_4.
const { test } = require('node:test');
const assert = require('node:assert');
for (const f of ['nbt', 'archive', 'players', 'world', 'terrain', 'schem', 'javablocks', 'gamerules', 'items', 'legacychunk', 'javaworld', 'javachunk', 'javaconvert', 'consolesave', 'consolewrite', 'javawrite', 'bedrockwrite', 'leveldb', 'bedrockworld', 'variants']) require(`../src/${f}.js`);
require('../data/bedrockblocks.js');
require('../data/catalog.js');
const N = PSE.nbt, I = PSE.items, B = PSE.javablocks, W = PSE.bedrockworld;
const COLORS = 'white orange magenta light_blue yellow lime pink gray light_gray cyan purple blue brown green red black'.split(' ');
const number = c => (c === 'purple' ? 260 : 219 + COLORS.indexOf(c));
const read = c => c && [c.v.id.v.replace('minecraft:', ''), c.v.Damage?.v ?? null];
const ps4 = (name, damage = 0) => N.C({ id: N.Str('minecraft:' + name), Count: N.B(1), Damage: N.S(damage) });
const fromBedrock = b => read(PSE.javachunk.item(I.fromBedrock({ Name: b.v.Name.v, Damage: b.v.Damage.v, Count: 1, ...(b.v.Block && { Block: { name: b.v.Block.v.name.v, states: Object.fromEntries(Object.entries(b.v.Block.v.states.v).map(([k, v]) => [k, v.v])) } }) })));

test('shulker boxes placed in a newer Java world get their own block', () => {
  assert.equal(B.lookup('minecraft:shulker_box', { facing: 'up' })[0], 229);
  for (const c of COLORS) assert.equal(B.lookup(`minecraft:${c}_shulker_box`, { facing: 'up' })[0], number(c), c);
});
test('in a Java world up to 1.12 block 229 is purple', () => {
  assert.deepEqual(B.old(229, 3), [260, 3]);
  assert.deepEqual(B.old(228, 1), [228, 1]);
});
test('shulker boxes go to Bedrock and back', () => {
  for (const [id, name, val] of [[229, 'undyed_shulker_box', 0], ...COLORS.map((c, i) => [number(c), 'shulker_box', i])]) {
    assert.deepEqual(PSE.bedrockwrite.nameOf(id, 1).slice(0, 2), [name, val]);
    assert.equal(W.entry({ name: 'minecraft:' + name, val }).Legacy[0], id);
  }
});
test('boxes and slabs held as items keep their kind through Bedrock', () => {
  const kinds = [['undyed_shulker_box'], ['purple_shulker_box'], ['silver_shulker_box']];
  for (const [n, list] of [['stone_slab_2', [0, 1, 2, 3, 4, 5]], ['stone_slab_3', [0, 1, 2, 3, 4, 5, 6, 7]], ['stone_slab_4', [0, 1, 2, 3, 4, 5, 6]]]) for (const d of list) kinds.push([n, d]);
  for (const [n, d = 0] of kinds) assert.deepEqual(fromBedrock(I.toBedrock(ps4(n, d))), [n, d], n + ':' + d);
});
test('slabs from Java get names the PS4 knows', () => {
  const old = (id, Damage) => read(PSE.javachunk.item({ id: 'minecraft:' + id, Damage, Count: 1 })), now = id => read(PSE.javachunk.item({ id: 'minecraft:' + id, count: 1 }));
  assert.deepEqual(old('stone_slab2', 0), ['stone_slab_3', 0]);
  assert.deepEqual(old('purpur_slab', 0), ['stone_slab_4', 0]);
  assert.deepEqual(old('stone_slab', 5), ['stone_slab', 5]);
  for (const [n, want] of Object.entries({ red_sandstone_slab: ['stone_slab_3', 0], granite_slab: ['stone_slab_3', 6], purpur_slab: ['stone_slab_4', 0], cut_sandstone_slab: ['stone_slab_4', 4], end_stone_brick_slab: ['stone_slab_4', 6],
    prismarine_slab: ['stone_slab_2', 0], red_nether_brick_slab: ['stone_slab_2', 5], purple_shulker_box: ['purple_shulker_box', 0], shulker_box: ['undyed_shulker_box', 0] })) assert.deepEqual(now(n), want, n);
});
test('slabs and boxes go to Java by the name Java has', () => {
  const to = (n, d, v = '1.12') => read(I.toJava(ps4(n, d), v));
  assert.deepEqual(to('stone_slab_3', 0), ['stone_slab2', 0]);
  assert.deepEqual(to('stone_slab_4', 0, '1.9'), ['purpur_slab', 0]);
  assert.deepEqual(to('stone_slab_3', 6), ['granite_slab', 0]);
  assert.deepEqual(to('stone_slab_2', 0), ['prismarine_slab', 0]);
  for (const v of ['1.12', '1.11']) for (const n of ['undyed_shulker_box', 'purple_shulker_box']) assert.deepEqual(to(n, 0, v), ['purple_shulker_box', 0]);
  assert.equal(to('purple_shulker_box', 0, '1.10')[0], 'chest');
});
