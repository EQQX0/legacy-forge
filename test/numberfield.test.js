const { test } = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
// Just the part of the page's kit that watches number boxes, with a page that only hands on events.
const kit = fs.readFileSync(path.join(__dirname, '..', 'ui', 'kit.js'), 'utf8'), part = kit.slice(kit.indexOf('  const typed = new WeakMap'), kit.indexOf('  UI.field = '));
require('../src/lang.js'); require('../lang/en_us.js');
const on = {}, toasts = [];
new Function('document', 'UI', part)({ addEventListener: (type, fn) => { on[type] = fn; } }, { t: PSE.t, toast: t => toasts.push(t) });
const box = (value, more = {}) => ({ type: 'number', value, min: '', max: '', placeholder: '', dispatchEvent() {}, ...more });
// Types into a box and leaves it. True when the page goes on to save it.
const type = (i, value) => { let saved = true; on.focusin({ target: i }); i.value = value; on.change({ target: i, stopImmediatePropagation: () => { saved = false; } }); return saved; };
test('an emptied number box gets its number back, and nothing is saved', () => {
  const i = box('20');
  assert.equal(type(i, ''), false); assert.equal(i.value, '20');
  assert.equal(type(i, '0'), true); assert.equal(i.value, '0');
  assert.equal(type(i, ''), false); assert.equal(i.value, '0');
});
test('a box where empty means something may be emptied', () => {
  const i = box('30', { placeholder: 'forever' });
  assert.equal(type(i, ''), true); assert.equal(i.value, '');
});
test('a number past the end still becomes the nearest one', () => {
  const i = box('5', { min: '-432', max: '431' });
  assert.equal(type(i, '9999'), true); assert.equal(+i.value, 431); assert.match(toasts.at(-1), /431/);
  assert.equal(type(i, ''), false); assert.equal(+i.value, 431);
});
test('a decimal comma is a decimal point where the browser does not know it', () => {
  const put = [], press = (data, lang, kind = 'number') => {
    let kept = true; part2(lang, put);
    on2.beforeinput({ target: { type: kind }, data, preventDefault: () => { kept = false; } }); return kept;
  };
  const on2 = {}, part2 = (lang, out) => new Function('document', 'UI', 'navigator', part)({ addEventListener: (t, fn) => { on2[t] = fn; }, execCommand: (_, __, text) => out.push(text) }, {}, { language: lang });
  assert.equal(press(',', 'en-US'), false); assert.equal(press('٫', 'ar-EG'), false);
  assert.deepEqual(put.splice(0), ['.', '.']);
  assert.equal(press(',', 'de-DE'), true); assert.equal(press('5', 'en-US'), true); assert.equal(press(null, 'en-US'), true); assert.equal(press(',', 'en-US', 'text'), true);
  assert.deepEqual(put, []);
});
