const fs = require('fs'), zlib = require('zlib'), path = require('path');
for (const f of ['nbt','archive','players','entities','world','save']) {
  const p = path.join(__dirname, '..', 'src', f + '.js');
  if (fs.existsSync(p)) require(p);
}
const raw = new Uint8Array(fs.readFileSync(path.join(__dirname, 'fixtures', 'GAMEDATA')));
module.exports = {
  raw,
  inflated: new Uint8Array(zlib.inflateSync(raw.subarray(8))),
  same: (a, b) => Buffer.from(a).equals(Buffer.from(b)),
  open: () => PSE.archive.open(raw),
};
