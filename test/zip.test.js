const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), path = require('path');
require('../src/zip.js');
const Z = globalThis.PSE.zip;
const zip = () => new Uint8Array(fs.readFileSync(path.join(__dirname, 'fixtures', 'decrypted.zip')));

test('the bot zip gives GAMEDATA and all the block files, and nothing else', async () => {
  const s = await Z.openSave(zip());
  assert.equal(s.main.name, 'GAMEDATA');
  assert.equal(s.main.bytes.length, 33377);
  assert.equal(s.blocks.length, 24);
  assert.ok(s.blocks.every(f => /^GAMEDATA_[0-9a-f]{8}$/.test(f.name)));
  assert.equal(s.blocks.find(f => f.name === 'GAMEDATA_00000000').bytes.length, 116305);
});
test('a file that is not a zip is refused', async () => {
  await assert.rejects(Z.openSave(new Uint8Array(500)), /not a zip/i);
});
test('a zip with no GAMEDATA in it is refused', async () => {
  const empty = new Uint8Array(22);
  empty.set([0x50, 0x4b, 5, 6]);
  await assert.rejects(Z.openSave(empty), /no GAMEDATA/i);
});
test('a zip that was cut off is refused', async () => {
  await assert.rejects(Z.openSave(zip().slice(0, 5000)), /not a zip|damaged/i);
});
const pair = (...more) => [{ name: 'a.0_C/GAMEDATA', bytes: new Uint8Array([1, 2, 3, 4, 5, 6]) }, { name: 'a.1_C/GAMEDATA_00000000', bytes: new Uint8Array([4, 0, 0, 0, 9]) }, ...more];
test('one changed byte anywhere in the files of a zip is noticed', async () => {
  const good = zip(), size = good.length;
  for (let n = 1; n < 20; n++) {
    const z = good.slice();
    z[Math.floor(size * n / 21)] ^= 0x41;
    await assert.rejects(Z.openSave(z), /That zip is damaged\. Download it again from the bot\./, 'byte ' + Math.floor(size * n / 21));
  }
});
test('a zip that was opened and kept before is not refused for a checksum, so work on it can go on', async () => {
  const z = Z.make(pair());
  z[z.indexOf(9)] = 8;
  await assert.rejects(Z.openSave(z), /damaged/);
  assert.equal((await Z.openSave(z, { trusted: true })).blocks[0].bytes[4], 8);
});
test('the same file twice in one save is refused by name', async () => {
  await assert.rejects(Z.openSave(Z.make(pair({ name: 'b.1_C/GAMEDATA_00000000', bytes: new Uint8Array(8) }))), /GAMEDATA_00000000 in it twice/);
  await assert.rejects(Z.openSave(Z.make(pair({ name: 'b.0_C/GAMEDATA', bytes: new Uint8Array(8) }))), /more than one world/);
});
test('an empty block file has no chunks and does not stop the save', async () => {
  assert.deepEqual((await Z.openSave(Z.make(pair({ name: 'a.1_C/GAMEDATA_00000001', bytes: new Uint8Array(0) })))).blocks.map(f => f.name), ['GAMEDATA_00000000']);
});
test('a file that unpacks to more than it says, or a zip that says it is huge, is stopped', async () => {
  const zlib = require('zlib'), big = zlib.deflateRawSync(Buffer.alloc(5e6)), z = Z.make([{ name: 'GAMEDATA', bytes: new Uint8Array(big) }]), d = new DataView(z.buffer), c = Buffer.from(z).lastIndexOf('PK\x01\x02');
  d.setUint16(c + 10, 8, true); d.setUint32(c + 24, 100, true);
  await assert.rejects(Z.openSave(z), /damaged/);
  d.setUint32(c + 24, 0xfffffff0, true);
  await assert.rejects(Z.openSave(z), /too big/);
});
test('a damaged zip is refused by the converter too', async () => {
  require('../src/javaworld.js');
  const zip = PSE.zip.make([{ name: 'w/level.dat', bytes: new Uint8Array(500).fill(7) }]), read = async z => (await PSE.javaworld.fromZip(z)).files[0].read();
  assert.equal((await read(zip)).length, 500);
  const bad = zip.slice(); bad[200] ^= 1;
  await assert.rejects(read(bad), /damaged/);
});
test('a kept zip with the same file in it twice still opens, so work on it can go on', async () => {
  const z = Z.make(pair({ name: 'b.1_C/GAMEDATA_00000000', bytes: new Uint8Array([4, 0, 0, 0, 7]) }));
  await assert.rejects(Z.openSave(z), /twice/);
  assert.equal((await Z.openSave(z, { trusted: true })).main.bytes.length, 6);
});
