const { test } = require('node:test'), assert = require('node:assert');
require('../src/drive.js');
const D = globalThis.PSE.drive;
// A Google that remembers what it was asked.
function fake({ fail = [] } = {}) {
  const log = [];
  let n = 0;
  const fetcher = async (url, init) => {
    const step = { url, method: init.method, auth: init.headers.Authorization, type: init.headers['Content-Type'] };
    if (init.body instanceof Blob) step.text = Buffer.from(await init.body.arrayBuffer()).toString('latin1'); else step.json = JSON.parse(init.body);
    log.push(step);
    const code = fail.shift();
    if (code) return { ok: false, status: code, json: async () => ({ error: { message: 'nope' } }) };
    return { ok: true, status: 200, json: async () => ({ id: 'id' + ++n }) };
  };
  return { log, fetcher };
}
const groups = [{ name: 'Legacy Forge .1 files', files: [{ name: 'GAMEDATA_0000fe00', bytes: Uint8Array.of(1, 2, 3) }, { name: 'GAMEDATA_0000fd00', bytes: Uint8Array.of(250, 0, 9) }] }];

test('a folder is made, each file goes into it under its own name, and the folder is shared by link', async () => {
  const g = fake(), seen = [];
  const links = await D.send('tok', groups, (a, b) => seen.push([a, b]), g.fetcher);
  assert.deepEqual(links, [{ name: 'Legacy Forge .1 files', count: 2, link: 'https://drive.google.com/drive/folders/id1?usp=sharing' }]);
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
