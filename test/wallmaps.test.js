// Map pictures, and the frames they hang in, have to look the same in every version.
const test = require('node:test'), assert = require('node:assert'), zlib = require('zlib');
for (const f of ['nbt', 'archive', 'players', 'world', 'entities', 'terrain', 'schem', 'javablocks', 'gamerules', 'items', 'legacychunk', 'flatworld', 'javaworld', 'javachunk', 'wallmaps', 'mobs', 'javaconvert', 'consolesave', 'consolewrite', 'javawrite', 'bedrockwrite', 'leveldb', 'bedrockworld', 'zip', 'carry', 'sfo', 'thumb', 'ps4save', 'anyworld']) require(`../src/${f}.js`);
require('../data/bedrockblocks.js'); require('../data/ps4blank.js');
require('../data/catalog.js');
const N = PSE.nbt, A = PSE.anyworld, M = PSE.wallmaps, L = PSE.legacychunk;
const art = seed => Uint8Array.from({ length: 16384 }, (_, i) => { const c = (i * 7 + seed) % 144; return c < 4 ? 0 : c; });
const MAPS = [{ id: 0, scale: 0, dim: 0, x: 64, z: -64, locked: false, colors: art(1) }, { id: 7, scale: 3, dim: -1, x: 0, z: 0, locked: true, colors: art(90) }];
const mapItem = n => N.C({ id: N.Str('minecraft:filled_map'), Damage: N.S(n), Count: N.B(1) });
// One frame on each side of a pillar, one with a sword and one with nothing.
const FRAMES = [0, 1, 2, 3].map(face => ({ x: 5 + [0, -1, 0, 1][face], y: 6, z: 5 + [1, 0, -1, 0][face], face, turn: face, item: mapItem(face % 2 ? 7 : 0) }))
  .concat({ x: -9, y: 6, z: -8, face: 0, turn: 5, item: N.C({ id: N.Str('minecraft:diamond_sword'), Damage: N.S(3), Count: N.B(1) }) }, { x: -9, y: 8, z: -8, face: 0, turn: 0, item: null });
const ground = () => [-1, 0].flatMap(x => [-1, 0].map(z => {
  const blocks = new Uint16Array(65536), liquid = new Uint16Array(65536);
  blocks.fill(2 << 4, 0, 1024);
  if (!x && !z) for (let y = 4; y < 10; y++) blocks[y * 256 + 5 * 16 + 5] = 16;
  const lit = L.light(blocks, liquid);
  return { dim: 0, x, z, time: 1, raw: L.encode({ x, z, blocks, liquid, sky: lit.sky, light: lit.light, heights: L.heights(blocks), biomes: new Uint8Array(256).fill(1), tiles: [] }) };
}));
function save() {
  const chunks = ground(), files = new Map([['level.dat', A.level({ name: 'Gallery', spawn: [3, 4, 3] })],
    ['P_0a_1_Ann.dat', N.write('', N.C({ Inventory: N.List(10, [N.C({ Slot: N.B(1), ...mapItem(7).v })]), Pos: N.List(6, [1, 4, 1].map(N.D)), Dimension: N.I(0) }))]]);
  M.toConsole(files, MAPS, { 0: FRAMES, '-1': [], 1: [] }, { 0: chunks, '-1': [], 1: [] });
  return { kind: 'ps4', files, times: [['level.dat', 1e6], ['P_0a_1_Ann.dat', 1e6]], raws: async () => chunks, name: 'Gallery', spawn: [3, 4, 3], seed: '0', size: 54, hell: 3 };
}
const reopen = out => A.open(new Blob([out.bytes]));
const flat = i => i && [String(i.v.id.v).replace('minecraft:', ''), i.v.Damage.v, i.v.Slot?.v];
const seen = l => l.map(f => [f.x, f.y, f.z, f.face, f.turn, flat(f.item)]).sort((a, b) => a.join() < b.join() ? -1 : 1);
async function look(src) {
  // A Wii U and PS3 keep the frames in the chunks.
  if (src.save) for (const [n, b] of (await PSE.consolesave.convert(src.save, { keepRaw: true })).entities) src.files.set(n, b);
  if (src.files?.has?.('level.dat')) return { maps: M.consoleMaps(src.files), frames: M.consoleFrames(src.files)[0] };
  const r = await PSE.javaconvert.convert(src.world, { size: 320, hellScale: 8, keepRaw: true, stay: true });
  return { maps: src.kind === 'bedrock' ? M.bedrockMaps(src.world.maps) : M.javaMaps(src.world.maps), frames: r.frames[0] };
}
const same = (got, want, note) => { assert.deepEqual(got.map(m => m.id), want.map(m => m.id), note); got.forEach((m, i) => { assert.deepEqual([m.dim, m.x, m.z, m.locked], [want[i].dim, want[i].x, want[i].z, want[i].locked], note); assert.deepEqual(m.colors, want[i].colors, note); }); };
const old = l => l.map(f => ({ ...f, turn: M.isMap(f.item) ? f.turn : f.turn & 6 }));

