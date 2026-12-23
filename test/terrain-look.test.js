// The ground seen from above, checked against a plain block by block search.
const { test } = require('node:test');
const assert = require('node:assert'), fs = require('fs'), path = require('path');
require('../src/nbt.js');
require('../src/terrain.js');
const dir = path.join(__dirname, 'fixtures', 'regions');
const open = () => PSE.terrain.open(fs.readdirSync(dir).map(name => ({ name, bytes: new Uint8Array(fs.readFileSync(path.join(dir, name))) })));
// Stairs, water, glass and a plant in a few places, on top of the fixture's ground.
function build(w) {
  w.fill(0, [0, 30, 0], [40, 30, 40], 9, 0);
  w.fill(0, [0, 20, 0], [40, 29, 40], 9, 0);
  w.fill(0, [5, 31, 5], [25, 31, 9], 20, 0);
  w.fill(0, [-20, 40, -3], [-2, 41, 3], 53, 5);
  w.fill(0, [-9, 200, -9], [-9, 255, -9], 35, 14);
  w.fill(0, [17, 31, 20], [30, 31, 30], 31, 1);
}
const hides = id => ![8, 9, 20, 31].includes(id);
test('the top block, the water under it and the ground under that are the ones a plain search finds', async () => {
  const w = await open();
  build(w);
  let wet = 0, checked = 0;
  for (const c of w.columns(0, hides)) {
    if (Math.abs(c.x) > 3 || Math.abs(c.z) > 3) continue;
    for (let i = 0; i < 256; i++) {
      const x = c.x * 16 + (i & 15), z = c.z * 16 + (i >> 4);
      let y = 255;
      while (y >= 0 && !w.get(0, x, y, z).id) y--;
      const top = y < 0 ? { id: 0, data: 0 } : w.get(0, x, y, z);
      assert.deepEqual([c.tops[i], c.ids[i], c.datas[i]], [y, top.id, top.data], `top at ${x},${z}`);
      let water = -1, bed = -1;
      if (y >= 0 && !hides(top.id)) for (; y >= 0; y--) {
        const { id } = w.get(0, x, y, z);
        if (id === 8 || id === 9) { if (water < 0) water = y; } else if (id && hides(id)) { bed = y; break; }
      }
      assert.deepEqual([c.water[i], c.at[i]], [water, bed], `under ${x},${z}`);
      if (bed >= 0) { const b = w.get(0, x, bed, z); assert.equal(c.beds[i], b.id * 16 + b.data); }
      if (water >= 0) wet++;
      checked++;
    }
  }
  assert.ok(checked > 10000 && wet > 1000, `${checked} columns, ${wet} wet`);
});
test('an edit shows in what is under the surface, and undo takes it away', async () => {
  const w = await open();
  const column = () => { for (const c of w.columns(0, hides)) if (!c.x && !c.z) return [c.tops[0], c.water[0], c.at[0]]; };
  const before = column();
  w.fill(0, [0, 90, 0], [0, 92, 0], 9, 0);
  assert.deepEqual(column(), [92, 92, before[0]]);
  w.undo();
  assert.deepEqual(column(), before);
});
