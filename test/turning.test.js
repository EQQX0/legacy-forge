const { test } = require('node:test'), assert = require('node:assert');
for (const m of ['nbt', 'schematic', 'placing']) require('../src/' + m + '.js');
const N = PSE.nbt, F = PSE.schematic, P = PSE.placing;
const one = (id, data, tiles = [], more = {}) => ({ w: 1, h: 1, l: 1, blocks: Uint16Array.of(id), data: Uint8Array.of(data), tiles, ...more });
const right = ([x, y, z]) => [-z, y, x];

test('a block turned once stands as one put down by hand a quarter turn further', () => {
  const sides = [[1, 0, 0], [0, 0, 1], [-1, 0, 0], [0, 0, -1]], tilted = [[.2, 0, -1], [1, 0, .2], [-.2, 0, 1], [-1, 0, -.2]], wrong = [];
  // Doors and beds are put down as two halves. Coral put against a wall is the one kind the site does not turn when it is placed.
  const put = (id, face, look, high) => (P.halves(id, 0, [0, 0, 0], look, () => ({ id: 0, data: 0 })) || [{ data: P.data(id, 0, face, look, high) }])[0].data;
  for (let id = 1; id < 364; id++) for (const face of [...sides, [0, 1, 0], [0, -1, 0]]) for (const look of tilted) for (const high of [.2, .8]) {
    if (id > 265 && id < 269) continue;
    const before = put(id, face, look, high), want = put(id, right(face), right(look), high), got = F.rotate(one(id, before)).data[0];
    if (got !== want) wrong.push(`${id}: ${before} became ${got}, not ${want}`);
  }
  assert.deepEqual([...new Set(wrong)], []);
});
for (const [name, id, before, after] of [['dark prismarine stairs', 293, 7, 4], ['smooth quartz stairs', 331, 0, 2], ['a spruce trapdoor', 274, 8, 11], ['a birch button', 307, 4, 1], ['a birch wall sign', 343, 2, 5],
  ['a stripped log', 296, 4, 8], ['a purpur pillar', 202, 8, 4], ['a head on a wall', 144, 2, 5], ['a head on the ground', 144, 1, 1], ['a barrel', 362, 3, 4], ['a barrel facing up', 362, 1, 1], ['a lit campfire', 361, 7, 4],
  ['a nether portal', 90, 1, 2], ['a mushroom corner', 100, 1, 3], ['a mushroom side', 99, 2, 6], ['a mushroom stem', 99, 10, 10], ['a dead coral fan on a wall', 266, 2, 10], ['a slab', 312, 9, 9]])
  test(`turning right turns ${name}`, () => assert.equal(F.rotate(one(id, before)).data[0], after));
test('a head on the ground looks the other way, and a block in water stays in it', async () => {
  const head = N.C({ id: N.Str('minecraft:skull'), SkullType: N.B(3), Rot: N.B(14), x: N.I(0), y: N.I(0), z: N.I(0) });
  const s = F.rotate(one(144, 1, [head], { wet: Uint8Array.of(1) }));
  assert.deepEqual([s.tiles[0].v.Rot.v, s.wet[0], head.v.Rot.v], [2, 1, 14]);
  const back = await F.read(await F.write({ ...one(85, 0), w: 9, blocks: new Uint16Array(9).fill(85), data: new Uint8Array(9), wet: Uint8Array.of(1, 0, 0, 0, 0, 0, 0, 1, 1) }));
  assert.deepEqual([...back.wet], [1, 0, 0, 0, 0, 0, 0, 1, 1]);
  assert.equal((await F.read(await F.write(one(85, 0)))).wet, undefined);
});
