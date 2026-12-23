const { test } = require('node:test'), assert = require('node:assert');
for (const f of ['nbt', 'schem', 'javablocks', 'gamerules', 'items', 'javaworld', 'javachunk', 'flatten', 'javacut']) require(`../src/${f}.js`);
const F = PSE.flatten, N = PSE.nbt, J = PSE.javacut;
// A small box from { 'x,y,z': [id, data] }, read back at one place.
function around(size, blocks, tiles = {}) {
  const [W, , L] = size, at = k => { const [x, y, z] = k.split(',').map(Number); return (y * L + z) * W + x; }, old = new Uint16Array(size[0] * size[1] * size[2]);
  for (const [k, [id, d = 0]] of Object.entries(blocks)) old[at(k)] = (id << 4 | d) + 1;
  const s = F.states(old, size, new Map(Object.entries(tiles).map(([k, t]) => [at(k), t])));
  return k => J.spell(...s(at(k))).replace('minecraft:', '');
}
test('every old number has a name that goes back to the same number', () => {
  // Bark, full smooth slabs, leaves that must stay and still water have no number of their own on the PS4 or Java side. A dead bush has two. What a cauldron holds, and whether a jukebox plays, is not looked up.
  const apart = (id, d) => [8, 9, 10, 11, 18, 161, 31, 36, 46, 84, 118, 140, 144, 149, 150, 253, 254].includes(id) || ([17, 162].includes(id) && d > 11) || (id === 43 && (!d || d > 7)) || (id === 181 && d > 7) || ([99, 100].includes(id) && d > 9);
  for (let id = 0; id < 256; id++) for (let d = 0; d < 16; d++) {
    if (apart(id, d)) continue;
    const s = F.state(id, d), [i, e] = PSE.javablocks.lookup(...J.renamed(...s, 1631, 1952));
    assert.equal(i, PSE.javablocks.old(id, d)[0], `${id}:${d} ${s[0]}`);
    // Data the game never saves becomes one it does, and that one is the same block.
    const calm = ([n, p]) => [n, { ...p, powered: 0 }]; // nor is the power of a fence gate
    assert.deepEqual(calm(F.state(id, e)), calm(s), `${id}:${d} ${s[0]}`);
  }
});
test('no name is made up: all are ones Java has', () => {
  for (let id = 1; id < 253; id++) if (id !== 36) assert.notEqual(F.state(id, 0)[0], id === 1 ? '' : 'stone', String(id));
  assert.equal(F.state(17, 13)[0], 'spruce_wood'); assert.equal(F.state(43, 8)[0], 'smooth_stone'); assert.equal(F.state(229, 1)[0], 'purple_shulker_box'); assert.equal(F.state(18, 1)[1].persistent, 'true');
});
test('fences, panes and walls join what is beside them', () => {
  const at = around([3, 2, 3], { '1,0,1': [85], '0,0,1': [188], '2,0,1': [1], '1,0,0': [113], '1,0,2': [107, 1] });
  assert.equal(at('1,0,1'), 'oak_fence[east=true,north=false,south=true,waterlogged=false,west=true]');
  assert.match(around([3, 1, 1], { '0,0,0': [20], '1,0,0': [102] })('1,0,0'), /east=false.*west=true/);
  const wall = around([3, 2, 1], { '0,0,0': [139], '1,0,0': [139], '2,0,0': [139] });
  assert.match(wall('1,0,0'), /up=false/); assert.match(wall('0,0,0'), /up=true/);
});
test('stairs turn corners', () => {
  // The one at 1,1 climbs to the east. What is in front of it or behind it turns it.
  const shape = (k, d) => /shape=(\w+)/.exec(around([3, 1, 3], { '1,0,1': [53, 0], [k]: [53, d] })('1,0,1'))[1];
  assert.equal(shape('2,0,1', 3), 'outer_left'); assert.equal(shape('2,0,1', 2), 'outer_right');
  assert.equal(shape('0,0,1', 3), 'inner_left'); assert.equal(shape('0,0,1', 2), 'inner_right');
  assert.equal(shape('2,0,1', 0), 'straight'); assert.equal(shape('2,0,1', 7), 'straight');
});
test('doors, tall plants and double chests know their other half', () => {
  const door = around([1, 2, 1], { '0,0,0': [64, 1 | 4], '0,1,0': [64, 9] });
  assert.equal(door('0,0,0'), 'oak_door[facing=south,half=lower,hinge=right,open=true,powered=false]');
  assert.equal(door('0,1,0'), 'oak_door[facing=south,half=upper,hinge=right,open=true,powered=false]');
  assert.equal(around([1, 2, 1], { '0,0,0': [175, 4], '0,1,0': [175, 8] })('0,1,0'), 'rose_bush[half=upper]');
  const chest = around([2, 1, 1], { '0,0,0': [54, 2], '1,0,0': [54, 2] });
  assert.match(chest('0,0,0'), /type=left/); assert.match(chest('1,0,0'), /type=right/);
});
test('colors and kinds that sit beside the block are in its name', () => {
  const at = around([6, 1, 1], { '0,0,0': [26, 8], '1,0,0': [176, 3], '2,0,0': [144, 1], '3,0,0': [140], '4,0,0': [25], '5,0,0': [144, 4] },
    { '0,0,0': { color: 11 }, '1,0,0': { Base: 1 }, '2,0,0': { SkullType: 4, Rot: 6 }, '3,0,0': { Item: 'minecraft:red_flower', Data: 1 }, '4,0,0': { note: 7 }, '5,0,0': { SkullType: 1 } });
  assert.match(at('0,0,0'), /^blue_bed\[.*part=head/); assert.equal(at('1,0,0'), 'red_banner[rotation=3]'); assert.equal(at('2,0,0'), 'creeper_head[rotation=6]');
  assert.equal(at('3,0,0'), 'potted_blue_orchid'); assert.match(at('4,0,0'), /note=7/); assert.equal(at('5,0,0'), 'wither_skeleton_wall_skull[facing=west]');
});
test('items get their newer names, wear and enchantments', () => {
  const item = (id, d = 0, tag) => F.item(N.C({ Slot: N.B(2), id: typeof id === 'number' ? N.S(id) : N.Str('minecraft:' + id), Damage: N.S(d), Count: N.B(3), ...(tag ? { tag: N.C(tag) } : {}) })).v;
  const names = { wool: [14, 'red_wool'], planks: [1, 'spruce_planks'], dye: [4, 'lapis_lazuli'], log2: [1, 'dark_oak_log'], torch: [0, 'torch'], stone_slab: [3, 'cobblestone_slab'], reeds: [0, 'sugar_cane'], fence: [0, 'oak_fence'], stone: [3, 'diorite'],
    melon: [0, 'melon_slice'], melon_block: [0, 'melon'], bed: [0, 'white_bed'], banner: [15, 'white_banner'], record_cat: [0, 'music_disc_cat'], anvil: [1, 'chipped_anvil'], diamond: [0, 'diamond'], redstone_torch: [0, 'redstone_torch'], brick_block: [0, 'bricks'], brick: [0, 'brick'], sign: [0, 'sign'], quartz_block: [2, 'quartz_pillar'] };
  for (const [old, [d, now]] of Object.entries(names)) assert.equal(item(old, d).id.v, 'minecraft:' + now, old);
  const sword = item(276, 40, { ench: N.List(10, [N.C({ id: N.S(16), lvl: N.S(5) })]), display: N.C({ Name: N.Str('Edge') }) });
  assert.equal(sword.id.v, 'minecraft:diamond_sword'); assert.equal(sword.tag.v.Damage.v, 40); assert.equal(sword.Slot.v, 2); assert.ok(!sword.Damage);
  assert.equal(sword.tag.v.Enchantments.v[0].v.id.v, 'minecraft:sharpness'); assert.equal(sword.tag.v.display.v.Name.v, '{"text":"Edge"}');
  assert.equal(item('spawn_egg', 0, { EntityTag: N.C({ id: N.Str('minecraft:cow') }) }).id.v, 'minecraft:cow_spawn_egg');
});
test('a sign from the oldest worlds and a pot', () => {
  const s = F.tile({ id: N.Str('Sign'), Text1: N.Str('Hello'), Text2: N.Str('') });
  assert.equal(s.id.v, 'minecraft:sign'); assert.equal(s.Text1.v, '{"text":"Hello"}');
  assert.equal(F.tile({ id: N.Str('minecraft:flower_pot') }), null);
});
