const { test, beforeEach } = require('node:test');
const assert = require('node:assert');
require('../src/lang.js');
const L = PSE.lang, { t, tn } = PSE;
L.put('en_us', { 'x.hi': 'Hello', 'x.gave': 'Gave %s to %s', 'x.half': '%s%% of %s', 'x.only': 'Only English', 'x.n.one': '%s player', 'x.n.other': '%s players', 'said.x': 'No %s here.', 'said.x_long': 'No %s here. Try %s.' });
L.put('fr_fr', { 'x.hi': 'Bonjour', 'x.gave': '%2$s a reçu %1$s', 'x.n.one': '%s joueur', 'x.n.other': '%s joueurs', 'said.x': 'Pas de %s ici.' });
L.put('ar_sa', { 'x.hi': 'مرحبا', 'x.gave': 'أُعطي %s إلى %s', 'x.half': 'PS4 جهاز', 'x.n.one': 'لاعب واحد', 'x.n.two': 'لاعبان', 'x.n.few': '%s لاعبين', 'x.n.other': '%s لاعب' });
beforeEach(() => L.set('en_us'));

test('a text comes in the chosen language, and in English when that language does not have it', async () => {
  assert.equal(t('x.hi'), 'Hello');
  await L.set('fr_fr');
  assert.deepEqual([t('x.hi'), t('x.only'), t('x.nothing')], ['Bonjour', 'Only English', 'x.nothing']);
});
test('what is filled in goes where the language wants it', async () => {
  assert.deepEqual([t('x.gave', 'a sword', 'Alex'), t('x.half', 5, 'it')], ['Gave a sword to Alex', '5% of it']);
  await L.set('fr_fr');
  assert.equal(t('x.gave', 'une épée', 'Alex'), 'Alex a reçu une épée');
  assert.equal(t('x.gave', '%s', '$1'), '$1 a reçu %s');
});
test('one, two and many each have a form', async () => {
  assert.deepEqual([1, 2].map(n => tn('x.n', n)), ['1 player', '2 players']);
  await L.set('fr_fr');
  assert.deepEqual([0, 1, 2].map(n => tn('x.n', n)), ['0 joueur', '1 joueur', '2 joueurs']);
  await L.set('ar_sa');
  assert.deepEqual([1, 2, 5, 11].map(n => tn('x.n', n).replace(/[\u2068\u2069\u200f]/g, '')), ['لاعب واحد', 'لاعبان', '5 لاعبين', '11 لاعب']);
});
test('from right to left, names and numbers in a sentence keep their own direction', async () => {
  await L.set('ar_sa');
  assert.equal(t('x.gave', '-5', 'Steve'), 'أُعطي \u2068-5\u2069 إلى \u2068Steve\u2069');
  assert.equal(t('x.half'), '\u200fPS4 جهاز');
  assert.equal(t('x.hi'), 'مرحبا');
});
test('a text with elements in it comes in pieces', () => {
  const el = {};
  assert.deepEqual(L.parts('x.gave', el, 'Alex'), ['Gave ', el, ' to ', 'Alex']);
});
test('what src/ says in English is said in the chosen language', async () => {
  assert.equal(L.said('No bread here.'), 'No bread here.');
  await L.set('fr_fr');
  assert.deepEqual([L.said('No bread here.'), L.said('Something else')], ['Pas de bread ici.', 'Something else']);
});
test('the first visit takes the language of the browser, and a picked one wins', () => {
  assert.equal(L.first(null, ['fr-CA', 'en']), 'fr_fr');
  assert.equal(L.first(null, ['ja', 'es-MX']), 'es_es');
  assert.equal(L.first(null, ['ja']), 'en_us');
  assert.equal(L.first('ar_sa', ['de']), 'ar_sa');
  assert.equal(L.first('gone', ['de-AT']), 'de_de');
});
