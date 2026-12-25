// A half with more in it than the save of the game has room for: the bot says "Copy failed", so a bigger save is made.
const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), path = require('node:path');
for (const f of [...fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8').matchAll(/src="((?:src|data)\/[^"?]+)/g)]) require(path.join(__dirname, '..', f[1]));
const PSE = globalThis.PSE, MB = 1048576, raw = new Uint8Array(fs.readFileSync(path.join(__dirname, 'fixtures', 'decrypted.zip')));
const FILES = Array.from({ length: 95 }, (_, i) => ({ name: 'GAMEDATA_' + i.toString(16).padStart(8, '0'), bytes: new Uint8Array(210000).fill(i) }));

test('the zip of the bot says which save the blocks came from', async () => {
  const { half } = await PSE.zip.openSave(raw);
  assert.equal(half.name, 'CUSA00265-260501191451.1'); assert.equal(half.title, 'CUSA00265');
  assert.deepEqual(half.sys.map(f => f.name).sort(), ['icon0.png', 'keystone', 'sce_icon0png1']);
});
test('the bigger save keeps its name and has room for every file', async () => {
  const s = await PSE.zip.openSave(raw), sfo = s.sfo.find(f => f.slot === '1').bytes, big = PSE.ps4save.bigger(s.half, sfo, FILES);
  assert.equal(big.name, 'CUSA00265-260501191451.1'); assert.equal(big.mb, 32);
  assert.deepEqual(big.folders, ['files', 'files 2']);
  const at = n => big.files.find(f => f.name === 'new .1 save/' + n).bytes, p = at('sce_sys/param.sfo');
  assert.deepEqual(at('sce_sys/keystone'), s.half.sys.find(f => f.name === 'keystone').bytes);
  assert.equal(PSE.sfo.name(p), 'Eqq PVP - World Data 1'); assert.equal(PSE.sfo.get(p, 'SAVEDATA_DIRECTORY'), big.name);
  assert.equal(PSE.sfo.over(1, 19.4 * MB, p), null);
  assert.equal(big.files.filter(f => /\/files/.test(f.name)).length, 95);
  assert.equal(big.files.filter(f => /\/files\//.test(f.name)).length, 90, 'the bot takes no more than 100 at once');
});
test('it is made without sce_sys too, for the games whose keystone is known', () => {
  const big = PSE.ps4save.bigger({ name: 'CUSA00744-261223232514.1', title: 'CUSA00744', sys: [] }, null, FILES, 'My world'), p = big.files.find(f => /param\.sfo$/.test(f.name)).bytes;
  assert.deepEqual(big.files.slice(0, 3).map(f => f.name.split('/').pop()), ['param.sfo', 'icon0.png', 'keystone']);
  assert.equal(PSE.sfo.name(p), 'My world - World Data 1'); assert.equal(PSE.sfo.get(p, 'TITLE_ID'), 'CUSA00744');
  assert.equal(PSE.ps4save.bigger({ name: 'CUSA01234-1.1', title: 'CUSA01234', sys: [] }, null, FILES), null);
  assert.equal(PSE.ps4save.bigger(null, null, FILES), null);
});
test('the files of the half are the changed ones and the rest as they came', async () => {
  const s = await PSE.zip.openSave(raw), w = await PSE.terrain.open(s.blocks), [x, z] = [...w.places(0)][0];
  w.fill(0, [x * 16, 200, z * 16], [x * 16, 200, z * 16], 1, 0);
  const out = await w.export(), all = w.files(out);
  assert.equal(all.length, s.blocks.length); assert.ok(out.length && out.length < all.length);
  for (const f of all) assert.deepEqual(f.bytes, (out.find(o => o.name === f.name) || s.blocks.find(o => o.name === f.name)).bytes);
});
test('a file is in there once: the one of the world goes before an empty one that came with the save', () => {
  const big = PSE.ps4save.bigger({ name: 'CUSA00744-261223232514.1', title: 'CUSA00744', sys: [] }, null, [...FILES, { name: FILES[0].name, bytes: new Uint8Array(0) }], 'My world');
  const same = big.files.filter(f => f.name.endsWith('/' + FILES[0].name));
  assert.equal(same.length, 1); assert.deepEqual(same[0].bytes, FILES[0].bytes);
});
