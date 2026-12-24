const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), path = require('path');
require('../src/zip.js');
try { require('../src/sfo.js'); } catch (e) { if (e.code !== 'MODULE_NOT_FOUND') throw e; }
const open = async () => (await PSE.zip.openSave(new Uint8Array(fs.readFileSync(path.join(__dirname, 'fixtures', 'decrypted.zip'))))).sfo;
test('the bot zip gives the name file for both halves of the save', async () => {
  assert.deepEqual((await open()).map(f => [f.slot, PSE.sfo.name(f.bytes)]), [['0', 'Eqq PVP'], ['1', 'Eqq PVP - World Data 1']]);
});
test('renaming changes the name, and keeps the World Data ending on the block half', async () => {
  const [a, b] = await open();
  assert.equal(PSE.sfo.name(PSE.sfo.rename(a.bytes, 'Sky Wars')), 'Sky Wars');
  assert.equal(PSE.sfo.name(PSE.sfo.rename(b.bytes, 'Sky Wars')), 'Sky Wars - World Data 1');
});
test('renaming touches nothing outside the name', async () => {
  const [a] = await open(), out = PSE.sfo.rename(a.bytes, 'Eqq PVP');
  assert.deepEqual(out, a.bytes);
  assert.equal(PSE.sfo.rename(a.bytes, 'A much longer world name').length, a.bytes.length);
});
test('files that take more than the save has room for are told with both sizes', async () => {
  const [, b] = await open(), MB = 1048576;
  // The PS4 keeps up to 1 MB of a save for its own lists of files.
  assert.equal(PSE.sfo.over(1, 15 * MB, b.bytes), null);
  assert.equal(PSE.sfo.over(1, 15.5 * MB, b.bytes), 'Your .1 files are 15.5 MB, but your save has room for 15 MB.');
  assert.equal(PSE.sfo.over(1, 21.1 * MB, b.bytes), 'Your .1 files are 21.1 MB, but your save has room for 15 MB.');
  assert.equal(PSE.sfo.over(1, 21.1 * MB, PSE.sfo.blocks(b.bytes, 1024)), null);
  for (const slot of [0, 1]) assert.equal(PSE.sfo.over(slot, 19.4 * MB), `Your .${slot} files are 19.4 MB, but saves have room for 15 MB.`);
  assert.equal(PSE.sfo.over(1, 15 * MB, PSE.sfo.blocks(b.bytes, 0)), null);
});
test('Arabic names survive', async () => {
  const [a] = await open();
  assert.equal(PSE.sfo.name(PSE.sfo.rename(a.bytes, 'عالمي')), 'عالمي');
});
test('a name that does not fit is refused', async () => {
  const [a] = await open();
  assert.throws(() => PSE.sfo.rename(a.bytes, 'x'.repeat(200)), /too long/);
});
test('a name file with a place or length outside of it is called damaged', async () => {
  const b = PSE.sfo.blank('CUSA00744'), d = new DataView(b.buffer);
  for (let i = 0; i < 12; i++) d.setUint32(20 + i * 16 + 8, 1e9, true);
  assert.throws(() => PSE.sfo.name(b), /damaged/);
  assert.throws(() => PSE.sfo.name(new Uint8Array(3)), /not a param\.sfo/);
});
