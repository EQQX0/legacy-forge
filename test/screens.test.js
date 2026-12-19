const test = require('node:test'), assert = require('node:assert');
require('../ui/screens.js');
const real = e => globalThis.PSE.screens.real(e, 'https://mcps4editor.eqqx2.com');

test('only a fault in the site itself opens the error screen', () => {
  const err = new Error('boom'), own = 'https://mcps4editor.eqqx2.com/ui/map.js';
  assert.equal(real({ error: err, filename: own }), 'boom');
  assert.equal(real({ reason: err }), 'boom');
  // The browser's own notices and other people's add-ons are not the site breaking.
  assert.equal(real({ message: 'ResizeObserver loop limit exceeded', filename: own }), null);
  assert.equal(real({ error: err, filename: 'chrome-extension://abc/inject.js' }), null);
  assert.equal(real({ reason: 'cancelled' }), null);
  assert.equal(real({ reason: new DOMException('The user has exited the lock', 'SecurityError') }), null);
});
