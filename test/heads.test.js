const { test } = require('node:test');
const assert = require('node:assert');
for (const m of ['nbt', 'mesh', 'schematic']) require('../src/' + m + '.js');
const N = PSE.nbt;
const heads = [0, 1, 2, 3, 4].map(t => [0, 1, 2, 3, 4, 5].map(k => 500 + t * 6 + k));
const tex = { map: { 144: [247, 247, 247] }, skulls: Object.fromEntries(heads.map((h, t) => [t, [h]])) };
const skull = (x, y, z, type, rot = 0) => N.C({ id: N.Str('minecraft:skull'), x: N.I(x), y: N.I(y), z: N.I(z), SkullType: N.B(type), Rot: N.B(rot) });
function build(data, tiles) {
  const s = { w: 3, h: 3, l: 3, blocks: new Uint16Array(27), data: new Uint8Array(27), tiles };
  s.blocks[13] = 144; s.data[13] = data;
  const m = PSE.mesh.build(s, { origin: [0, 0, 0], tex, color: () => [1, 1, 1] });
  const v = new DataView(m.bytes.buffer), out = [];
  for (let i = 0; i < m.count; i++) out.push({ p: [0, 2, 4].map(o => v.getInt16(i * 16 + o, true) - 16), tile: v.getUint16(i * 16 + 6, true), u: m.bytes[i * 16 + 8], v: m.bytes[i * 16 + 9], face: m.bytes[i * 16 + 11] });
  return out;
}
const range = (vs, a) => [Math.min(...vs.map(v => v.p[a])), Math.max(...vs.map(v => v.p[a]))];
test('a head on the floor is a half size cube in the middle of its block', () => {
  const vs = build(1, [skull(1, 1, 1, 3)]);
  assert.deepEqual([0, 1, 2].map(a => range(vs, a)), [[4, 12], [0, 8], [4, 12]]);
});
test('a head on a wall sits against that wall', () => {
  const vs = build(2, [skull(1, 1, 1, 3)]);
  assert.deepEqual([0, 1, 2].map(a => range(vs, a)), [[4, 12], [4, 12], [8, 16]]);
});
test('the kind of head picks its textures, and nothing is soul sand', () => {
  for (let type = 0; type < 5; type++) assert.deepEqual([...new Set(build(1, [skull(1, 1, 1, type)]).map(v => v.tile))].sort(), heads[type]);
});
// Which way the textured front of something points, as a compass direction.
function facing(vs, tile) {
  const f = vs.filter(v => v.tile === tile), mean = (list, a) => list.reduce((t, v) => t + v.p[a], 0) / list.length;
  const dx = mean(f, 0) - mean(vs, 0), dz = mean(f, 2) - mean(vs, 2);
  return ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'][Math.round(Math.atan2(dx, -dz) / (Math.PI / 4)) & 7];
}
test('a head on the floor faces the way it was placed, diagonals too', () => {
  for (const [rot, way] of [[0, 'north'], [2, 'north-east'], [4, 'east'], [8, 'south'], [12, 'west']]) assert.equal(facing(build(1, [skull(1, 1, 1, 3, rot)]), 521), way, 'rot ' + rot);
});
test('a head on a wall faces away from the wall', () => {
  for (const [d, way] of [[2, 'north'], [3, 'south'], [4, 'west'], [5, 'east']]) assert.equal(facing(build(d, [skull(1, 1, 1, 3)]), 521), way, 'data ' + d);
});
function sign(id, data, text = ['Top 1', 'Mzurah', '', ''], seen = []) {
  const tiles = text && [N.C({ id: N.Str('minecraft:sign'), x: N.I(1), y: N.I(1), z: N.I(1), ...Object.fromEntries(text.map((t, i) => ['Text' + (i + 1), N.Str(t)])) })];
  const s = { w: 3, h: 3, l: 3, blocks: new Uint16Array(27), data: new Uint8Array(27), tiles };
  s.blocks[13] = id; s.data[13] = data;
  const m = PSE.mesh.build(s, { origin: [0, 0, 0], tex: { map: { 63: [15, 15, 15], 68: [15, 15, 15] } }, color: () => [1, 1, 1], sign: lines => { seen.push(lines); return 5; } });
  const v = new DataView(m.bytes.buffer), out = [];
  for (let i = 0; i < m.count; i++) out.push({ p: [0, 2, 4].map(o => v.getInt16(i * 16 + o, true) - 16), tile: v.getUint16(i * 16 + 6, true) });
  return out;
}
test('a standing sign shows its writing on the side it was placed facing', () => {
  for (const [d, way] of [[0, 'south'], [2, 'south-west'], [4, 'west'], [8, 'north'], [12, 'east'], [14, 'south-east']]) assert.equal(facing(sign(63, d), 32773), way, 'data ' + d);
});
test('a wall sign shows its writing facing away from its wall', () => {
  for (const [d, way] of [[2, 'north'], [3, 'south'], [4, 'west'], [5, 'east']]) assert.equal(facing(sign(68, d), 32773), way, 'data ' + d);
});
test('the four saved lines of a sign are what gets written', () => {
  const seen = [];
  sign(68, 3, ['\u00a74Top 4', '{"text":"EQQX2"}', '', 'x'], seen);
  assert.deepEqual(seen, [['\u00a74Top 4', 'EQQX2', '', 'x']]);
});
test('a blank sign is a plain board', () => {
  for (const text of [['', '', '', ''], null]) assert.deepEqual([...new Set(sign(68, 3, text).map(v => v.tile))], [15]);
});
const fly = (yaw, keys, speed = 10) => { const c = { x: 0, y: 50, z: 0, yaw }; PSE.mesh.fly(c, new Set(keys), 1, speed); return [c.x, c.y, c.z].map(n => Math.round(n) + 0); };
test('W flies the way you look, S back, A and D to the sides', () => {
  assert.deepEqual(fly(0, ['KeyW']), [0, 50, -10]);
  assert.deepEqual(fly(0, ['KeyS']), [0, 50, 10]);
  assert.deepEqual(fly(0, ['KeyA']), [-10, 50, 0]);
  assert.deepEqual(fly(0, ['KeyD']), [10, 50, 0]);
  assert.deepEqual(fly(Math.PI / 2, ['KeyW']), [10, 50, 0]);
});
test('running goes to where the camera looks, ahead without a key for it', () => {
  const run = (pitch, keys) => { const c = { x: 0, y: 50, z: 0, yaw: 0, pitch }; PSE.mesh.fly(c, new Set(keys), 1, 10, true); return [c.x, c.y, c.z].map(n => Math.round(n) + 0); };
  assert.deepEqual(run(0, []), [0, 50, -10]);
  assert.deepEqual(run(Math.PI / 2, []), [0, 40, 0], 'looking straight down');
  assert.deepEqual(run(-Math.PI / 6, ['KeyW']), [0, 55, -9], 'looking up');
  assert.deepEqual(run(-Math.PI / 6, ['KeyS']), [0, 45, 9]);
  assert.deepEqual(run(.5, ['KeyD']), [10, 50, 0], 'to the side it stays level');
});
test('Space flies up and Shift flies down, and no key means no movement', () => {
  assert.deepEqual(fly(0, ['Space']), [0, 60, 0]);
  assert.deepEqual(fly(0, ['ShiftLeft']), [0, 40, 0]);
  assert.deepEqual(fly(0, []), [0, 50, 0]);
});
test('the whole face texture is stretched over the small cube', () => {
  const f = build(1, [skull(1, 1, 1, 3)]).filter(v => v.tile === 521);
  assert.deepEqual([Math.min(...f.map(v => v.u)), Math.max(...f.map(v => v.u)), Math.min(...f.map(v => v.v)), Math.max(...f.map(v => v.v))], [0, 16, 0, 16]);
});
test('a head with no saved kind still draws as a head', () => {
  assert.deepEqual([...new Set(build(1, undefined).map(v => v.tile))].sort(), heads[0]);
});
test('a building passes its heads on to the 3D view', () => {
  const s = { w: 2, h: 1, l: 2, blocks: Uint16Array.from([144, 0, 0, 0]), data: Uint8Array.from([1, 0, 0, 0]), tiles: [skull(0, 0, 0, 4)] };
  const t = PSE.schematic.asWorld(s).copy(0, [-1, 0, -1], [2, 2, 2]).tiles;
  assert.deepEqual(t.map(t => [t.v.x.v, t.v.y.v, t.v.z.v, t.v.SkullType.v]), [[1, 1, 1, 4]]);
});
