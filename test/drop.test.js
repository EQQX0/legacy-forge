const { test } = require('node:test');
const assert = require('node:assert');
try { require('../src/drop.js'); } catch (e) { if (e.code !== 'MODULE_NOT_FOUND') throw e; }
const fits = (...a) => PSE.drop.fits(...a);
test('a picture fits a picture box', () => {
  assert.ok(fits('image/*', 'cat.PNG', 'image/png'));
  assert.ok(!fits('image/*', 'house.schem', ''));
});
test('a build fits the import box, whatever the case of its name', () => {
  assert.ok(fits('.schematic,.schem', 'Dragon.SCHEM', ''));
  assert.ok(fits('.schematic,.schem', 'house.schematic', ''));
  assert.ok(!fits('.schematic,.schem', 'house.litematic', ''));
});
test('a zip fits a zip box by its name or its type', () => {
  assert.ok(fits('.zip,application/zip', 'Decrypted-Saves.zip', ''));
  assert.ok(fits('.zip,application/zip', 'save', 'application/zip'));
  assert.ok(!fits('.zip', 'cat.png', 'image/png'));
});
