const test = require('node:test'), assert = require('node:assert'), fs = require('fs');
for (const f of ['nbt', 'archive', 'players', 'world', 'terrain', 'schem', 'javablocks', 'gamerules', 'items', 'legacychunk', 'flatworld', 'javaworld', 'javachunk', 'javaconvert', 'consolesave', 'consolewrite', 'javawrite', 'bedrockwrite', 'leveldb', 'bedrockworld', 'zip', 'entities', 'wallmaps', 'mobs', 'carry', 'sfo', 'thumb', 'ps4save', 'anyworld']) require(`../src/${f}.js`);
require('../data/bedrockblocks.js');
const A = PSE.anyworld, dir = 'test/fixtures/regions/';
const TARGETS = ['ps4', 'ps3', 'wiiu', 'switch', 'bedrock', 'java', 'java8', 'java7'];
const kindOf = t => (A.JAVA[t] ? 'java' : t);
// A small PS4 save: a few chunks of a real one in each dimension.
let small;
const zipOf = () => (small ||= (async () => {
  const pick = async (name, dim, n) => {
    const raws = (await PSE.terrain.open([{ name, bytes: new Uint8Array(fs.readFileSync(dir + name)) }])).rawChunks().sort((a, b) => a.x + a.z - b.x - b.z).slice(0, n);
    return PSE.javaconvert.regionFiles(dim, await Promise.all(raws.map(async c => ({ x: c.x, z: c.z, time: 1, bytes: await PSE.javaconvert.stored(c.raw) }))));
  };
  const blocks = [...await pick('GAMEDATA_00000000', 0, 6), ...await pick('GAMEDATA_00010000', -1, 2), ...await pick('GAMEDATA_00020000', 1, 2)];
  return new Blob([PSE.zip.make([{ name: 'a/GAMEDATA', bytes: new Uint8Array(fs.readFileSync('test/fixtures/GAMEDATA')) }, ...blocks.map(f => ({ name: 'b/' + f.name, bytes: f.bytes }))])]);
})());
// Blocks other than air in the chunk under a place, by reading the world back into PS4 chunks.
async function look(bytes, x, z) {
  const src = await A.open(new Blob([bytes])), out = await A.convert(src, src.kind === 'ps4' ? 'switch' : 'ps4');
  const again = await A.open(new Blob([out.bytes]));
  const raws = again.kind === 'ps4' ? (await PSE.terrain.open(again.blocks)).rawChunks() : (await PSE.consolesave.convert(again.save, { size: again.size, keepRaw: true })).raws[0].map(c => ({ ...c, dim: 0 }));
  const c = raws.find(c => c.dim === 0 && c.x === x && c.z === z);
  return { src, count: raws.length, blocks: c && PSE.legacychunk.decode(c.raw).blocks };
}
const made = {};
test('a PS4 save turns into every other version', async () => {
  const src = await A.open(await zipOf());
  assert.equal(src.kind, 'ps4'); assert.equal(src.name, 'world');
  for (const t of TARGETS) {
    made[t] = await A.convert(await A.open(await zipOf()), t);
    assert.equal(made[t].chunks, 10, t);
    assert.equal((await A.open(new Blob([made[t].bytes]))).kind, kindOf(t), t);
  }
});
for (const from of ['ps3', 'wiiu', 'switch', 'bedrock', 'java', 'java7']) test(`${from} turns into every version with the same ground`, async () => {
  const want = (await look(made.ps4.bytes, 0, 0)).blocks;
  for (const t of TARGETS) {
    const out = await A.convert(await A.open(new Blob([made[from].bytes])), t), got = await look(out.bytes, 0, 0);
    assert.equal(got.src.kind, kindOf(t));
    assert.equal(out.left, 0);
    assert.ok(got.blocks, `${from} to ${t}: the middle chunk is there`);
    let same = 0, all = 0;
    for (let i = 0; i < 65536; i++) if (want[i]) { all++; if (got.blocks[i] >> 4 === want[i] >> 4) same++; }
    assert.ok(all > 256 && same / all > 0.9, `${from} to ${t}: ${same}/${all}`);
  }
});
test('a PS4 world made from Java has a level file and a file for every region of its size', async () => {
  const out = await A.convert(await A.open(new Blob([made.java.bytes])), 'ps4'), src = await A.open(new Blob([out.bytes]));
  const L = PSE.world.readLevel(src.files.get('level.dat'));
  assert.equal(L.LevelName, 'world'); assert.equal(L.XZSize, 54); assert.equal(L.HellScale, 3);
  assert.deepEqual(src.blocks.map(b => b.name).sort(), fs.readdirSync(dir).filter(n => /^GAMEDATA_/.test(n)).sort());
  assert.ok(src.files.has('entities.dat'));
});
test('a wide Java world gets a bigger PS4 world, and one too wide says what was left out', async () => {
  const c = (await PSE.terrain.open([{ name: 'GAMEDATA_00000000', bytes: new Uint8Array(fs.readFileSync(dir + 'GAMEDATA_00000000')) }])).rawChunks()[0];
  const at = (x, z) => { const raw = c.raw.slice(), v = new DataView(raw.buffer); v.setInt32(4, x); v.setInt32(8, z); return { x, z, raw }; };
  const java = async list => A.open(new Blob([PSE.zip.make(await PSE.javawrite.build({ chunks: { 0: list }, spawn: [0, 64, 0] }))]));
  const size = async w => PSE.world.readLevel((await A.open(new Blob([(await A.convert(w, 'ps4')).bytes]))).files.get('level.dat')).XZSize;
  assert.equal(await size(await java([at(0, 0), at(26, 0)])), 54);
  assert.equal(await size(await java([at(0, 0), at(-60, 0)])), 192);
  assert.equal((await A.convert(await java([at(0, 0), at(60, 0)]), 'ps3')).left, 1);
  assert.equal((await A.convert(await java([at(0, 0), at(60, 0)]), 'java8')).left, 0);
});
test('Java to Java keeps every block where it was', async () => {
  const c = (await PSE.terrain.open([{ name: 'GAMEDATA_00000000', bytes: new Uint8Array(fs.readFileSync(dir + 'GAMEDATA_00000000')) }])).rawChunks()[0];
  const raw = c.raw.slice(), v = new DataView(raw.buffer); v.setInt32(4, 200); v.setInt32(8, -90);
  const zip = PSE.zip.make(await PSE.javawrite.build({ chunks: { 0: [{ x: 200, z: -90, raw }] }, spawn: [3205, 70, -1435] }));
  const out = await A.convert(await A.open(new Blob([zip])), 'java8'), w = (await A.open(new Blob([out.bytes]))).world;
  assert.deepEqual(w.spawn, [3205, 70, -1435]);
  const [got] = await w.chunks(w.list(0)[0]);
  assert.deepEqual([got.x, got.z], [200, -90]);
});
test('half a PS4 save is refused with the reason', async () => {
  await assert.rejects(A.open(new Blob([fs.readFileSync('test/fixtures/GAMEDATA')])), /half of a PS4 save/);
});
test('a bigger world put into the open save is cut to its size', async () => {
  const src = await A.open(await zipOf());
  const r = await A.into(src, { size: 4, hell: 3 });
  assert.ok(r.chunks < 10 && r.left > 0);
  assert.ok(r.files.every(f => /^GAMEDATA_/.test(f.name)));
});
