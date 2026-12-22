// Worlds from Java 26: blocks as bare names or { id, properties }, the spawn in one place, the seed in a file of its own.
const test = require('node:test'), assert = require('node:assert'), zlib = require('node:zlib');
for (const f of ['nbt', 'terrain', 'schem', 'javablocks', 'items', 'legacychunk', 'javaworld', 'javachunk']) require(`../src/${f}.js`);
const N = PSE.nbt, IA = v => ({ t: 11, v: Int32Array.from(v) }), LA = v => ({ t: 12, v: BigInt64Array.from(v) });
const raw = tag => Buffer.from(N.write('', tag)), file = (path, bytes) => ({ path: 'W/' + path, size: bytes.length, read: async () => new Uint8Array(bytes) });
// A list of mixed things holds compounds, with the plain ones wrapped under an empty name.
const wrapped = s => N.C({ '': N.Str(s) }), full = (id, p) => N.C({ id: N.Str(id), properties: N.C(Object.fromEntries(Object.entries(p).map(([k, v]) => [k, N.Str(v)]))) });
function region(chunk) {
  const z = zlib.deflateSync(raw(chunk)), out = Buffer.alloc(8192 + Math.ceil((z.length + 5) / 4096) * 4096);
  out.writeUInt32BE((2 << 8) | Math.ceil((z.length + 5) / 4096), 0); out.writeUInt32BE(z.length + 1, 8192); out[8196] = 2; z.copy(out, 8197);
  return out;
}
const section = (Y, palette, data) => N.C({ Y: N.B(Y), block_states: N.C({ palette, ...(data ? { data } : {}) }), biomes: N.C({ palette: N.List(8, [N.Str('minecraft:plains')]) }) });

test('a Java 26 world is read with its blocks, spawn and seed', async () => {
  // Four bits a block, sixteen to a long: the first three blocks are 0, 1, 2, the rest 0.
  const longs = new Array(256).fill(0n); longs[0] = 0x210n;
  const chunk = N.C({ DataVersion: N.I(5023), xPos: N.I(0), zPos: N.I(0), yPos: N.I(0), Status: N.Str('minecraft:full'), block_entities: N.List(10, []), sections: N.List(10, [
    section(0, N.List(8, [N.Str('minecraft:stone')])),
    section(1, N.List(10, [wrapped('minecraft:air'), wrapped('minecraft:diamond_block'), full('minecraft:oak_log', { axis: 'x' })]), LA(longs)),
  ]) });
  const level = N.C({ Data: N.C({ DataVersion: N.I(5023), LevelName: N.Str('New'), spawn: N.C({ pos: IA([40, 71, -9]), dimension: N.Str('minecraft:overworld') }), Version: N.C({ Name: N.Str('26.3') }) }) });
  const w = await PSE.javaworld.open({ files: [file('level.dat', zlib.gzipSync(raw(level))), file('data/minecraft/world_gen_settings.dat', zlib.gzipSync(raw(N.C({ data: N.C({ seed: N.L(-811749799194066945n) }) })))), file('dimensions/minecraft/overworld/region/r.0.0.mca', region(chunk))] });
  assert.deepEqual([w.spawn, w.seed, w.version], [[40, 71, -9], '-811749799194066945', '26.3']);
  const [{ tag }] = await w.chunks(w.list(0)[0]), c = PSE.javachunk.decode(tag, { dim: 0, minY: 0 });
  assert.deepEqual([c.blocks[0], c.blocks[4096], c.blocks[4097], c.blocks[4098], c.unknown.size ?? c.unknown.length], [1 << 4, 0, 57 << 4, (17 << 4) | 4, 0]);
});
