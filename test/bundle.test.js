const { test } = require('node:test');
const assert = require('node:assert');
const zlib = require('node:zlib');
require('../src/zip.js');
const Z = PSE.zip, bytes = s => new TextEncoder().encode(s);
test('the download holds every file, and reads back', async () => {
  const z = Z.make([
    { name: 'send with .0/GAMEDATA', bytes: bytes('players') },
    { name: 'send with .1/GAMEDATA_00000000', bytes: bytes('blocks') },
  ]);
  const back = await Z.openSave(z);
  assert.equal(new TextDecoder().decode(back.main.bytes), 'players');
  assert.deepEqual(back.blocks.map(f => [f.name, new TextDecoder().decode(f.bytes)]), [['GAMEDATA_00000000', 'blocks']]);
});
test('each file carries the checksum unzip programs verify', () => {
  const body = bytes('hello world'), z = Buffer.from(Z.make([{ name: 'a.txt', bytes: body }]));
  assert.equal(z.readUInt32LE(14), zlib.crc32(body));
  const central = z.indexOf(Buffer.from('PK\x01\x02', 'latin1'));
  assert.equal(z.readUInt32LE(central + 16), zlib.crc32(body));
});
