const { test } = require('node:test'), assert = require('node:assert'), zlib = require('node:zlib');
for (const f of ['nbt', 'inflate', 'terrain', 'schematic', 'schem', 'javablocks', 'gamerules', 'items', 'legacychunk', 'javaworld', 'javachunk', 'javaconvert', 'flatten', 'javacut']) {
  try { require(`../src/${f}.js`); } catch (e) { if (e.code !== 'MODULE_NOT_FOUND') throw e; }
}
const N = PSE.nbt, J = PSE.javacut;
const longs = (values, bits) => {
  const per = Math.floor(64 / bits), out = Array(Math.ceil(values.length / per)).fill(0n);
  values.forEach((v, i) => { out[Math.floor(i / per)] |= BigInt(v) << BigInt((i % per) * bits); });
  return { t: 12, v: out.map(x => BigInt.asIntN(64, x)) };
};
const parse = key => { const [, n, p] = /^([^[]+)(?:\[(.*)\])?$/.exec(key); return N.C({ Name: N.Str('minecraft:' + n), ...(p ? { Properties: N.C(Object.fromEntries(p.split(',').map(kv => { const [k, v] = kv.split('='); return [k, N.Str(v)]; }))) } : {}) }); };
// blocks: { 'x,y,z': 'oak_stairs[facing=east]' } in world coordinates.
function chunks(blocks, tiles = [], version = 3955) {
  const by = new Map(), chunk = (x, z) => { const k = `${x >> 4},${z >> 4}`; if (!by.has(k)) by.set(k, { x: x >> 4, z: z >> 4, secs: new Map(), tiles: [] }); return by.get(k); };
  for (const [k, name] of Object.entries(blocks)) {
    const [x, y, z] = k.split(',').map(Number), c = chunk(x, z), Y = y >> 4;
    if (!c.secs.has(Y)) c.secs.set(Y, { pal: ['air'], idx: Array(4096).fill(0) });
    const s = c.secs.get(Y); let i = s.pal.indexOf(name); if (i < 0) i = s.pal.push(name) - 1;
    s.idx[(y & 15) * 256 + (z & 15) * 16 + (x & 15)] = i;
  }
  for (const t of tiles) chunk(t.x.v, t.z.v).tiles.push(N.C(t));
  return [...by.values()].map(c => ({ x: c.x, z: c.z, tag: N.C({ DataVersion: N.I(version), xPos: N.I(c.x), zPos: N.I(c.z), yPos: N.I(-4), Status: N.Str('minecraft:full'),
    sections: N.List(10, [...c.secs].map(([Y, s]) => N.C({ Y: N.B(Y), block_states: N.C({ palette: N.List(10, s.pal.map(parse)), data: longs(s.idx, Math.max(4, Math.ceil(Math.log2(s.pal.length)))) }) }))),
    block_entities: N.List(10, c.tiles) }) }));
}
function mca(list) {
  const head = Buffer.alloc(8192), parts = []; let sector = 2;
  for (const c of list) {
    const z = zlib.deflateSync(N.write('', c.tag)), n = Math.ceil((z.length + 5) / 4096), b = Buffer.alloc(n * 4096);
    b.writeUInt32BE(z.length + 1, 0); b[4] = 2; z.copy(b, 5);
    head.writeUInt32BE(sector << 8 | n, ((c.x & 31) + (c.z & 31) * 32) * 4); parts.push(b); sector += n;
  }
  return new Uint8Array(Buffer.concat([head, ...parts]));
}
async function world(list, version = 3955, folder = '') {
  const by = new Map();
  for (const c of list) { const k = `${c.x >> 5}.${c.z >> 5}`; if (!by.has(k)) by.set(k, []); by.get(k).push(c); }
  const file = (path, bytes) => ({ path, size: bytes.length, read: async () => bytes });
  return PSE.javaworld.open({ files: [file('w/level.dat', new Uint8Array(zlib.gzipSync(N.write('', N.C({ Data: N.C({ LevelName: N.Str('w'), DataVersion: N.I(version), SpawnX: N.I(0), SpawnY: N.I(64), SpawnZ: N.I(0) }) }))))),
    ...[...by].map(([k, l]) => file(`w/${folder}region/r.${k}.mca`, mca(l)))] });
}
const name = (c, x, y, z) => c.palette[c.cells[(y * c.l + z) * c.w + x]];
const tagOf = async c => N.read(new Uint8Array(zlib.gunzipSync(await J.write(c)))).tag.v;
const xyz = (x, y, z) => ({ x: N.I(x), y: N.I(y), z: N.I(z) });
// The oldest way of storing: numbers in bytes. blocks: { 'x,y,z': [id, data] }, all in chunk 0, 0 and below y 16.
function numbered(blocks, tiles = [], cx = 0) {
  const ids = new Uint8Array(4096), data = new Uint8Array(2048);
  for (const [k, [id, d = 0]] of Object.entries(blocks)) { const [x, y, z] = k.split(',').map(Number), i = y * 256 + z * 16 + (x & 15); ids[i] = id; data[i >> 1] |= d << (i & 1 ? 4 : 0); }
  return { x: cx, z: 0, tag: N.C({ DataVersion: N.I(1343), Level: N.C({ xPos: N.I(cx), zPos: N.I(0), Sections: N.List(10, [N.C({ Y: N.B(0), Blocks: { t: 7, v: ids }, Data: { t: 7, v: data } })]), TileEntities: N.List(10, tiles.map(N.C)) }) }) };
}

test('a box keeps names and states, across regions, below 0 and above 255', async () => {
  const w = await world(chunks({ '-1,-60,-1': 'deepslate[axis=y]', '0,-60,0': 'oak_stairs[facing=east,half=top,shape=straight,waterlogged=true]', '1,300,3': 'tuff', '9,-60,0': 'stone' }));
  const c = await J.cut(w, { a: [-1, -60, -1], b: [1, 300, 3] });
  assert.deepEqual([c.w, c.h, c.l, c.count], [3, 361, 5, 3]);
  assert.equal(name(c, 0, 0, 0), 'minecraft:deepslate[axis=y]');
  assert.equal(name(c, 1, 0, 1), 'minecraft:oak_stairs[facing=east,half=top,shape=straight,waterlogged=true]');
  assert.equal(name(c, 2, 360, 4), 'minecraft:tuff');
  assert.equal(name(c, 2, 0, 2), 'minecraft:air');
  assert.ok(!c.palette.includes('minecraft:stone'), 'what is outside the box stays out of the palette of the box');
});
test('the file reads back through the building importer', async () => {
  const c = await J.cut(await world(chunks({ '20,70,5': 'red_wool', '22,71,6': 'stone' })), { a: [20, 70, 5], b: [22, 71, 6] });
  const s = await PSE.schematic.read(await J.write(c));
  assert.deepEqual([s.w, s.h, s.l], [3, 2, 2]);
  assert.equal(s.blocks[0], 35); assert.equal(s.data[0], 14); assert.equal(s.blocks[(1 * 2 + 1) * 3 + 2], 1);
  const t = await tagOf(c);
  assert.equal(t.Version.v, 2); assert.equal(t.DataVersion.v, 3955);
});
test('more than 128 kinds of block take two bytes each', async () => {
  const blocks = {};
  for (let i = 0; i < 300; i++) blocks[`${i % 16},${64 + (i >> 8)},${(i >> 4) & 15}`] = `note_block[note=${i}]`;
  const c = await J.cut(await world(chunks(blocks)), { a: [0, 64, 0], b: [15, 65, 15] }), t = await tagOf(c), d = t.BlockData.v, out = [];
  for (let i = 0; i < d.length;) { let v = 0, s = 0, b; do { b = d[i++] & 255; v |= (b & 127) << s; s += 7; } while (b & 128); out.push(v); }
  assert.deepEqual(out, [...c.cells]);
  assert.equal(name(c, 299 % 16, 1, (299 >> 4) & 15), 'minecraft:note_block[note=299]');
});
test('a chest keeps its items with their kinds of number, placed from the corner of the box', async () => {
  const item = N.C({ Slot: N.B(3), id: N.Str('minecraft:diamond'), count: N.I(5), components: N.C({ 'minecraft:damage': N.I(2) }) });
  const w = await world(chunks({ '5,-10,7': 'chest[facing=north]' }, [{ id: N.Str('minecraft:chest'), ...xyz(5, -10, 7), keepPacked: N.B(0), Items: N.List(10, [item]) }, { id: N.Str('minecraft:chest'), ...xyz(9, -10, 7), Items: N.List(10, []) }]));
  const t = await tagOf(await J.cut(w, { a: [4, -12, 6], b: [6, -8, 8] }));
  assert.equal(t.BlockEntities.v.length, 1);
  const e = t.BlockEntities.v[0].v;
  assert.deepEqual([...e.Pos.v], [1, 2, 1]); assert.equal(e.Id.v, 'minecraft:chest'); assert.deepEqual(e.Items.v[0], item);
  assert.ok(!e.x && !e.id && !e.keepPacked);
});
test('land that was never made is air, and a box with none at all says so', async () => {
  const w = await world(chunks({ '0,64,0': 'stone' }));
  const c = await J.cut(w, { a: [-40, 64, 0], b: [40, 64, 0] });
  assert.equal(c.count, 1); assert.equal(name(c, 40, 0, 0), 'minecraft:stone');
  await assert.rejects(J.cut(w, { a: [5000, 0, 0], b: [5001, 1, 1] }), /no blocks/);
  await assert.rejects(J.cut(w, { a: [0, 0, 0], b: [999, 255, 999] }), /too big/);
});
test('it can be stopped', async () => {
  await assert.rejects(J.cut(await world(chunks({ '0,64,0': 'stone' })), { a: [0, 64, 0], b: [0, 64, 0], cancelled: () => true }), e => e.cancelled);
});
test('chunks from two versions get the names and signs of the newest', async () => {
  const older = chunks({ '0,64,0': 'grass', '1,64,0': 'grass_path', '2,64,0': 'oak_sign[rotation=4]', '3,64,0': 'chest' },
    [{ id: N.Str('minecraft:sign'), ...xyz(2, 64, 0), Text1: N.Str('{"text":"Hi"}'), Text2: N.Str('""'), Text3: N.Str('""'), Text4: N.Str('""') },
      { id: N.Str('minecraft:chest'), ...xyz(3, 64, 0), Items: N.List(10, [N.C({ Slot: N.B(0), id: N.Str('minecraft:dirt'), Count: N.B(1) })]) }], 2586);
  const c = await J.cut(await world([...older, ...chunks({ '16,64,0': 'short_grass' }, [], 4440)], 4440), { a: [0, 64, 0], b: [16, 64, 0] });
  assert.equal(c.version, 4440); assert.equal(name(c, 0, 0, 0), 'minecraft:short_grass'); assert.equal(c.cells[0], c.cells[16]);
  assert.equal(name(c, 1, 0, 0), 'minecraft:dirt_path'); assert.equal(c.dropped, 1);
  assert.equal(c.tiles[0].v.front_text.v.messages.v[0].v, 'Hi'); assert.ok(!c.tiles[0].v.Text1); assert.ok(!c.tiles[1].v.Items);
});
test('a 1.12 world is named as 1.13 has it, with joins over the edge of a chunk', async () => {
  const w = await world([numbered({ '15,5,0': [85], '0,5,0': [35, 14], '1,5,0': [54, 3] }, [{ id: N.Str('minecraft:chest'), ...xyz(1, 5, 0), Items: N.List(10, [N.C({ Slot: N.B(0), id: N.Str('minecraft:wool'), Damage: N.S(1), Count: N.B(9) })]) }]), numbered({ '16,5,0': [85] }, [], 1)], 1343);
  const c = await J.cut(w, { a: [0, 5, 0], b: [16, 5, 0] });
  assert.equal(c.version, 1631); assert.equal(name(c, 0, 0, 0), 'minecraft:red_wool');
  assert.match(name(c, 15, 0, 0), /^minecraft:oak_fence\[east=true/); assert.match(name(c, 16, 0, 0), /west=true/);
  assert.equal(c.tiles[0].v.Items.v[0].v.id.v, 'minecraft:orange_wool'); assert.equal(c.count, 4);
});
test('an Alpha or Beta chunk, 128 high', async () => {
  const ids = new Uint8Array(32768); ids[(2 * 16 + 3) * 128 + 10] = 4;
  const w = await world([{ x: 0, z: 0, tag: N.C({ Level: N.C({ xPos: N.I(0), zPos: N.I(0), Blocks: { t: 7, v: ids }, Data: { t: 7, v: new Uint8Array(16384) } }) }) }], 0);
  const c = await J.cut(w, { a: [2, 10, 3], b: [2, 200, 3] });
  assert.equal(name(c, 0, 0, 0), 'minecraft:cobblestone'); assert.equal(c.count, 1);
});
test('the preview has each block where the world has it, however far out and at any height', async () => {
  const X = 100007, Z = -99990, w = await world(chunks({ [`${X},70,${Z}`]: 'red_wool', [`${X},-60,${Z}`]: 'gold_block', [`${X},300,${Z}`]: 'stone', [`${X + 5000},70,${Z}`]: 'stone' },
    [{ id: N.Str('minecraft:sign'), ...xyz(X, 70, Z), Text1: N.Str('"Hi"') }]));
  for (const [base, y, id] of [[0, 70, 35], [-64, -60, 41], [64, 300, 1]]) {
    const v = await J.area(w, { x: X, z: Z, size: 256, base }), at = [X, y, Z].map((n, i) => n - v.offset[i]);
    assert.equal(v.world.get(0, ...at).id, id); assert.equal(v.chunks, 1); assert.deepEqual([v.low, v.high], [-64, 303]);
    if (!base) assert.deepEqual(v.world.copy(0, at, at).tiles.map(t => t.v.Text1.v), ['Hi']);
  }
  assert.equal((await J.area(w, { x: 0, z: 0, size: 256 })).chunks, 0);
});
module.exports = { chunks, world, numbered, name, xyz };
test('a chunk the game had not finished making stays out, as it does on the map', async () => {
  const list = chunks({ '1,64,1': 'stone', '17,64,1': 'stone', '33,64,1': 'stone' });
  list[1].tag.v.Status = N.Str('minecraft:terrain'); list[2].tag.v.Status = N.Str('minecraft:initialize_light');
  const w = await world(list), c = await J.cut(w, { a: [0, 64, 0], b: [47, 64, 15] }), p = await J.area(w, { x: 24, z: 8, size: 256 });
  assert.deepEqual([name(c, 1, 0, 1), name(c, 17, 0, 1), name(c, 33, 0, 1)], ['minecraft:stone', 'minecraft:air', 'minecraft:stone']);
  assert.equal(p.chunks, 2);
  await assert.rejects(J.cut(w, { a: [16, 64, 0], b: [31, 64, 15] }), /no blocks/);
});
