// An emoji this site once wrote as one piece of four bytes goes out the way the game reads it. Every other byte stays.
const { test } = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const { raw, same } = require('./helpers.js');
for (const f of ['legacychunk', 'javaconvert', 'terrain']) require(`../src/${f}.js`);
const N = PSE.nbt, FOUR = [0xf0, 0x9f, 0x98, 0x80], SIX = [0xed, 0xa0, 0xbd, 0xed, 0xb8, 0x80];
const has = (b, l) => Buffer.from(b).includes(Buffer.from(l));
// NBT as the old site wrote it: the long form made short again, with the length of the text.
const OLD = '\u0001ABCD', olden = b => { const x = Buffer.from(b), i = x.indexOf(OLD, 0, 'utf8'); x.set([...FOUR, 0x21], i); return new Uint8Array(x); }; // five bytes for five: an emoji and "!"
test('only the texts with an old emoji change, by two bytes and their length', () => {
  const b = N.write('root', N.C({ map: { t: 7, v: Uint8Array.from([...FOUR, 1]) }, a: N.List(8, [N.Str('x' + OLD), N.Str('plain')]), n: N.L ? N.L(5n) : N.I(5), z: N.List(10, [N.C({ s: N.Str('é') })]) }));
  const old = Uint8Array.from([...olden(b), 9, 9, 9]), out = N.mend(old);
  assert.equal(out.length, old.length + 2);
  assert.equal(N.read(out).tag.v.a.v[0].v, 'x😀!');
  assert.deepEqual([...N.read(out).tag.v.map.v], [...FOUR, 1], 'bytes that are no text stay');
  assert.deepEqual([...out.slice(-3)], [9, 9, 9], 'what follows stays');
  assert.ok(same(N.mend(out), out)); assert.equal(N.mend(b), b, 'nothing to mend gives the very same bytes');
});
test('a text that has no room for it, and damage, are left alone', () => {
  const full = olden(N.write('', N.C({ a: N.Str(OLD + 'x'.repeat(65530)) })));
  assert.equal(N.mend(full), full);
  const cut = olden(N.write('', N.C({ a: N.Str(OLD) }))).slice(0, 12); assert.equal(N.mend(cut), cut);
});
test('an export mends players, mobs and signs, and touches no other file', async () => {
  const S = await PSE.save.open(raw), a = S.archive, before = new Map(a.names().map(n => [n, a.get(n)])), p = a.names().find(n => /^[PN]_/.test(n));
  const plain = await PSE.archive.open(await S.export());
  for (const [n, b] of before) assert.ok(same(plain.get(n), b), n);
  a.set(p, olden(PSE.players.patch(a.get(p), v => { v.Note = N.Str(OLD); })));
  const c = PSE.entities.read(a.get('entities.dat')); PSE.entities.setHologram(c, null, { pos: [1.5, 70, 1.5], name: OLD }); a.set('entities.dat', olden(PSE.entities.write(c)));
  const here = a.get('entities.dat'), back = await PSE.archive.open(await S.export());
  assert.ok(has(here, FOUR) && same(a.get('entities.dat'), here), 'the open save itself is not changed, so undo still fits');
  for (const n of [p, 'entities.dat']) assert.ok(has(back.get(n), SIX) && !has(back.get(n), FOUR), n);
  assert.ok(PSE.entities.holograms(PSE.entities.read(back.get('entities.dat'))).some(h => h.name === '😀!'));
  for (const [n, b] of before) if (n !== p && n !== 'entities.dat') assert.ok(same(back.get(n), b), n);
});
test('a sign in a block file is mended when that file is written anyway', async () => {
  const L = PSE.legacychunk, blocks = new Uint16Array(65536), liquid = new Uint16Array(65536); blocks.fill(16, 0, 256); blocks[256] = 63 << 4;
  const lit = L.light(blocks, liquid), sign = N.C({ id: N.Str('minecraft:sign'), x: N.I(0), y: N.I(1), z: N.I(0), Text1: N.Str(OLD) });
  const chunk = (x, tiles) => ({ x, z: 0, blocks, liquid, sky: lit.sky, light: lit.light, heights: L.heights(blocks), biomes: new Uint8Array(256), tiles, time: 0n });
  const list = []; for (const [x, tiles] of [[0, [sign]], [1, []]]) { const r = L.encode(chunk(x, tiles)); list.push({ x, z: 0, time: 0, bytes: await PSE.javaconvert.stored(tiles.length ? olden(r) : r) }); }
  const w = await PSE.terrain.open(PSE.javaconvert.regionFiles(0, list));
  assert.equal((await w.export()).length, 0, 'an unchanged file is not written');
  w.fill(0, [20, 5, 5], [20, 5, 5], 1);
  const back = (await PSE.terrain.open(await w.export())).rawChunks().find(c => c.x === 0).raw;
  assert.ok(has(back, SIX) && !has(back, FOUR));
});
