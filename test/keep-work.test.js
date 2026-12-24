const { test } = require('node:test'), assert = require('node:assert'), h = require('./helpers');
test('work is only put on the world it was made on', async () => {
  const s = await PSE.save.open(h.raw);
  s.edit('Rain', a => a.set('level.dat', PSE.world.setLevel(a.get('level.dat'), { raining: 1 })));
  const own = await s.dump();
  assert.equal(await PSE.save.belongs(h.raw, own), true);
  const other = await h.open();
  other.set('level.dat', PSE.players.patch(other.get('level.dat'), v => { (v.Data?.v || v).RandomSeed = PSE.nbt.L(12345n); }));
  assert.equal(await PSE.save.belongs(await other.pack(), own), false);
});
