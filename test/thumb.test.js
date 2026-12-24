const test = require('node:test'), assert = require('node:assert'), zlib = require('zlib');
require('../src/thumb.js');
const T = globalThis.PSE.thumb;
const chunk = (type, data) => {
  const body = Buffer.concat([Buffer.from(type), data]), out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0); body.copy(out, 4); out.writeUInt32BE(zlib.crc32(body), body.length + 4);
  return out;
};
const png = opts => new Uint8Array(Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', Buffer.alloc(13)),
  chunk('tEXt', Buffer.from(`4J_SEED\0-42\x004J_HOSTOPTIONS\0${opts}\x004J_TEXTUREPACK\x000`)), chunk('IEND', Buffer.alloc(0))]));

test('the game mode and difficulty the load menu shows are read from the picture', () => {
  assert.deepEqual(T.read(png('bf95c6ac')), { Difficulty: 0, GameType: 2, WorldSize: 1 });
});
test('the world size in the picture can be changed on its own', () => {
  assert.deepEqual(T.write(png('bf95c6ac'), { WorldSize: 4 }), png('bfc5c6ac'));
});
test('changing them touches only those bits and keeps a valid picture', () => {
  assert.deepEqual(T.write(png('bf95c6ac'), { Difficulty: 3, GameType: 1 }), png('bf95c69f'));
  assert.deepEqual(T.write(png('bf95c6ac'), { Difficulty: 1 }), png('bf95c6ad'));
});
test('a picture without the settings is left alone', () => {
  const plain = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  assert.equal(T.read(plain), null);
  assert.equal(T.write(plain, { Difficulty: 1 }), null);
});
test('the picture only goes along with an export when its settings change', () => {
  require('../src/save.js');
  const { picture } = globalThis.PSE.save, thumb = png('bf95c6ac');
  assert.deepEqual(picture(thumb, { LFDifficulty: 3, LFGameType: 1 }), png('bf95c69f'));
  assert.equal(picture(thumb, { LFDifficulty: 0, LFGameType: 2 }), null, 'it has them already');
  assert.equal(picture(thumb, { Difficulty: 3 }), null, 'nothing was changed here');
  assert.equal(picture(null, { LFDifficulty: 3 }), null);
});
