const test = require('node:test'), assert = require('node:assert');
const h = require('./helpers');
test('every player file, level.dat and map round-trips byte for byte', async () => {
  const a = await h.open();
  const names = a.names().filter(n => /^[PN]_|^level\.dat$|^data\/map_0\.dat$/.test(n));
  assert.ok(names.length >= 82);
  for (const n of names) {
    const b = a.get(n), r = PSE.nbt.read(b);
    assert.ok(h.same(PSE.nbt.write(r.name, r.tag), b.subarray(0, r.end)), n);
  }
});
test('color codes and non-ASCII text survive', () => {
  const N = PSE.nbt, t = N.C({ Name: N.Str('§4tysm ☺') });
  assert.equal(N.read(N.write('', t)).tag.v.Name.v, '§4tysm ☺');
});
