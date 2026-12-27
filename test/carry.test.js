// The items a player carries have to reach them, or a chest at the spawn, in every version.
const test = require('node:test'), assert = require('node:assert'), fs = require('fs');
for (const f of ['nbt', 'archive', 'players', 'world', 'terrain', 'schem', 'javablocks', 'gamerules', 'items', 'legacychunk', 'flatworld', 'javaworld', 'javachunk', 'javaconvert', 'consolesave', 'consolewrite', 'javawrite', 'bedrockwrite', 'leveldb', 'bedrockworld', 'zip', 'entities', 'wallmaps', 'mobs', 'carry', 'sfo', 'thumb', 'ps4save', 'anyworld']) require(`../src/${f}.js`);
require('../data/bedrockblocks.js'); require('../data/ps4blank.js');
require('../data/catalog.js');
const N = PSE.nbt, A = PSE.anyworld, C = PSE.carry, L = PSE.legacychunk;
const item = (Slot, id, Count = 1, Damage = 0) => N.C({ Slot: N.B(Slot), id: N.Str('minecraft:' + id), Damage: N.S(Damage), Count: N.B(Count) });
const brief = l => l.map(i => { const v = i.v; return [v.Slot.v, v.id.t === 8 ? v.id.v.replace('minecraft:', '') : PSE.items.nameOf(v.id.v), v.Count.v, v.Damage.v]; }).sort((a, b) => a[0] - b[0]);
const ITEMS = [item(0, 'diamond_sword', 1, 30), item(8, 'torch', 40), item(9, 'cooked_beef', 12), item(35, 'dye', 5, 4), item(100, 'iron_boots'), item(103, 'diamond_helmet', 1, 9), item(-106, 'shield')], ENDER = [item(4, 'emerald', 7)];
const file = (items, ender, pos) => N.write('', N.C({ Inventory: N.List(items.length ? 10 : 0, items), EnderItems: N.List(ender.length ? 10 : 0, ender), Pos: N.List(6, pos.map(N.D)), Rotation: N.List(5, [90, 10].map(N.F)), Dimension: N.I(0), Health: N.F(15), XpLevel: N.I(12), XpP: N.F(.5), foodLevel: N.I(18) }));
// Flat ground, 3 by 3 chunks round the spawn.
const ground = (pillar = false) => {
  const out = [];
  for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) {
    const blocks = new Uint16Array(65536), liquid = new Uint16Array(65536);
    blocks.fill(2 << 4, 0, 256 * 4);
    if (pillar && !x && !z) blocks.fill(1 << 4, 0, 256 * 60);
    const lit = L.light(blocks, liquid);
    out.push({ dim: 0, x, z, time: 1, raw: L.encode({ x, z, blocks, liquid, sky: lit.sky, light: lit.light, heights: L.heights(blocks), biomes: new Uint8Array(256).fill(1), tiles: [] }) });
  }
  return out;
};
const PLAYERS = { 'P_0a_1_Ann.dat': file(ITEMS, ENDER, [5.5, 4, -6.5]), 'N_0b_2_Bob.dat': file([item(0, 'apple', 3)], [], [0, 4, 0]), 'N_0c_3_Cid.dat': file([], [], [0, 4, 0]) };
// host: who saved the world on their own console.
const save = (host = 'Ann') => ({ kind: 'ps4', files: new Map([['level.dat', A.level({ name: 'Flat', spawn: [3, 4, 3] })], ...Object.entries(PLAYERS)]), times: [['level.dat', 1e6], ['P_0a_1_Ann.dat', host === 'Ann' ? 1e6 : 1], ['N_0b_2_Bob.dat', 1e6]], raws: async () => ground(), name: 'Flat', spawn: [3, 4, 3], seed: '0', size: 54, hell: 3 });
const reopen = out => A.open(new Blob([out.bytes]));
// Every chest in a world: [x, y, z, items].
async function chests(src) {
  const raws = src.raws ? await src.raws() : src.world ? (await PSE.javaconvert.convert(src.world, { size: 320, hellScale: 8, keepRaw: true, stay: true })).raws[0] : (await PSE.consolesave.convert(src.save, { size: src.size, keepRaw: true })).raws[0];
  return raws.flatMap(c => { const d = L.decode(c.raw); return PSE.items.tiles(d).filter(t => t.v.Items).map(t => { assert.equal(d.blocks[t.v.y.v * 256 + (t.v.z.v & 15) * 16 + (t.v.x.v & 15)] >> 4, 54); return [t.v.x.v, t.v.y.v, t.v.z.v, brief(t.v.Items.v)]; }); });
}