test('a console save gives back the maps and frames put in it', async () => { const g = await look(save()); same(g.maps, MAPS); assert.deepEqual(seen(g.frames), seen(FRAMES)); });
for (const to of ['java', 'java11', 'java9', 'java8', 'java7', 'bedrock']) test(`maps and frames go from the PS4 to ${to} and back`, async () => {
  const out = await A.convert(save(), to), src = await reopen(out), got = await look(src), plain = to === 'java' || to === 'bedrock';
  assert.equal(out.maps, 2); assert.equal(out.crowded, 0);
  if (plain) same(got.maps, MAPS, to); else { const top = 36 * 4; got.maps.forEach((m, i) => m.colors.forEach((c, k) => { const w = MAPS[i].colors[k]; assert.ok(w < top ? c === w : c > 3 && c < top); })); }
  assert.deepEqual(seen(got.frames), seen(to === 'java7' ? old(FRAMES) : FRAMES), to);
  assert.deepEqual(flat(A.people(src)[0].items[0]), ['filled_map', 7, 1]);
  const back = await reopen(await A.convert(src, 'ps4')), b = await look(back);
  assert.equal(b.maps.length, 2); assert.equal(b.frames.length, FRAMES.length);
  // The number list is marked, so the game does not use a taken number for a new map.
  assert.deepEqual([...back.files.get(PSE.world.MAP_TABLE).subarray(0, 6)], [0, 0, 0, 0, 0x81, 0]);
});
for (const [from, to] of [['java', 'bedrock'], ['bedrock', 'java'], ['java', 'wiiu'], ['bedrock', 'switch'], ['java', 'ps3']]) test(`maps and frames go from ${from} to ${to}`, async () => {
  const src = await reopen(await A.convert(save(), from)), got = await look(await reopen(await A.convert(src, to)));
  same(got.maps, MAPS); assert.deepEqual(seen(got.frames), seen(FRAMES));
});
test('maps move with a world whose spawn is far away', async () => {
  const src = await reopen(await A.convert(save(), 'java')); src.world.spawn = [35, 4, 3];
  const g = await look(await reopen(await A.convert(src, 'ps4')));
  assert.equal(g.maps[0].x, 32); assert.equal(g.frames.find(f => f.y === 8).x, -41);
});
test('newer Java frames: directions in 3D, block_pos, map numbers in the tag or the components, floors left out', () => {
  const f = M.javaFrames([{ id: 'minecraft:item_frame', TileX: 1, TileY: 2, TileZ: 3, Facing: 5, ItemRotation: 2, Item: { id: 'minecraft:filled_map', Count: 1, tag: { map: 12 } } },
    { id: 'minecraft:glow_item_frame', block_pos: Int32Array.of(4, 5, 6), Facing: 3, Item: { id: 'minecraft:filled_map', count: 1, components: { 'minecraft:map_id': 9 } } },
    { id: 'minecraft:item_frame', TileX: 1, TileY: 2, TileZ: 3, Facing: 1 }, { id: 'minecraft:cow' }], 3700);
  assert.deepEqual(f.map(x => [x.x, x.y, x.z, x.face, x.item.v.Damage.v]), [[1, 2, 3, 3, 12], [4, 5, 6, 0, 9]]);
});
test('colours Java added later become the closest older one', () => {
  const colors = new Uint8Array(16384).fill(59 * 4 + 2), [m] = M.javaMaps([{ id: 3, tag: { data: { colors, scale: 0, dimension: 'minecraft:the_end', xCenter: 1, zCenter: 2 } } }]);
  assert.equal(m.dim, 1); const files = new Map();
  assert.equal(m.colors[0], 238);
  M.toConsole(files, [m], { 0: [], '-1': [], 1: [] }, { 0: [], '-1': [], 1: [] });
  const [c] = M.consoleMaps(files); assert.ok(c.colors[0] > 3 && c.colors[0] < 208);
});
test('long Bedrock map numbers get short ones, the same on the item, and a map with no picture kept is left out', async () => {
  const src = await reopen(await A.convert(save(), 'bedrock')), long = -4294967295;
  const tag = src.world.maps[0].tag, enc = s => new TextEncoder().encode(s), db = new Map();
  const real = PSE.leveldb.read;
  PSE.leveldb.read = async (...a) => { const m = await real(...a); for (const [k, r] of m) if (String.fromCharCode(...r.key) === 'map_0') { m.delete(k); m.set('x', { key: enc('map_' + long), value: r.value }); } return m; };
  try {
    const w = await reopen(await A.convert(save(), 'bedrock'));
    assert.deepEqual(w.world.maps.map(m => m.id), [0, 1]);
    assert.deepEqual(flat(A.people(w)[0].items[0]), ['filled_map', 1, 1]);
    const f = (await look(w)).frames; assert.equal(f.length, 6); assert.equal(f.filter(x => x.item).length, 3);
  } finally { PSE.leveldb.read = real; }
});
test('terracotta colours stay between Java 1.12 and Bedrock', async () => {
  const list = [{ ...MAPS[0], colors: new Uint8Array(16384).fill(40 * 4 + 1) }], [m] = M.javaMaps(M.javaFiles(list, '1.12').slice(0, 1).map(f => ({ id: 0, tag: PSE.javaworld.nbt(f.bytes) })));
  assert.equal(m.colors[0], 161);
  const [[, tag]] = M.bedrockRecords([m]); assert.equal(M.bedrockMaps([{ id: 0, tag: { colors: tag.v.colors.v } }])[0].colors[9], 161);
  assert.ok(M.javaMaps([{ id: 0, tag: PSE.javaworld.nbt(M.javaFiles(list, '1.11')[0].bytes) }])[0].colors[0] < 144);
});
test('a torch behind a frame gives way on Bedrock, and any other block does not', () => {
  for (const [id, lost] of [[50, 0], [1, 1]]) {
    const c = L.decode(ground()[3].raw); c.blocks[6 * 256 + 6 * 16 + 5] = id << 4 | 1; let n = 0;
    PSE.bedrockwrite.chunkRecords(L.encode(c), 0, undefined, [FRAMES[0]], () => { n++; }); assert.equal(n, lost);
  }
});
test('two frames in one block: Bedrock keeps the first and the other is counted', async () => {
  const s = save(); M.toConsole(s.files, MAPS, { 0: [FRAMES[0], { ...FRAMES[0], face: 1 }], '-1': [], 1: [] }, { 0: ground(), '-1': [], 1: [] });
  const out = await A.convert(s, 'bedrock'); assert.equal(out.crowded, 1); assert.equal((await look(await reopen(out))).frames.length, 1);
});
test('entity files of their own, as Java has had since 1.17, are read', async () => {
  const src = await reopen(await A.convert(save(), 'java')), tag = { Entities: [{ id: 'minecraft:item_frame', TileX: 2, TileY: 7, TileZ: 2, Facing: 2 }], DataVersion: 3700 };
  src.world.entities = dim => (dim ? [] : [{ kind: 'mine', rx: 0, rz: 0, cx: 0, cz: 0 }]);
  const real = src.world.chunks; src.world.chunks = async e => (e.kind === 'mine' ? [{ x: 0, z: 0, tag }] : real(e));
  assert.equal((await look(src)).frames.length, 7);
});
test('a new map can be made in a save that came from another version', async () => {
  const files = save().files, a = { names: () => [...files.keys()], has: n => files.has(n), get: n => files.get(n), set: (n, b) => files.set(n, b), add: (n, b) => files.set(n, b) };
  assert.equal(PSE.world.newMap(a), 1);
});
