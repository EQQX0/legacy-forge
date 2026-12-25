const { test } = require('node:test'), assert = require('node:assert');
require('../src/drive.js');
const D = globalThis.PSE.drive;
// A Google that remembers what it was asked.
function fake({ fail = [] } = {}) {
  const log = [];
  let n = 0;
  const fetcher = async (url, init) => {
    const step = { url, method: init.method, auth: init.headers.Authorization, type: init.headers['Content-Type'] };
    if (init.body instanceof Blob) step.text = Buffer.from(await init.body.arrayBuffer()).toString('latin1'); else if (init.body) step.json = JSON.parse(init.body);
    log.push(step);
    const code = fail.shift();
    if (code) return { ok: false, status: code, json: async () => ({ error: { message: 'nope' } }) };
    if (init.method === 'DELETE') return { ok: true, status: 204, json: async () => { throw new Error('nothing in it'); } };
    return { ok: true, status: 200, json: async () => ({ id: 'id' + ++n }) };
  };
  return { log, fetcher };
}
const groups = [{ name: 'Legacy Forge .1 files', files: [{ name: 'GAMEDATA_0000fe00', bytes: Uint8Array.of(1, 2, 3) }, { name: 'GAMEDATA_0000fd00', bytes: Uint8Array.of(250, 0, 9) }] }];

test('a folder is made, each file goes into it under its own name, and the folder is shared by link', async () => {
  const g = fake(), seen = [];
  const links = await D.send('tok', groups, (a, b) => seen.push([a, b]), g.fetcher);
  assert.deepEqual(links, [{ name: 'Legacy Forge .1 files', count: 2, link: 'https://drive.google.com/drive/folders/id1?usp=sharing', id: 'id1', share: 'id4' }]);
  assert.ok(g.log.every(s => s.auth === 'Bearer tok'));
  assert.deepEqual(g.log[0].json, { name: 'Legacy Forge .1 files', mimeType: 'application/vnd.google-apps.folder' });
  const files = g.log.filter(s => s.text);
  assert.equal(files.length, 2);
  for (const [i, name] of ['GAMEDATA_0000fe00', 'GAMEDATA_0000fd00'].entries()) {
    const f = files.find(s => s.text.includes(`"name":"${name}"`));
    assert.ok(f, name);
    assert.ok(f.text.includes('"parents":["id1"]'));
    assert.match(f.type, /^multipart\/related; boundary=/);
  }
  assert.ok(files[0].text.includes('\x01\x02\x03') || files[1].text.includes('\x01\x02\x03'), 'the bytes arrive as they were');
  assert.ok(files.some(s => s.text.includes('\xfa\x00\x09')));
  const last = g.log.at(-1);
  assert.equal(last.url, 'https://www.googleapis.com/drive/v3/files/id1/permissions');
  assert.deepEqual(last.json, { role: 'reader', type: 'anyone' });
  assert.deepEqual(seen.at(0), [0, 2]);
  assert.deepEqual(seen.at(-1), [2, 2]);
});
test('two halves of a save become two folders', async () => {
  const g = fake(), two = [{ name: 'A', files: [{ name: 'GAMEDATA', bytes: new Uint8Array(1) }] }, { name: 'B', files: [{ name: 'GAMEDATA_00000000', bytes: new Uint8Array(1) }] }];
  const links = await D.send('t', two, undefined, g.fetcher);
  assert.equal(links.length, 2);
  assert.notEqual(links[0].link, links[1].link);
});
test('a busy Google is asked again, and a sign-in that ran out says so', async () => {
  const ok = await D.send('t', groups, undefined, fake({ fail: [503, 429] }).fetcher);
  assert.equal(ok.length, 1);
  await assert.rejects(D.send('t', groups, undefined, fake({ fail: [401] }).fetcher), /sign-in ran out/);
  await assert.rejects(D.send('t', groups, undefined, fake({ fail: [403] }).fetcher), /nope/);
});
test('the site asks only for the files it makes itself', () => {
  assert.equal(D.SCOPE, 'https://www.googleapis.com/auth/drive.file');
  assert.match(D.CLIENT, /\.apps\.googleusercontent\.com$/);
});

test('a folder that is deleted is no longer shared first, and then goes to the trash of the Drive', async () => {
  const g = fake();
  assert.equal(await D.remove('tok', { id: 'dir', share: 'perm' }, g.fetcher), true);
  assert.deepEqual(g.log.map(s => [s.method, s.url, s.json]), [['DELETE', 'https://www.googleapis.com/drive/v3/files/dir/permissions/perm', undefined], ['PATCH', 'https://www.googleapis.com/drive/v3/files/dir?fields=id', { trashed: true }]]);
  // One whose sharing was stopped by hand still goes to the trash.
  assert.equal(await D.remove('tok', { id: 'dir', share: 'perm' }, fake({ fail: [404] }).fetcher), true);
  assert.equal(await D.remove('tok', { id: 'dir', share: 'perm' }, fake({ fail: [404, 404] }).fetcher), false, 'not there');
  await assert.rejects(D.remove('tok', { id: 'dir', share: 'perm' }, fake({ fail: [401] }).fetcher), /sign-in ran out/);
});
test('an upload that fails half way leaves no folder behind', async () => {
  const g = fake({ fail: [0, 403] });
  await assert.rejects(D.send('t', groups, undefined, g.fetcher), /nope/);
  assert.deepEqual(g.log.at(-1).json, { trashed: true }); assert.match(g.log.at(-1).url, /files\/id1\?/);
});
test('the folders are remembered with the time they go, and what is damaged is left out', () => {
  const box = new Map(), store = { getItem: k => box.get(k) ?? null, setItem: (k, v) => box.set(k, v) }, L = D.list(store);
  const one = { id: 'a-1_B', share: 'p', name: 'A', count: 2, link: 'https://drive.google.com/drive/folders/a-1_B?usp=sharing', until: 5000 };
  assert.deepEqual(L.all(), []);
  L.add([one, { ...one, id: 'b', until: null }]); assert.deepEqual(L.all().map(f => f.id), ['a-1_B', 'b']);
  assert.deepEqual(L.due(4999), []); assert.deepEqual(L.due(5000).map(f => f.id), ['a-1_B'], 'one that is kept is never due');
  L.time(9000); assert.deepEqual(L.all().map(f => f.until), [9000, 9000]);
  L.drop('b'); assert.deepEqual(D.list(store).all().map(f => f.id), ['a-1_B']);
  box.set('driveFolders', '[{"id":"../x","until":1},{"id":"ok","share":"p","name":"N","count":1,"until":"soon"},7]'); assert.deepEqual(L.all().map(f => [f.id, f.until]), [['ok', null]]);
  box.set('driveFolders', '{'); assert.deepEqual(L.all(), []);
});
test('the time left is told in minutes and seconds', () => {
  assert.deepEqual([1800000, 61001, 59000, 1, 0, -5].map(D.clock), ['30:00', '1:02', '0:59', '0:01', '0:00', '0:00']);
});
