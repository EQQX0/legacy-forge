// What came up with real Java worlds and damaged ones.
const test = require('node:test'), assert = require('node:assert'), zlib = require('node:zlib');
for (const f of ['nbt', 'terrain', 'schem', 'javablocks', 'gamerules', 'items', 'legacychunk', 'javaworld', 'javachunk', 'javawrite', 'mobs']) require(`../src/${f}.js`);
const N = PSE.nbt, look = (n, p = {}) => PSE.javablocks.lookup('minecraft:' + n, p).slice(0, 2);
const file = (path, bytes) => ({ path: 'W/' + path, size: bytes.length, read: async () => new Uint8Array(bytes) });
const level = zlib.gzipSync(Buffer.from(N.write('', N.C({ Data: N.C({ LevelName: N.Str('x'), DataVersion: N.I(3839) }) }))));
// A region with one chunk, stored as told.
const region = (type, z) => {
  const out = Buffer.alloc(8192 + Math.ceil((z.length + 5) / 4096) * 4096);
  out.writeUInt32BE((2 << 8) | Math.ceil((z.length + 5) / 4096), 0); out.writeUInt32BE(z.length + 1, 8192); out[8196] = type; Buffer.from(z).copy(out, 8197);
  return out;
};
const chunk = Buffer.from(N.write('', N.C({ xPos: N.I(0), zPos: N.I(0) })));
const open = async (r, more = []) => { const w = await PSE.javaworld.open({ files: [file('level.dat', level), file('region/r.0.0.mca', r), ...more] }); return [(await w.chunks(w.list(0)[0])).length, w.damaged.size]; };

test('a damaged length neither loops nor fills the memory', async () => {
  const loop = Buffer.concat([Buffer.from([10, 0, 0, 7, 0, 1, 0x61, 0xff, 0xff, 0xff, 0xf8]), Buffer.alloc(4)]);
  assert.deepEqual(await open(region(3, loop)), [0, 1]);
  await assert.rejects(PSE.javaworld.open({ files: [file('level.dat', zlib.gzipSync(loop)), file('region/r.0.0.mca', region(3, chunk))] }), /damaged/);
  for (const t of [9, 11, 12]) assert.deepEqual(await open(region(3, Buffer.concat([Buffer.from([10, 0, 0, t, 0, 1, 0x61, ...(t === 9 ? [1] : []), 0x7f, 0xff, 0xff, 0xf0]), Buffer.alloc(9)]))), [0, 1], 'tag ' + t);
  const h = Buffer.alloc(21); h.write('LZ4Block'); h[8] = 0x25; h.writeInt32LE(1 << 25, 13);
  assert.deepEqual(await open(region(4, Buffer.concat(Array(60).fill(h)))), [0, 1]);
});
test('a chunk of over 1 MB is read from its own file', async () => {
  const r = region(2 | 128, Buffer.alloc(0));
  assert.deepEqual(await open(r, [file('region/c.0.0.mcc', zlib.deflateSync(chunk))]), [1, 0]);
  assert.deepEqual(await open(r), [0, 1]);
});
test('signs of 1.13, cauldrons, mushrooms, smooth stone and bamboo mosaic keep how they are placed', () => {
  const sides = (up, down, n, s, e, w) => ({ up: !!up + '', down: !!down + '', north: !!n + '', south: !!s + '', east: !!e + '', west: !!w + '' });
  assert.deepEqual(look('sign', { rotation: '5' }), [63, 5]); assert.deepEqual(look('wall_sign', { facing: 'west' }), look('oak_wall_sign', { facing: 'west' }));
  assert.deepEqual(look('cauldron', { level: '3' }), [118, 3]); assert.deepEqual(look('cauldron'), [118, 0]);
  assert.deepEqual(look('red_mushroom_block', sides(1, 1, 1, 1, 1, 1)), [100, 14]); assert.deepEqual(look('red_mushroom_block', sides(0, 0, 1, 0, 0, 1)), [100, 1]); assert.deepEqual(look('red_mushroom_block', sides(1, 0, 0, 0, 0, 0)), [100, 5]);
  assert.deepEqual(look('red_mushroom_block', sides(0, 0, 0, 0, 0, 0)), [100, 0]);
  assert.deepEqual(look('mushroom_stem', sides(1, 1, 1, 1, 1, 1)), [99, 15]); assert.deepEqual(look('mushroom_stem', sides(0, 0, 1, 1, 1, 1)), [99, 10]);
  assert.deepEqual(look('smooth_stone_slab', { type: 'double' }), [43, 0]); assert.deepEqual(look('smooth_stone'), [43, 8]);
  assert.deepEqual(look('bamboo_mosaic_stairs', { facing: 'south', half: 'top' }), look('bamboo_stairs', { facing: 'south', half: 'top' }));
  assert.deepEqual(look('bamboo_mosaic_slab', { type: 'top' }), look('bamboo_slab', { type: 'top' })); assert.deepEqual(look('bamboo_mosaic_slab', { type: 'double' }), look('bamboo_slab', { type: 'double' }));
});
test('a spawner of a mob the older version lacks makes the nearest one, or is told', () => {
  const at = (mob, v) => { const lost = new Map(), t = PSE.items.javaTile(N.C({ id: N.Str('minecraft:mob_spawner'), x: N.I(0), y: N.I(0), z: N.I(0), SpawnData: N.C({ id: N.Str('minecraft:' + mob) }) }), v, new Uint16Array(65536), lost); return [t?.v.EntityId?.v || null, [...lost]]; };
  assert.deepEqual(at('husk', '1.8'), ['Zombie', []]); assert.deepEqual(at('stray', '1.8'), ['Skeleton', []]); assert.deepEqual(at('creeper', '1.8'), ['Creeper', []]);
  assert.deepEqual(at('shulker', '1.8'), [null, [['mob_spawner', 1]]]);
});
test('walls and flowers from after 1.12 become the kind that version has', async () => {
  const L = PSE.legacychunk, blocks = new Uint16Array(65536); blocks[0] = 139 << 4 | 6; blocks[1] = 139 << 4 | 1; blocks[2] = 38 << 4 | 9; blocks[3] = 38 << 4 | 8;
  const lit = L.light(blocks), raw = L.encode({ x: 0, z: 0, blocks, sky: lit.sky, light: lit.light, heights: L.heights(blocks), biomes: new Uint8Array(256), tiles: [] });
  const files = await PSE.javawrite.build({ chunks: { 0: [{ x: 0, z: 0, raw }] }, name: 'x' }), w = await PSE.javaworld.open({ files: files.map(f => ({ path: f.name, size: f.bytes.length, read: async () => f.bytes })) });
  const [c] = await w.chunks(w.list(0)[0]), s = (c.tag.Level || c.tag).Sections[0];
  assert.deepEqual([...s.Blocks.slice(0, 4)], [139, 139, 38, 38]); assert.deepEqual([...s.Data.slice(0, 2)], [0x10, 0x80]);
});