test('the host comes first, and players with nothing are not listed', () => {
  assert.deepEqual(A.people(save()).map(p => [p.name, p.main]), [['Ann', true], ['Bob', false]]);
  assert.equal(A.people(save('Bob'))[0].name, 'Bob');
});
for (const to of ['java', 'java9', 'bedrock']) test(`a PS4 player keeps their items, place and level in ${to}`, async () => {
  const lost = to === 'java9' ? [] : null, out = await A.convert(save(), to), [p] = A.people(await reopen(out));
  assert.deepEqual(out.carried, { name: 'Ann', chests: 0 }); assert.equal(out.others, 1);
  assert.deepEqual(brief(p.items), brief(ITEMS)); assert.deepEqual(brief(p.ender), brief(ENDER));
  assert.equal(p.xp, 12); assert.ok(Math.abs(p.xpPart - .5) < .001); assert.equal(p.rot[0], 90);
  p.pos.forEach((v, i) => assert.ok(Math.abs(v - [5.5, 4, -6.5][i]) < .01, String(p.pos)));
  assert.equal(await chests(await reopen(out)).then(c => c.length), 0);
});
test('1.8 and 1.7 have no off hand, and the rest still comes', async () => {
  for (const to of ['java8', 'java7']) assert.deepEqual(brief(A.people(await reopen(await A.convert(save(), to)))[0].items), brief(ITEMS.filter(i => i.v.Slot.v >= 0)), to);
});
test('it is always the host whose items come along', async () => {
  const bob = await A.convert(save('Bob'), 'java');
  assert.equal(bob.carried.name, 'Bob'); assert.equal(bob.others, 1); assert.deepEqual(brief(A.people(await reopen(bob))[0].items), [[0, 'apple', 3, 0]]);
  // A server has no host: its only player counts as one, and among several nobody does.
  const server = all => ({ ...save(), people: all.map(p => ({ ...p, main: undefined })) }), [ann, b] = A.people(save());
  assert.equal((await A.convert(server([b]), 'bedrock')).carried.name, 'Bob');
  const none = await A.convert(server([ann, b]), 'bedrock');
  assert.equal(none.carried, null); assert.equal(none.others, 2); assert.equal(A.people(await reopen(none)).length, 0);
});
for (const from of ['java', 'bedrock']) for (const to of ['ps4', 'ps3', 'wiiu', 'switch']) test(`items from ${from} wait in chests at the spawn on ${to}`, async () => {
  const src = await reopen(await A.convert(save(), from)), out = await A.convert(src, to), back = await reopen(out), found = await chests(back);
  assert.deepEqual(out.carried, { name: 'Player', chests: 3 }); assert.equal(found.length, 3);
  assert.deepEqual(found.flatMap(c => c[3].map(i => i.slice(1).join())).sort(), [...ITEMS, ...ENDER].map(i => brief([i])[0].slice(1).join()).sort());
  for (const [x, y, z] of found) { assert.equal(y, 4); assert.ok(Math.abs(x - back.spawn[0]) + Math.abs(z - back.spawn[2]) < 9, `${x},${z} by ${back.spawn}`); assert.ok(x !== back.spawn[0] || z !== back.spawn[2]); }
});
test('items go in chests when a world is put into the open save', async () => {
  const src = await reopen(await A.convert(save(), 'java')), r = await A.into(src, { size: 54, hell: 3 });
  assert.equal(r.carried.chests, 3);
  const w = await PSE.terrain.open(r.files);
  assert.equal(w.rawChunks().flatMap(c => PSE.items.tiles(L.decode(c.raw))).length, 3);
});
test('one console to another also leaves chests, because accounts differ', async () => {
  const out = await A.convert(save(), 'wiiu');
  assert.deepEqual(out.carried, { name: 'Ann', chests: 3 }); assert.equal(out.others, 0);
  assert.ok((await reopen(out)).files.has('N_0b_2_Bob.dat'));
});
test('chests are put in the next chunk when the spawn has no room, and the rest of a chunk is left as it was', () => {
  const list = ground(true), before = list.map(c => L.decode(c.raw)), p = C.fromConsole(PLAYERS['P_0a_1_Ann.dat'], 'Ann');
  assert.equal(C.chests(p, list, [8, 4, 8]), 3);
  let changed = 0;
  list.forEach((c, i) => { const d = L.decode(c.raw); for (let k = 0; k < 65536; k++) if (d.blocks[k] !== before[i].blocks[k]) { changed++; assert.ok(c.x || c.z); } assert.deepEqual(d.biomes, before[i].biomes); });
  assert.equal(changed, 3);
  assert.equal(C.chests(p, [], [0, 4, 0]), 0);
});
test('Java to Java keeps everyone under their own id', async () => {
  const src = await reopen(await A.convert(save(), 'java')), id = '01234567-89ab-cdef-0123-456789abcdef';
  src.world.people.push({ id, tag: { Inventory: [{ Slot: 2, id: 'minecraft:apple', Count: 4 }], Pos: [1, 4, 1], Dimension: 'minecraft:overworld' } });
  const out = await A.convert(src, 'java8'), back = await reopen(out);
  assert.equal(out.others, 0);
  const o = A.people(back).find(p => p.id === id);
  assert.deepEqual(brief(o.items), [[2, 'apple', 4, 0]]);
});
test('newer Java players are read: worn items kept apart, and a world with only an id for the player', () => {
  const p = C.fromJava({ Inventory: [{ Slot: 0, id: 'minecraft:red_dye', count: 2 }], equipment: { head: { id: 'minecraft:iron_helmet', count: 1 }, offhand: { id: 'minecraft:shield', count: 1 } }, Dimension: 'minecraft:the_nether', Pos: [1, 2, 3] });
  assert.deepEqual(brief(p.items), [[-106, 'shield', 1, 0], [0, 'dye', 2, 1], [103, 'iron_helmet', 1, 0]]); assert.equal(p.dim, -1);
});
test('a player who stood where no land came along is put at the spawn', async () => {
  const s = save(); s.files.set('P_0a_1_Ann.dat', file(ITEMS, [], [4000, 70, 4000]));
  assert.deepEqual(A.people(await reopen(await A.convert(s, 'java')))[0].pos, [3.5, 4, 3.5]);
});
test('the one who plays alone is counted once, though their file is there too', async () => {
  const w = async player => { const src = await reopen(await A.convert(save(), 'java')); src.world.player = player; return src; };
  const tag = (id, more = {}) => ({ UUID: id, Inventory: [{ Slot: 2, id: 'minecraft:apple', Count: 4 }], Pos: [1, 4, 1], Dimension: 'minecraft:overworld', ...more }), id = '01234567-89ab-cdef-0123-456789abcdef';
  const own = Int32Array.of(0x01234567, 0x89abcdef | 0, 0x01234567, 0x89abcdef | 0);
  for (const [a, b, others] of [[tag(own), tag(own, { XpLevel: 3 }), 0], [tag(undefined), tag(undefined), 0], [tag(Int32Array.of(1, 2, 3, 4)), tag(own), 1]]) {
    const src = await w(a);
    src.world.people = [{ id, tag: b }];
    assert.equal((await A.convert(src, 'ps4')).others, others);
  }
});
test('what a player had that the PS4 lacks is told, once', async () => {
  const src = await reopen(await A.convert(save(), 'java')), tag = { Inventory: [{ Slot: 2, id: 'minecraft:apple', Count: 4 }, { Slot: 3, id: 'minecraft:netherite_ingot', Count: 5 }], Pos: [1, 4, 1] };
  src.world.player = tag; src.world.people = [{ id: '01234567-89ab-cdef-0123-456789abcdef', tag: structuredClone(tag) }];
  for (const to of ['ps4', 'java']) { src.people = null; assert.deepEqual([...(await A.convert(src, to)).lost], [['netherite_ingot', 5]], to); }
});
test('numbered potions and spawn eggs of an old console keep what they are', () => {
  const old = (Slot, id, Damage) => N.C({ Slot: N.B(Slot), id: N.S(id), Damage: N.S(Damage), Count: N.B(1) });
  const p = C.fromConsole(file([old(0, 373, 8229), old(1, 383, 54), old(2, 264, 0)], [], [0, 4, 0]), 'Old');
  assert.deepEqual(brief(p.items).map(i => i[1]), ['potion', 'spawn_egg', 'diamond']);
  assert.equal(p.items[0].v.tag.v.Potion.v, 'minecraft:strong_healing'); assert.equal(p.items[1].v.tag.v.EntityTag.v.id.v, 'minecraft:zombie');
});
