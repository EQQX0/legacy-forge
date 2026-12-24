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
// The game reads text the way Java writes it: an emoji is two halves of three bytes each, and never one piece of four.
test('an emoji is written the way the game reads it, and read back from both forms', () => {
  const N = PSE.nbt, bytesOf = s => [...N.write('', N.C({ a: N.Str(s) }))].slice(9, -1);
  assert.deepEqual(bytesOf('😀'), [0xed, 0xa0, 0xbd, 0xed, 0xb8, 0x80]);
  assert.deepEqual(bytesOf('\0'), [0xc0, 0x80]);
  for (const s of ['Pro 😀 sword', 'سيف', '剣', 'é§6’', 'a\0b', '\ufeffx', '\ud83d']) assert.equal(N.read(N.write('', N.C({ a: N.Str(s) }))).tag.v.a.v, s);
  const old = Uint8Array.from([10, 0, 0, 8, 0, 1, 97, 0, 4, 0xf0, 0x9f, 0x98, 0x80, 0]);
  assert.equal(N.read(old).tag.v.a.v, '😀', 'a save from before still opens');
});
test('a text that does not fit is refused instead of ruining the file', () => {
  const N = PSE.nbt, w = n => N.write('', N.C({ a: N.Str('x'.repeat(n)), b: N.I(7) }));
  assert.equal(N.read(w(65535)).tag.v.b.v, 7);
  assert.throws(() => w(65536), /too long/);
});
test('an emoji in a Java world is read whole', () => {
  require('../src/javaworld.js');
  const N = PSE.nbt, r = PSE.javaworld.nbt(N.write('', N.C({ a: N.Str('Pro 😀 sword') })));
  assert.match(JSON.stringify(r, (k, v) => (typeof v === 'bigint' ? String(v) : v)), /Pro 😀 sword/);
});
test('a tag called __proto__ is kept like any other, with all that follows it', () => {
  const N = PSE.nbt, v = Object.create(null);
  for (const [k, x] of [['a', N.I(1)], ['__proto__', N.C({ b: N.I(2) })], ['constructor', N.I(3)], ['z', N.Str('end')]]) Object.defineProperty(v, k, { value: x, enumerable: true });
  const bytes = N.write('', { t: 10, v }), r = N.read(bytes);
  assert.deepEqual(Object.keys(r.tag.v), ['a', '__proto__', 'constructor', 'z']);
  assert.deepEqual([...N.write('', r.tag)], [...bytes]);
  assert.deepEqual([...N.write('', structuredClone(r.tag))], [...bytes]);
});
