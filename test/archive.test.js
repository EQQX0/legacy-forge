const test = require('node:test'), assert = require('node:assert');
const h = require('./helpers');
test('untouched archive is byte-identical', async () => {
  const a = await h.open();
  assert.equal(a.names().length, 98);
  assert.ok(h.same(a.inflated(), h.inflated));
});
test('a longer file survives pack and reopen, others unchanged', async () => {
  const a = await h.open(), n = 'level.dat';
  const big = new Uint8Array(a.get(n).length + 100).fill(7);
  a.set(n, big);
  const b = await PSE.archive.open(await a.pack());
  assert.ok(h.same(b.get(n), big));
  const c = await h.open();
  for (const k of c.names()) if (k !== n) assert.ok(h.same(b.get(k), c.get(k)), k);
});
test('a file that is not GAMEDATA is refused with a plain message', async () => {
  await assert.rejects(PSE.archive.open(new Uint8Array(16).fill(9)), /decrypted GAMEDATA/);
});
