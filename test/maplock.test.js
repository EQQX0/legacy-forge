const test = require('node:test'), assert = require('node:assert');
const h = require('./helpers');
const file = async () => (await h.open()).get((await h.open()).names().find(n => /^data\/map_\d+\.dat$/.test(n)));
const data = b => { const v = PSE.nbt.read(b).tag.v; return (v.data || { v }).v; };
test('locking a map sets the game\'s locked flag, moves its area far away and keeps the picture', async () => {
  const b = await file(), W = PSE.world, out = W.setMapLock(b, true);
  assert.equal(W.mapLocked(b), false);
  assert.equal(W.mapLocked(out), true);
  assert.equal(data(out).locked.v, 1);
  assert.ok(data(out).xCenter.v >= 10000000 && data(out).zCenter.v >= 10000000);
  assert.deepEqual(W.mapColors(out), W.mapColors(b));
});
test('unlocking puts the map back over the area it had', async () => {
  const W = PSE.world;
  let b = PSE.players.patch(await file(), v => { const d = (v.data || { v }).v; d.xCenter = PSE.nbt.I(192); d.zCenter = PSE.nbt.I(-64); });
  b = W.setMapLock(W.setMapLock(W.setMapLock(b, true), true), false);
  assert.deepEqual([data(b).locked.v, data(b).xCenter.v, data(b).zCenter.v], [0, 192, -64]);
});
test('emptying a map wipes the picture and keeps it blank', async () => {
  const W = PSE.world, out = W.emptyMap(await file());
  assert.ok(W.mapColors(out).every(v => v === 0));
  assert.equal(W.mapLocked(out), true);
});
test('a new picture comes locked', async () => {
  const W = PSE.world, out = W.setMapPixels(await file(), new Uint8ClampedArray(128 * 128 * 4).fill(255));
  assert.equal(W.mapLocked(out), true);
});
