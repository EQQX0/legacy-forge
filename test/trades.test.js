// The trades of a villager, as the editor puts them together, and the shops kept in the browser.
const test = require('node:test'), assert = require('node:assert');
require('./helpers');
require('../src/trades.js');
const T = PSE.trades, it = (id, count = 1, more = {}) => ({ id: 'minecraft:' + id, count, inside: [], ...more });
const look = l => l.map(t => [t.buy.id.slice(10), t.buy.count, t.buy2?.id.slice(10) ?? null, t.sell.id.slice(10)]);
const two = () => [{ buy: it('dirt'), buy2: null, sell: it('bow'), raw: 1 }, { buy: it('emerald', 5), buy2: it('book'), sell: it('apple'), raw: 2 }];

test('each item picked becomes a trade of its own after the ones there are, for the price given', () => {
  const was = two(), price = it('emerald', 3), l = T.add(was, [it('chest'), it('bread')], price);
  assert.deepEqual(look(l), [['dirt', 1, null, 'bow'], ['emerald', 5, 'book', 'apple'], ['emerald', 3, null, 'chest'], ['emerald', 3, null, 'bread']]);
  assert.equal(l[0].raw, 1, 'a trade that was there keeps what the game saved with it');
  l[2].buy.count = 9;
  assert.deepEqual([l[3].buy.count, price.count, was.length], [3, 3, 2], 'every trade has a price of its own');
});
test('a copy goes right under the trade, as a new one', () => {
  const l = T.copy(two(), 0);
  assert.deepEqual(look(l).map(t => t[3]), ['bow', 'bow', 'apple']);
  assert.deepEqual(l.map(t => t.raw), [1, undefined, 2]);
  l[1].sell.count = 7;
  assert.equal(l[0].sell.count, 1);
});
test('one price for all takes the place of what each trade asked for', () => {
  assert.deepEqual(look(T.price(two(), it('diamond', 2))), [['diamond', 2, null, 'bow'], ['diamond', 2, null, 'apple']]);
});
test('amounts stay within what a slot holds', () => {
  assert.deepEqual([0, 1, 64, 65, 200, 'x', 2.6].map(n => T.amount(n, 64)), [1, 1, 64, 64, 64, 1, 3]);
});
test('a shop is kept in the browser, big numbers included, and can be deleted', () => {
  const mem = {};
  globalThis.localStorage = { getItem: k => mem[k] ?? null, setItem: (k, v) => { mem[k] = v; } };
  try {
    assert.ok(T.keep('Mine', [{ buy: it('dirt'), buy2: null, sell: it('bow', 1, { raw: { v: 5n } }), raw: 1 }]));
    assert.deepEqual(Object.keys(T.shops()), ['Mine']);
    assert.deepEqual([T.shops().Mine[0].sell.raw.v, T.shops().Mine[0].raw], [5n, undefined]);
    assert.ok(T.drop('Mine'));
    assert.deepEqual(T.shops(), {});
    mem['legacy-forge-villager-loadouts'] = '{"x":';
    assert.deepEqual(T.shops(), {});
  } finally { delete globalThis.localStorage; }
});
