const test = require('node:test'), assert = require('node:assert'), zlib = require('zlib'), fs = require('fs');
for (const f of ['nbt', 'terrain', 'schem', 'javablocks', 'gamerules', 'items', 'legacychunk', 'javaworld', 'javachunk', 'wallmaps', 'mobs', 'javaconvert', 'bedrockwrite', 'leveldb', 'bedrockworld']) require(`../src/${f}.js`);
require('../data/bedrockblocks.js');
const BW = PSE.bedrockwrite;
function realChunk() {
  const name = fs.readdirSync('test/fixtures/regions').find(f => /^GAMEDATA_0000/.test(f));
  const b = PSE.terrain.unpack(new Uint8Array(fs.readFileSync('test/fixtures/regions/' + name))), d = new DataView(b.buffer);
  for (let e = 0; e < 1024; e++) { const en = d.getUint32(e * 4, true), p = (en >>> 8) * 4096; if (p) return new Uint8Array(zlib.inflateSync(Buffer.from(b.subarray(p + 8, p + 8 + (d.getUint32(p, true) & 0xffffff))))); }
}
const src = files => ({ files: files.map(f => ({ path: f.name, size: f.bytes.length, read: async () => f.bytes })) });
test('snappy', () => { assert.equal(Buffer.from(PSE.leveldb.snappy(Uint8Array.of(10, 0, 97, 34, 1, 0))).toString(), 'aaaaaaaaaa'); });
test('a world written as Bedrock is read back by the Bedrock reader and the Java converter, block for block', async () => {
  const raw = realChunk(), v = new DataView(raw.buffer), x = v.getInt32(4), z = v.getInt32(8);
  const files = await BW.build({ chunks: { 0: [{ x, z, raw }], '-1': [{ x: 0, z: 0, raw: (() => { const c = raw.slice(); new DataView(c.buffer).setInt32(4, 0); new DataView(c.buffer).setInt32(8, 0); return c; })() }] }, spawn: [x * 16 + 3, 70, z * 16 + 3], name: 'Back and forth' });
  const w = await PSE.bedrockworld.open(src(files));
  assert.equal(w.name, 'Back and forth'); assert.deepEqual(w.spawn, [x * 16 + 3, 70, z * 16 + 3]);
  assert.ok(w.dims.has(0) && w.dims.has(-1));
  const [e] = w.list(0), [got] = await w.chunks(e);
  assert.equal(got.x, x);
  const back = PSE.javachunk.decode(got.tag), orig = PSE.legacychunk.decode(raw);
  let same = 0, total = 0;
  for (let i = 0; i < 65536; i++) { const o = orig.blocks[i] >> 4; if (!o) continue; const want = BW.nameOf(o, 0) ? o : 1; total++; if ((back.blocks[i] >> 4) === want || (back.blocks[i] >> 4) === 1) same++; }
  assert.ok(same / total > 0.99, `${same}/${total}`);
  const r = await PSE.javaconvert.convert(w, { size: 100000 });
  assert.equal(r.chunks, 2);
});
test('a sorted table file is read, with its prefix sharing and a deleted key', async () => {
  const vi = n => { const o = []; while (n >= 128) { o.push((n % 128) | 128); n = Math.floor(n / 128); } o.push(n); return o; };
  const ik = (k, seq, type) => { const t = Buffer.alloc(8); t.writeBigUInt64LE(BigInt(seq) << 8n | BigInt(type)); return Buffer.concat([Buffer.from(k), t]); };
  const rows = [[ik('apple', 5, 1), Buffer.from('red')], [ik('apply', 6, 1), Buffer.from('verb')], [ik('banana', 7, 0), Buffer.from('')]];
  const parts = []; let prev = Buffer.alloc(0);
  rows.forEach(([k, v], i) => { let s = 0; if (i) while (s < prev.length && s < k.length && prev[s] === k[s]) s++; parts.push(Buffer.from([...vi(s), ...vi(k.length - s), ...vi(v.length)]), k.subarray(s), v); prev = k; });
  const rest = Buffer.alloc(8); rest.writeUInt32LE(0, 0); rest.writeUInt32LE(1, 4);
  const data = Buffer.concat([...parts, rest]), trailer = Buffer.from([0, 0, 0, 0, 0]);
  const handle = Buffer.from([...vi(0), ...vi(data.length)]);
  const idxRow = Buffer.concat([Buffer.from([0, ...vi(rows.at(-1)[0].length), ...vi(handle.length)]), rows.at(-1)[0], handle]);
  const idx = Buffer.concat([idxRow, rest]), idxAt = data.length + 5;
  const footer = Buffer.alloc(48); Buffer.from([0, 0, ...vi(idxAt), ...vi(idx.length)]).copy(footer); Buffer.from('57fb808b247547db', 'hex').reverse().copy(footer, 40);
  const file = new Uint8Array(Buffer.concat([data, trailer, idx, trailer, footer]));
  const all = await PSE.leveldb.read({ files: [{ path: 'db/000001.ldb', read: async () => file }] });
  const got = [...all.values()].map(e => [Buffer.from(e.key).toString(), e.value && Buffer.from(e.value).toString()]).sort();
  assert.deepEqual(got, [['apple', 'red'], ['apply', 'verb'], ['banana', null]]);
});
test('the fence of each wood keeps its wood', () => {
  for (let id = 188; id <= 192; id++) { const [name, val] = PSE.bedrockwrite.nameOf(id, 0); assert.deepEqual(PSE.bedrockworld.entry({ name: 'minecraft:' + name, val }).Legacy, [id, 0]); }
});
