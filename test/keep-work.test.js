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
test('work with a conversion in it, which brings another seed, still belongs to its save', async () => {
  const s = await PSE.save.open(h.raw), seed = n => b => PSE.players.patch(b, v => { (v.Data?.v || v).RandomSeed = PSE.nbt.L(n); });
  s.edit('Rain', a => a.set('level.dat', PSE.world.setLevel(a.get('level.dat'), { raining: 1 })));
  s.edit('Converted a world', a => a.set('level.dat', seed(777n)(a.get('level.dat'))));
  const own = await s.dump(), other = await h.open();
  assert.equal(await PSE.save.belongs(h.raw, own), true);
  other.set('level.dat', seed(777n)(other.get('level.dat')));
  assert.equal(await PSE.save.belongs(await other.pack(), own), false);
});
