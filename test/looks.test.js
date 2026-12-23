// How blocks look in the 3D view: biome colors, liquid surfaces.
const { test } = require('node:test');
const assert = require('node:assert');
for (const f of ['biomes', 'mesh', 'lod', 'meshjobs']) require(`../src/${f}.js`);
require('../data/blocktex.js');
const M = globalThis.PSE.mesh;
const tex = { map: { 1: [5, 6, 7], 2: [8, 9, 3], 9: [28, 28, 28], 11: [29, 29, 29], 79: [236, 236, 236] }, models: globalThis.PSE.blockTextures.models };
const N = 7;
// The corners of every face of a 7x7x7 box of air with blocks dropped in: [x, y, z, id, data].
function faces(blocks, { biome, wet, join = false } = {}) {
  const s = { w: N, h: N, l: N, blocks: new Uint16Array(N ** 3), data: new Uint8Array(N ** 3) };
  for (const [x, y, z, id, d = 0] of blocks) { s.blocks[(y * N + z) * N + x] = id; s.data[(y * N + z) * N + x] = d; }
  if (biome != null) s.biomes = new Uint8Array((N + 4) ** 2).fill(biome);
  if (wet) { s.wet = new Uint8Array(N ** 3); for (const [x, y, z] of wet) s.wet[(y * N + z) * N + x] = 1; }
  const out = M.build(s, { origin: [0, 0, 0], tex, color: () => [9, 9, 9], join });
  const v = new DataView(out.bytes.buffer, out.bytes.byteOffset), f = [];
  for (let i = 0; i < out.count; i += 6) f.push(Array.from({ length: 6 }, (_, k) => {
    const p = (i + k) * 16, b = out.bytes;
    return { pos: [0, 2, 4].map(o => v.getInt16(p + o, true) / 16), tile: v.getUint16(p + 6, true), face: b[p + 11] & 7, flags: b[p + 11] & 24, rgb: [b[p + 12], b[p + 13], b[p + 14]], alpha: b[p + 15] };
  }));
  return f;
}
const top = f => Math.max(...f.flat().map(v => v.pos[1]));
// A pond one deep with stone round and under it.
const pond = () => { const out = []; for (let x = 0; x < N; x++) for (let z = 0; z < N; z++) out.push([x, 1, z, 1], [x, 2, z, x > 1 && x < 5 && z > 1 && z < 5 ? 9 : 1]); return out; };

