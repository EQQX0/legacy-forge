// Searching blocks and items by name, in any language.
const { test } = require('node:test'), assert = require('node:assert');
require('../src/lang.js'); require('../ui/blocks.js');
const { fold, blockInfo: B } = globalThis.PSE;

test('capitals and accents do not matter in a search', () => {
  assert.equal(fold('Épée en diamant'), 'epee en diamant');
  assert.equal(fold('Glück'), 'gluck');
  assert.equal(fold('Œuf'), 'oeuf');
  assert.equal(fold('Weiß'), 'weiss');
  assert.equal(fold('أسمنت'), fold('اسمنت'));
});
test('Enter takes the name that is shown before a part of an English one', () => {
  const all = [{ name: 'Charcoal', fr: 'Charbon de bois' }, { name: 'Bow', fr: 'Arc' }, { name: 'Painting', fr: 'Tableau' }, { name: 'Bread', fr: 'Pain' }], shown = o => o.fr;
  assert.equal(B.find(all, 'Arc', shown).name, 'Bow');
  assert.equal(B.find(all, 'pain', shown).name, 'Bread');
  assert.equal(B.find(all, 'bow', shown).name, 'Bow');
  assert.equal(B.find(all, 'charb', shown).name, 'Charcoal');
  assert.equal(B.find(all, 'charco', shown).name, 'Charcoal');
  assert.equal(B.find(all, 'a', shown), null);
  assert.equal(B.find(all, 'arc').name, 'Charcoal');
});
