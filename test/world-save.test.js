const test = require('node:test'), assert = require('node:assert');
const h = require('./helpers');
test('setLevel changes GameType and nothing else', async () => {
  const b = (await h.open()).get('level.dat'), before = PSE.world.readLevel(b);
  assert.equal(before.GameType, 2);
  const after = PSE.world.readLevel(PSE.world.setLevel(b, { GameType: 1 }));
  assert.deepEqual(after, { ...before, GameType: 1 });
});
test('a solid red picture becomes one palette index everywhere', async () => {
  const b = (await h.open()).get('data/map_0.dat'), px = new Uint8ClampedArray(128 * 128 * 4);
  for (let i = 0; i < px.length; i += 4) px.set([255, 0, 0, 255], i);
  const o = PSE.world.setMapPixels(b, px);
  assert.equal(PSE.world.mapColors(o).length, PSE.world.mapColors(b).length); // the file itself grows: locking remembers the old area
  assert.equal(new Set(PSE.world.mapColors(o)).size, 1);
  const back = PSE.world.mapToRgba(o);
  assert.ok(back[0] > 200 && back[1] < 60 && back[2] < 60);
});
test('edit then undo restores the archive byte for byte', async () => {
  const s = await PSE.save.open(h.raw);
  s.edit('Creative mode', a => a.set('level.dat', PSE.world.setLevel(a.get('level.dat'), { GameType: 1 })));
  assert.deepEqual(s.changes(), [{ label: 'Creative mode', files: ['level.dat'] }]);
  s.undo();
  assert.ok(h.same(s.archive.inflated(), h.inflated));
  assert.deepEqual(s.changes(), []);
});
test('an edit that throws leaves nothing half-applied', async () => {
  const s = await PSE.save.open(h.raw);
  assert.throws(() => s.edit('boom', a => { a.set('level.dat', new Uint8Array(3)); throw new Error('nope'); }), /nope/);
  assert.ok(h.same(s.archive.inflated(), h.inflated));
  assert.deepEqual(s.changes(), []);
});
test('a map with a picture is centered far from the play area, so the game cannot draw terrain on it', async () => {
  const b = (await h.open()).get('data/map_0.dat');
  const d = PSE.nbt.read(PSE.world.setMapPixels(b, new Uint8ClampedArray(128 * 128 * 4))).tag.v.data.v;
  assert.ok(Math.abs(d.xCenter.v) >= 10000000 && Math.abs(d.zCenter.v) >= 10000000);
});

test('setting the time of day keeps the day the world is on', () => {
  const at = PSE.world.atTimeOfDay;
  assert.equal(at('50500', 1000), '49000');
  assert.equal(at('500', 13000), '13000');
  assert.equal(at(undefined, 6000), '6000');
});
