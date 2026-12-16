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
