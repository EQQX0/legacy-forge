// Land far from the middle of the world is drawn where it is. A corner of a mesh is a 16-bit number of sixteenths of a block, which
// reaches 2,048 blocks: past that it came out 4,096 blocks away, on top of other land.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs'), path = require('node:path');
for (const f of [...fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8').matchAll(/src="((?:src|data)\/[^"?]+)/g)]) require(path.join(__dirname, '..', f[1]));
const PSE = globalThis.PSE;

// Every corner of a mesh, in blocks of the world, as the card draws it.
const corners = ({ bytes, base = [0, 0] }) => {
  const p = new Int16Array(bytes.buffer, bytes.byteOffset, bytes.length / 2), out = [];
  for (let i = 0; i < p.length; i += 8) out.push([p[i] / 16 + base[0], p[i + 1] / 16, p[i + 2] / 16 + base[1]]);
  return out;
};
// A small hill of stone and glass, 16 by 16 with a block around it.
const hill = () => {
  const s = { w: 18, h: 12, l: 18, blocks: new Uint16Array(18 * 12 * 18), data: new Uint8Array(18 * 12 * 18), tiles: [] };
  for (let y = 0; y < 12; y++) for (let z = 0; z < 18; z++) for (let x = 0; x < 18; x++) if (y < 3 + (x * z) % 7) s.blocks[(y * 18 + z) * 18 + x] = (x + z) % 5 ? 1 : 20;
  return s;
};
const chunk = (x, z, level) => PSE.meshJobs.run({ s: hill(), origin: [x - 1, 0, z - 1], signs: [], level }).split;
const tile = (x0, z0) => {
  const size = 128, step = 4, at = { x0, z0, size, step }, high = (x, z) => 4 + ((x - x0) * 3 + (z - z0)) % 11;
  return PSE.meshJobs.run({ land: { ...at, ...PSE.lod.columns({ ...at, heightAt: high, idAt: () => 1, dataAt: () => 0 }) } }).split;
};

for (const [name, make] of [['a chunk', (x, z) => chunk(x, z, 0)], ['a chunk of flat blocks', (x, z) => chunk(x, z, 1)], ['a tile of far land', tile]]) {
  test(name + ' is where it should be, however far out', () => {
    const near = make(0, 0);
    // 2032 and -2048 are on the edge of what the numbers hold; the last ones are the ends of the largest worlds.
    for (const [x, z] of [[1024, -1024], [2032, 0], [1920, -2048], [0, -2560], [2544, 2544], [-29952, 29952]]) {
      const far = make(x, z), at = corners(far), was = corners(near);
      assert.equal(at.length, was.length);
      assert.deepEqual(at, was.map(p => [p[0] + x, p[1], p[2] + z]), name + ' at ' + [x, z]);
      assert.deepEqual(far.parts.map(p => [p.dir, p.glass, p.first, p.count, ...p.box]), near.parts.map(({ dir, glass, first, count, box: b }) => [dir, glass, first, count, b[0] + x, b[1], b[2] + z, b[3] + x, b[4], b[5] + z]));
    }
  });
}
