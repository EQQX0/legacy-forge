// Block files with a part that cannot be read: a chunk is kept as it is, and a file that was cut off is refused.
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path'), z = require('zlib');
require('./helpers');
for (const f of ['legacychunk', 'mesh', 'terrain']) require(`../src/${f}.js`);
const T = PSE.terrain, dir = path.join(__dirname, 'fixtures', 'regions');
const region = () => { const name = fs.readdirSync(dir)[0]; return { name, bytes: new Uint8Array(fs.readFileSync(path.join(dir, name))) }; };
const places = b => { const d = new DataView(b.buffer, b.byteOffset), out = []; for (let e = 0; e < 1024; e++) { const v = d.getUint32(e * 4, true); if (v) out.push([e, (v >>> 8) * 4096, d.getUint32((v >>> 8) * 4096, true) & 0x3fffffff]); } return out; };

test('a chunk that cannot be read stays byte for byte the same when another one is edited', async () => {
  const f = region(), b = T.unpack(f.bytes), [e, p, n] = places(b)[0];
  b.fill(0x55, p + 8, p + 8 + n);
  const w = await T.open([{ name: f.name, bytes: T.pack(b) }]), k = w.rawChunks()[5];
  w.fill(k.dim || 0, [k.x * 16, 100, k.z * 16], [k.x * 16, 100, k.z * 16], 1, 0);
  const [out] = await w.export(), o = T.unpack(out.bytes), [, q, m] = places(o).find(x => x[0] === e);
  assert.equal(m, n);
  assert.deepEqual(o.slice(q, q + 8 + n), b.slice(p, p + 8 + n));
});
test('a block file that was cut off is refused', async () => {
  const f = region();
  for (const part of [.5, .9, .001]) await assert.rejects(async () => T.open([{ name: f.name, bytes: f.bytes.slice(0, Math.max(8, Math.floor(f.bytes.length * part))) }]), /damaged/);
});
