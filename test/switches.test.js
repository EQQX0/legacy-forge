// A setting that is on or off is a switch; lists to pick from keep their check boxes.
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs'), path = require('node:path'), ui = path.join(__dirname, '..', 'ui');
test('only the three lists to pick from have check boxes', () => {
  const plain = fs.readdirSync(ui).filter(f => f.endsWith('.js')).flatMap(f => fs.readFileSync(path.join(ui, f), 'utf8').split('\n').filter(l => /type: 'checkbox'(?!, role: 'switch')/.test(l)).map(l => f + ' ' + /checked: (\S+)/.exec(l)?.[1]));
  assert.deepEqual(plain.sort(), ['buildings.js key', 'map.js !M.hide.has(k),', 'pages.js has,']);
});