test('grass takes its biome color on top and sides, and keeps its bottom; the plains change nothing', () => {
  const desert = faces([[3, 3, 3, 2]], { biome: 2 });
  for (const f of desert) { assert.equal(f[0].flags, f[0].face === 5 ? 0 : 8); if (f[0].face !== 5) assert.ok(f[0].rgb[0] > 64, 'redder than the plains'); }
  for (const biome of [1, null]) for (const f of faces([[3, 3, 3, 2]], { biome })) assert.deepEqual([f[0].flags, f[0].rgb], [0, [255, 255, 255]]);
});
test('columns without a known biome take no part in the mix', () => {
  assert.equal(M.blend(x => (x < 0 ? 255 : 1), 1, 0, 0), M.PLAIN);
  assert.equal(M.blend(() => 255, 1, 0, 0), M.PLAIN);
  const half = M.blend(x => (x < 0 ? 2 : 1), 1, 0, 0) & 255;
  assert.ok(half > 64 && half < (M.blend(() => 2, 1, 0, 0) & 255), 'between the two at a border');
});
test('still water stands a little below its block, is see-through, and the bed under it is drawn', () => {
  const f = faces(pond()), water = f.filter(q => q[0].flags & 16), up = water.filter(q => q[0].face === 0);
  assert.equal(top(up), 2 + 14 / 16);
  assert.ok(up.every(q => q[0].alpha > 1 && q[0].alpha < 255));
  const bed = f.filter(q => !(q[0].flags & 16) && q[0].face === 0 && q.every(v => v.pos[1] === 2 && v.pos[0] >= 2 && v.pos[0] <= 5 && v.pos[2] >= 2 && v.pos[2] <= 5));
  assert.equal(bed.length, 9);
});
test('a flowing level is lower the further it has run, and falling water fills its block', () => {
  assert.ok(top(faces([[3, 3, 3, 8, 2]])) > top(faces([[3, 3, 3, 8, 6]])));
  assert.equal(top(faces([[3, 2, 3, 8, 8], [3, 3, 3, 9]]).filter(q => q.every(v => v.pos[1] <= 3))), 3);
});
test('a flat stretch of water joins into one face on top and one underneath', () => {
  const f = faces(pond(), { join: true }).filter(q => q[0].flags & 16);
  assert.equal(f.length, 2);
});
test('a waterlogged block and kelp leave no pocket of water faces around them', () => {
  const sea = [];
  for (let x = 0; x < N; x++) for (let z = 0; z < N; z++) for (let y = 0; y < 5; y++) sea.push([x, y, z, 9]);
  for (const [id, wet] of [[258, []], [270, []], [44, [[3, 2, 3]]]]) {
    const inside = faces([...sea, [3, 2, 3, id]], { wet }).filter(q => q[0].flags & 16 && q.some(v => v.pos[1] > 0 && v.pos[1] < 4));
    assert.equal(inside.length, 0, 'block ' + id);
  }
});
test('lava stands low too and hides nothing above its surface', () => {
  const f = faces([[3, 3, 3, 11], [4, 3, 3, 1], [2, 3, 3, 1], [3, 3, 4, 1], [3, 3, 2, 1]]);
  assert.equal(f.filter(q => q[0].tile === 6 && q[0].face === 2 && q.every(v => v.pos[0] === 4)).length, 1, 'stone beside lava keeps its side');
  const up = top(f.filter(q => q[0].tile === 29));
  assert.ok(up > 3.7 && up < 3.9, 'below the top of its block: ' + up);
});
test('ice is drawn with the glass, so what is behind it shows', () => assert.ok(faces([[3, 3, 3, 79]]).every(q => q[0].alpha > 1)));
test('the flat and far pictures take the same colors as the near ones', () => {
  const near = faces([[3, 3, 3, 2]], { biome: 2 }).find(q => q[0].face === 0)[0].rgb;
  const color = () => [100, 100, 100];
  const far = PSE.lod.ground({ x0: 0, z0: 0, size: 2, heightAt: () => 3, idAt: () => 2, biomeAt: () => 2, color }), flat = new Uint8Array(N ** 3);
  flat[(3 * N + 3) * N + 3] = 2;
  const mid = PSE.lod.blocks({ w: N, h: N, l: N, blocks: Uint16Array.from(flat), data: new Uint8Array(N ** 3), biomes: new Uint8Array((N + 4) ** 2).fill(2) }, { origin: [0, 0, 0], color });
  const want = near.map(v => Math.min(255, Math.round(100 * v / 64)));
  assert.deepEqual([...far.bytes.subarray(12, 15)], want);
  assert.deepEqual([...mid.bytes.subarray(12, 15)], want);
});
test('a chunk gets the biomes of the chunks around it, and none when all of it is plains', () => {
  const world = (of) => ({ copy: (d, a, b) => ({ w: b[0] - a[0] + 1, h: b[1] - a[1] + 1, l: b[2] - a[2] + 1, blocks: new Uint16Array((b[0] - a[0] + 1) * (b[1] - a[1] + 1) * (b[2] - a[2] + 1)), data: new Uint8Array(1) }),
    biomes: (d, x, z) => new Uint8Array(256).fill(of(x, z)) });
  const c = { x: 0, z: 0, tops: [1] };
  assert.equal(PSE.meshJobs.snapshot(world(() => 1), 0, c, () => 0).s.biomes, null);
  const b = PSE.meshJobs.snapshot(world((x) => (x < 0 ? 6 : 1)), 0, c, () => 0).s.biomes;
  assert.deepEqual([b.length, b[0], b[3]], [22 * 22, 6, 1]);
});
// Every side of a whole block that touches anything it can be seen through has to be covered, whatever stands there.
test('no face of a whole block next to something see-through is ever left out', () => {
  const n = 18, all = { map: {}, models: tex.models };
  for (let id = 1; id < 365; id++) all.map[id] = [1, 1, 1];
  const whole = [1, 2, 5, 17, 18, 20, 24, 41, 79, 95, 98, 161, 170], others = [0, 0, 0, 6, 8, 9, 10, 11, 26, 30, 44, 50, 53, 54, 55, 64, 65, 66, 69, 78, 81, 85, 90, 92, 96, 101, 102, 106, 107, 117, 118, 120, 122, 127, 131, 139, 140, 144, 145, 151, 154, 171, 176, 198, 199, 256, 258, 270, 271, 279, 319, 320, 348, 349, 351, 354, 359, 360, 361];
  let seed = 5;
  const rand = k => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296 * k) | 0;
  const STEP = [[0, 1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, -1, 0]];
  for (let round = 0; round < 6; round++) {
    const s = { w: n, h: n, l: n, blocks: new Uint16Array(n ** 3), data: new Uint8Array(n ** 3) };
    for (let i = 0; i < s.blocks.length; i++) { s.blocks[i] = rand(2) ? whole[rand(whole.length)] : others[rand(others.length)]; s.data[i] = rand(16); }
    const out = M.build(s, { origin: [0, 0, 0], tex: all, color: () => [9, 9, 9] });
    const v = new DataView(out.bytes.buffer, out.bytes.byteOffset), covered = new Set();
    for (let i = 0; i < out.count; i += 6) {
      const q = [0, 1, 2, 3, 4, 5].map(k => [0, 2, 4].map(o => v.getInt16((i + k) * 16 + o, true))), face = out.bytes[i * 16 + 11] & 7;
      const axis = [1, 0, 0, 2, 2, 1][face];
      if (face > 5 || q.some(p => p[axis] !== q[0][axis] || q[0][axis] % 16)) continue;
      const [a, b] = [0, 1, 2].filter(k => k !== axis), lo = k => Math.min(...q.map(p => p[k])), hi = k => Math.max(...q.map(p => p[k]));
      // Only squares the face covers whole.
      for (let x = Math.ceil(lo(a) / 16); x * 16 + 16 <= hi(a); x++) for (let y = Math.ceil(lo(b) / 16); y * 16 + 16 <= hi(b); y++) covered.add([face, q[0][axis] / 16, x, y].join());
    }
    let wanted = 0;
    for (let y = 0; y < n; y++) for (let z = 1; z < n - 1; z++) for (let x = 1; x < n - 1; x++) {
      const id = s.blocks[(y * n + z) * n + x];
      if (!whole.includes(id)) continue;
      STEP.forEach(([dx, dy, dz], face) => {
        const ox = x + dx, oy = y + dy, oz = z + dz, other = oy < 0 || oy >= n ? 0 : s.blocks[(oy * n + oz) * n + ox];
        // Lava hides what it lies on, and, when more lies on it, what is beside it: its surface only is sunk.
        if (M.opaque[other] || other === id || (M.liquid[other] === 2 && (face === 0 || [10, 11].includes(oy + 1 < n ? s.blocks[((oy + 1) * n + oz) * n + ox] : 0)))) return;
        const at = [x, y, z], axis = [1, 0, 0, 2, 2, 1][face], [a, b] = [0, 1, 2].filter(k => k !== axis);
        wanted++;
        assert.ok(covered.has([face, at[axis] + (STEP[face][axis] > 0 ? 1 : 0), at[a], at[b]].join()), `block ${id} at ${at} face ${face} next to ${other}`);
      });
    }
    assert.ok(wanted > 4000);
  }
});
// The picture corners of a block on its own, without the sides it takes from nowhere.
const shape = (id, d = 0, more = []) => faces([[3, 3, 3, id, d], ...more]).flat().map(v => v.pos.map(p => p - 3));
const reach = pts => [0, 1, 2].map(i => [Math.min(...pts.map(p => p[i])), Math.max(...pts.map(p => p[i]))]);
test('blocks with see-through pictures are not solid cubes, so the ground under them stays', () => {
  for (const id of [69, 81, 106, 117, 127, 131, 279, 351, 359, 360, 361]) assert.ok(!M.opaque[id], 'block ' + id);
});
test('vines lie on the sides their data names', () => {
  assert.deepEqual(reach(shape(106, 2))[0], [1 / 16, 1 / 16]);
  assert.deepEqual(reach(shape(106, 4))[2], [1 / 16, 1 / 16]);
});
test('rails turn, climb and curve with their data', () => {
  const along = d => { const f = faces([[3, 3, 3, 66, d]])[0]; return f.every(v => v.pos[0] > 0); };
  assert.ok(along(1));
  assert.deepEqual(reach(shape(66, 2))[1], [1 / 16, 17 / 16]);
  assert.equal(faces([[3, 3, 3, 66, 6]]).length, 2, 'one sheet, seen from both sides');
  assert.deepEqual(reach(shape(27, 8))[1], [1 / 16, 1 / 16], 'a powered rail lies flat');
});
test('chests side by side make one box, and a trapped one does not join a plain one', () => {
  const width = list => { const x = faces(list).flat().map(v => v.pos[0]); return Math.max(...x) - Math.min(...x); };
  assert.equal(width([[2, 3, 3, 54, 3], [3, 3, 3, 54, 3]]), 30 / 16);
  assert.equal(faces([[2, 3, 3, 54, 3], [3, 3, 3, 146, 3]]).flat().filter(v => v.pos[0] === 3).length, 0);
});
test('a hopper turns its spout, cake loses slices, a lever leans the other way when pulled', () => {
  assert.equal(reach(shape(154, 5))[0][1], 1);
  assert.ok(reach(shape(154, 0))[1][0] === 0);
  assert.equal(reach(shape(92, 6))[0][0], 13 / 16);
  assert.ok(reach(shape(69, 3))[1][1] > reach(shape(69, 11))[1][1]);
});
test('a floor lever leans south until pulled, and barriers are not drawn and hide nothing', () => {
  const tip = d => { const p = shape(69, d), top = Math.max(...p.map(v => v[1])); return p.filter(v => v[1] === top)[0][2]; };
  assert.ok(tip(5) > .5 && tip(13) < .5);
  assert.equal(faces([[3, 3, 3, 166]]).length, 0);
  assert.equal(faces([[3, 3, 3, 1], [4, 3, 3, 217]]).length, 6);
});
test('a flower pot shows what is planted in it', () => {
  const s = { w: N, h: N, l: N, blocks: new Uint16Array(N ** 3), data: new Uint8Array(N ** 3) };
  s.blocks[(3 * N + 3) * N + 3] = 140;
  const count = tiles => M.build({ ...s, tiles }, { origin: [0, 0, 0], tex, color: () => [9, 9, 9] }).count;
  const pot = { v: { id: { v: 'FlowerPot' }, x: { v: 3 }, y: { v: 3 }, z: { v: 3 }, Item: { v: 38 }, Data: { v: 0 } } };
  assert.equal(count([pot]) - count([]), 24);
});
test('the copy of a saved chunk marks waterlogged blocks, and the far land knows how deep water is', async () => {
  for (const f of ['nbt', 'terrain', 'legacychunk']) require(`../src/${f}.js`);
  const blocks = new Uint16Array(65536), liquid = new Uint16Array(65536), at = (x, y, z) => (y * 16 + z) * 16 + x;
  // A column of water three deep on stone, and a waterlogged slab beside it.
  blocks[at(1, 0, 1)] = 1 << 4;
  for (let y = 1; y <= 3; y++) blocks[at(1, y, 1)] = 9 << 4;
  blocks[at(5, 1, 1)] = 44 << 4; liquid[at(5, 1, 1)] = 9 << 4;
  const raw = PSE.legacychunk.encode({ x: 0, z: 0, blocks, liquid, sky: new Uint8Array(65536), light: new Uint8Array(65536), heights: new Uint8Array(256), biomes: new Uint8Array(256).fill(6) });
  const z = require('zlib').deflateSync(raw), bytes = new Uint8Array((2 + Math.ceil((z.length + 8) / 4096)) * 4096), v = new DataView(bytes.buffer);
  v.setUint32(0, ((2 << 8) | Math.ceil((z.length + 8) / 4096)) >>> 0, true); v.setUint32(8192, (z.length | 0x40000000) >>> 0, true); v.setUint32(8196, raw.length, true); bytes.set(z, 8200);
  const world = await PSE.terrain.open([{ name: 'GAMEDATA_00000000', bytes: PSE.terrain.pack(bytes) }]);
  const s = world.copy(0, [0, 0, 0], [15, 4, 15]);
  assert.equal(s.wet[(1 * 16 + 1) * 16 + 5], 1);
  assert.equal(world.copy(0, [0, 0, 0], [3, 4, 3]).wet, undefined);
  assert.equal([...world.surfaces(0)][0].deep[16 + 1], 3);
  assert.deepEqual([...world.biomes(0, 0, 0).subarray(0, 2)], [6, 6]);
  assert.equal(world.preview(0, [-9, -9], [9, 9]).biomes(0, 0, 0)[0], 6);
});
// Blocks drawn from the game's model files.
// Only the model's own faces: the cobblestone around it has no picture here, so it is tile 0.
const own = (id, d = 0, more = []) => faces([[3, 3, 3, id, d], ...more]).filter(f => f[0].tile !== 0).flat().map(v => v.pos.map(p => p - 3));
const floor = [3, 2, 3, 4], roof = [3, 4, 3, 4];
test('every model picture is inside the strip', () => {
  const { count, models } = globalThis.PSE.blockTextures;
  for (const [name, list] of Object.entries(models)) for (const [, sides] of list) for (const f of sides) if (f) assert.ok(f[0] < count, name);
});
test('a lectern desk slopes down toward the way it faces', () => {
  // Data 2 faces north, as the model is drawn: the low edge of the desk is at the north.
  const pts = own(348, 2, [floor]), top = z => Math.max(...pts.filter(p => Math.abs(p[2] - z) < .2 && p[1] > .7).map(p => p[1]));
  assert.ok(top(0) < top(1) || top(1 / 16) < top(15 / 16));
});
test('a bell stands on the floor, hangs from a ceiling, and else reaches to a wall', () => {
  const height = more => reach(own(354, 0, more))[1];
  assert.equal(height([floor])[0], 0);
  assert.equal(height([roof])[1], 1);
  const wall = reach(own(354, 0, [[4, 3, 3, 4]]));
  assert.ok(wall[0][1] === 1 && wall[1][0] > 0);
});
test('a mature stem bends to the fruit beside it, and only to its own kind', () => {
  assert.equal(own(105, 7).length, 0);
  assert.equal(own(105, 7, [[3, 3, 2, 86]]).length, 0);
  assert.equal(own(105, 6, [[3, 3, 2, 103]]).length, 0);
  assert.ok(reach(own(105, 7, [[3, 3, 2, 103]]))[2][0] === 0);
  assert.ok(reach(own(104, 7, [[4, 3, 3, 86]]))[0][1] === 1);
});
test('a coral fan with nothing under it sticks out of the wall beside it', () => {
  const free = reach(own(264, 0, [[2, 3, 3, 4]]).filter(p => p[0] >= 0));
  assert.ok(free[1][0] > .1, 'off the floor');
  assert.ok(reach(own(264, 0, [floor]))[1][1] < .5);
});
test('cauldron water takes the flat water color, and only the water', () => {
  const f = faces([[3, 3, 3, 118, 3]]);
  const wet = f.filter(q => q[0].flags === 24);
  assert.equal(wet.length, 1);
  assert.equal(wet[0][0].face, 0);
});
test('bamboo keeps its leaves for the top of a tall stalk', () => {
  const count = cells => faces(cells).length;
  const one = count([[3, 1, 3, 319, 1]]), three = count([[3, 1, 3, 319, 1], [3, 2, 3, 319, 1], [3, 3, 3, 319, 1]]);
  assert.ok(three > one * 3);
});
test('a sheet a hair inside its block stays off the neighbor face', () => {
  for (const p of own(51, 0, [floor, [3, 3, 2, 4]])) assert.ok(p[2] > -1e-9);
});
test('far land under tall grass and ferns is tinted grass, and flowers stay flowers', () => {
  const at = (id, data) => PSE.lod.columns({ x0: 0, z0: 0, size: 2, heightAt: () => 4, idAt: () => id, dataAt: () => data }).ID[5];
  assert.deepEqual([at(31, 1), at(31, 0), at(175, 10), at(175, 11), at(175, 8), at(175, 12)], [2, 31, 2, 2, 175, 175]);
});
test('the upper half of double tallgrass takes the grass color in the near view', () => {
  tex.map[175] = [1, 1, 1];
  const f = faces([[3, 2, 3, 175, 2], [3, 3, 3, 175, 8]], { biome: 6 });
  assert.equal(new Set(f.map(q => q[0].rgb.join())).size, 1);
  assert.ok(f.every(q => q[0].flags === 8));
});
