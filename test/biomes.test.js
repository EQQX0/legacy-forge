// The biomes of a chunk and the colors they give.
const { test } = require('node:test');
const assert = require('node:assert'), fs = require('fs'), path = require('path');
for (const f of ['nbt', 'terrain', 'legacychunk', 'biomes']) require(`../src/${f}.js`);
const B = PSE.biomes, dir = path.join(__dirname, 'fixtures', 'regions');
test('the biomes read are the ones the full reader finds, in every chunk', async () => {
  const w = await PSE.terrain.open(fs.readdirSync(dir).map(name => ({ name, bytes: new Uint8Array(fs.readFileSync(path.join(dir, name))) })));
  let n = 0;
  for (const { raw } of w.rawChunks()) { assert.deepEqual([...B.read(raw)], [...PSE.legacychunk.decode(raw).biomes]); n++; }
  assert.ok(n > 2700, n + ' chunks');
});
test('a cut-off or damaged chunk has no biomes, and nothing throws', () => {
  for (const n of [0, 10, 78, 79, 200, 900]) assert.equal(B.read(new Uint8Array(n).fill(255)), null);
});
test('the plains change nothing, and a rarer biome looks like the usual one', () => {
  for (const k of [B.GRASS, B.LEAVES, B.WET]) { assert.deepEqual(B.factor(k, 1), [1, 1, 1]); assert.deepEqual(B.factor(k, 21), B.factor(k, 149)); assert.ok(B.factor(k, 255).every(v => v === 1)); }
  assert.ok(B.factor(B.GRASS, 6)[1] < .7 && B.factor(B.GRASS, 2)[0] > 1.2 && B.factor(B.WET, 6)[2] < .5);
});
test('only grass, leaves, vines and water take a color', () => {
  assert.deepEqual([[2, 0], [31, 1], [31, 0], [18, 0], [18, 1], [18, 6], [18, 4], [161, 1], [106, 1], [9, 0], [1, 0], [175, 0], [175, 2]].map(v => B.kind(...v)), [1, 1, 0, 2, 0, 0, 2, 2, 2, 3, 0, 0, 1]);
});
