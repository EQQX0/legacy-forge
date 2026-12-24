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
test('files that take more than the save was made for are told with both sizes', async () => {
  const [, b] = await open(), MB = 1048576;
  assert.equal(PSE.sfo.over(1, 16 * MB, b.bytes), null);
  assert.equal(PSE.sfo.over(1, 21.1 * MB, b.bytes), 'Your .1 files are 21.1 MB, but your save was made for 16 MB.');
  assert.equal(PSE.sfo.over(1, 21.1 * MB, PSE.sfo.blocks(b.bytes, 1024)), null);
  assert.equal(PSE.sfo.over(1, 32 * MB), null, 'a real PS4 opened 32 MB of blocks');
  assert.equal(PSE.sfo.over(1, 32 * MB + 1), 'Your .1 files are 32.1 MB, but saves are made for 32 MB.');
  assert.equal(PSE.sfo.over(0, 16 * MB + 1), 'Your .0 files are 16.1 MB, but saves are made for 16 MB.');
  assert.equal(PSE.sfo.over(1, 16 * MB, PSE.sfo.blocks(b.bytes, 0)), null);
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
