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
test('a save made to fill the memory is stopped, and one with no files in it is not a save', async () => {
  const zlib = require('zlib'), wrap = b => { const z = zlib.deflateSync(b), o = new Uint8Array(8 + z.length); o.set(z, 8); return o; };
  const parts = [];
  await new Promise((ok, no) => { const z = zlib.createDeflate({ level: 1 }); z.on('data', x => parts.push(x)); z.on('end', ok); z.on('error', no); const mb = Buffer.alloc(2 ** 20); for (let i = 0; i < 300; i++) z.write(mb); z.end(); });
  const bomb = Buffer.concat([Buffer.alloc(8), ...parts]);
  await assert.rejects(PSE.archive.open(new Uint8Array(bomb)), /not a decrypted GAMEDATA/);
  await assert.rejects(PSE.archive.open(wrap(Buffer.alloc(1000))), /not a decrypted GAMEDATA/);
});
