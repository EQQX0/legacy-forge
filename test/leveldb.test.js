const { test } = require('node:test'), assert = require('node:assert');
require('../src/leveldb.js');
const L = PSE.leveldb, bytes = (...a) => Uint8Array.from(a.flat()), read = (path, b) => L.read({ files: [{ path, read: async () => b }] });
const logOf = (...recs) => bytes(recs.map(r => [0, 0, 0, 0, r.length, 0, 1, ...r]).flat());
const put = (k, v) => [1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 1, 1, k, v.length, ...v];
test('a log is read, and a last record that was never finished is left out', async () => {
  const log = logOf(put(65, [7, 7]), put(66, [8]));
  assert.deepEqual([...(await read('db/1.log', log)).keys()], ['41', '42']);
  assert.deepEqual([...(await read('db/1.log', log.slice(0, -1))).keys()], ['41']);
});
// A number that ran off the end of the data used to be read forever.
test('a length that runs off the end is called damaged', { timeout: 5000 }, async () => {
  await assert.rejects(read('db/1.log', logOf([1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 1, 1, 65, 0x80])), /damaged/);
  await assert.rejects(read('db/1.log', logOf([1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 1, 1, 65, 50, 1])), /damaged/);
});
const table = (data, size = data.length) => { const index = [0, 9, 2, 65, 1, 0, 0, 0, 0, 0, 0, 0, 0, size, 0, 0, 0, 0, 1, 0, 0, 0], foot = [0, 0, data.length + 5, index.length]; return bytes([...data, 0, 0, 0, 0, 0, ...index, 0, 0, 0, 0, 0, ...foot, ...Array(44).fill(0)]); };
test('a table is read, and one with wrong sizes is called damaged', async () => {
  const data = [0, 9, 1, 65, 1, 1, 0, 0, 0, 0, 0, 0, 7, 0, 0, 0, 0, 1, 0, 0, 0];
  assert.deepEqual([...(await read('db/1.ldb', table(data))).values()].map(x => [...x.value]), [[7]]);
  for (const at of [0, 1, 2]) { const bad = [...data]; bad[at] = 127; await assert.rejects(read('db/1.ldb', table(bad)), /damaged/); }
  await assert.rejects(read('db/1.ldb', table(data, 120)), /damaged/);
  assert.throws(() => L.snappy(bytes(0xff, 0xff, 0xff, 0xff, 7, 0)), /damaged/);
});
