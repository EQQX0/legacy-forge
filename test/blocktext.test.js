// Words as giant block letters: how the letters stand, what each block is, and the fonts that come with the site.
const { test } = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), path = require('node:path');
require('../src/nbt.js'); require('../src/schematic.js'); require('../src/blocktext.js');
const T = PSE.blocktext, letters = require('./fontletters.js');
// A letter that is a full box: w wide, h high, standing on the line.
const box = (w, h, adv = w, x = 0) => ({ x, y: -h, w, h, g: new Uint8Array(w * h).fill(1), adv });
const cell = (m, x, y) => m.g[y * m.w + x];

test('letters stand next to each other with a gap that stays open', () => {
  const m = T.layout([box(5, 10), box(5, 10)], 4);
  assert.deepEqual([m.w, m.h], [14, 10]);
  assert.deepEqual([4, 5, 8, 9].map(x => cell(m, x, 0)), [1, 0, 0, 1]);
});
test('a font that spaces its letters wider keeps its own spacing', () => {
  assert.equal(T.layout([box(5, 10, 12), box(5, 10)], 4).w, 17);
});
test('a space makes room, and one at either end does not', () => {
  const space = { w: 0, h: 0, adv: 20 };
  assert.equal(T.layout([box(5, 10), space, box(5, 10)], 4).w, 30);
  assert.equal(T.layout([space, box(5, 10), space], 4).w, 5);
  assert.equal(T.layout([space], 4), null);
});
test('a letter under the line of another does not push it away', () => {
  const low = { ...box(5, 3), y: 40 };
  assert.equal(T.layout([box(5, 10, 0), low], 4).w, 5);
});
test('specks go, real parts of a letter stay', () => {
  const g = new Uint8Array(40 * 80); for (let y = 0; y < 80; y++) for (let x = 0; x < 6; x++) g[y * 40 + x] = 1;
  g[39] = 1; for (let y = 0; y < 4; y++) for (let x = 20; x < 24; x++) g[y * 40 + x] = 1;
  const m = T.layout([{ x: 0, y: -80, w: 40, h: 80, g, adv: 40 }], 4);
  assert.equal(m.w, 24);
  assert.equal(m.g.reduce((a, b) => a + b), 496);
});
test('the dot of a small i stays', () => {
  const g = new Uint8Array(12); for (let y = 0; y < 12; y++) g[y] = y !== 1;
  assert.equal(T.layout([{ x: 0, y: -12, w: 1, h: 12, g, adv: 1 }], 4).h, 12);
});
test('the edge gets wider with the size, and small words are all face', () => {
  assert.deepEqual([10, 20, 49, 100, 150, 190, 240].map(n => T.look(n).edge), [0, 1, 1, 2, 3, 4, 4]);
  for (let n = T.MIN; n <= T.MAX; n++) { const { edge, deep } = T.look(n); assert.ok(deep > edge * 2, 'size ' + n); }
});
test('a word becomes blocks: edge all through, the face set back, sides between, dark below and light above', () => {
  const m = T.layout([box(40, 100)], 4), p = T.COLOURS.gold, s = T.build(m, p, 100), at = (x, y, z) => { const i = (y * s.l + z) * s.w + x; return [s.blocks[i], s.data[i]]; };
  assert.deepEqual([s.w, s.h, s.l], [40, 100, 20]);
  assert.deepEqual(at(0, 50, 0), [p.edge.id, p.edge.data]);
  assert.deepEqual(at(0, 50, 10), [p.side.id, p.side.data]);
  assert.deepEqual([at(20, 50, 0), at(20, 50, 1), at(20, 50, 18), at(20, 50, 19)], Array(4).fill([0, 0]));
  assert.deepEqual([at(20, 5, 2), at(20, 50, 17), at(20, 95, 17)], [0, 1, 2].map(i => [p.face[i].id, p.face[i].data]));
  assert.equal(T.count(T.front(m, 100), 100), s.blocks.reduce((n, b) => n + (b > 0), 0));
});
test('the same word gives the same blocks, and they come through a .schematic', async () => {
  const m = T.layout([box(30, 60), box(9, 60)], 4), a = T.build(m, T.COLOURS.red, 60);
  assert.deepEqual(a, T.build(m, T.COLOURS.red, 60));
  const r = await PSE.schematic.write(a), back = await PSE.schematic.read(new Uint8Array(r instanceof Uint8Array ? r : await new Response(r).arrayBuffer()));
  assert.deepEqual([back.blocks, back.data], [a.blocks, a.data]);
});
test('ready-made colours are full blocks a PS4 has, that do not fall, burn or shine', () => {
  const all = [...Object.values(T.COLOURS), ...T.FONTS.map(f => f.own)];
  assert.equal(all.length, 11);
  for (const c of all) { assert.equal(c.face.length, 3); for (const b of [...c.face, c.edge, c.side]) assert.ok([22, 41, 49, 57, 155, 159, 168, 172, 215, 251].includes(b.id), String(b.id)); }
});
test('it knows which letters each font lacks', () => {
  const try_ = '!~AZaz09^¤ÐØÞðøþ„™¼¾éñßüœ€“”’–…';
  for (const f of T.FONTS) {
    const has = letters('ui/fonts/' + f.file + '.woff2');
    assert.deepEqual(T.lacks(f, try_ + ' شЖ'), [...try_ + 'شЖ'].filter(c => !has.has(c.codePointAt(0))), f.key);
  }
  assert.deepEqual(T.lacks(T.FONTS[0], 'شAش'), ['ش'], 'each one once');
});
test('a letter with its accent apart is the letter with an accent', () => {
  assert.equal(T.clean('Ame\u0301lie'), 'Amélie');
  assert.equal([...T.clean('x'.repeat(50))].length, T.LONGEST);
});
test('every font has its license beside it', () => {
  const text = fs.readFileSync(path.join(__dirname, '../ui/fonts/licenses.txt'), 'utf8');
  assert.deepEqual(fs.readdirSync(path.join(__dirname, '../ui/fonts')).filter(f => f.endsWith('.woff2')).sort(), T.FONTS.map(f => f.file + '.woff2').sort());
  for (const f of T.FONTS) assert.ok(text.includes('==== ' + f.file + '.woff2'), f.file);
});
