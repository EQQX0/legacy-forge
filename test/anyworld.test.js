const test = require('node:test'), assert = require('node:assert'), fs = require('fs');
for (const f of ['nbt', 'inflate', 'archive', 'players', 'world', 'terrain', 'schem', 'javablocks', 'gamerules', 'items', 'legacychunk', 'flatworld', 'javaworld', 'javachunk', 'javaconvert', 'consolesave', 'consolewrite', 'javawrite', 'bedrockwrite', 'leveldb', 'bedrockworld', 'zip', 'entities', 'wallmaps', 'mobs', 'carry', 'sfo', 'thumb', 'ps4save', 'save', 'layers', 'anyworld']) require(`../src/${f}.js`);
require('../data/bedrockblocks.js'); require('../data/ps4blank.js');
const A = PSE.anyworld, dir = 'test/fixtures/regions/';
const TARGETS = ['ps4', 'ps3', 'wiiu', 'switch', 'vita', 'bedrock', 'java', 'java8', 'java7'];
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
  const raws = again.raws ? await again.raws() : (await PSE.consolesave.convert(again.save, { size: again.size, keepRaw: true })).raws[0].map(c => ({ ...c, dim: 0 }));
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
for (const from of ['ps3', 'wiiu', 'switch', 'vita', 'bedrock', 'java', 'java7']) test(`${from} turns into every version with the same ground`, async () => {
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
// The save on the site, and a Java world with maps, frames, mobs and items to put into it.
const saveOf = () => PSE.save.open(new Uint8Array(fs.readFileSync('test/fixtures/GAMEDATA')));
const tagsIn = b => { const out = [], walk = t => { if (t?.t === 9) t.v.forEach(walk); if (t?.t === 10) { out.push(t.v); Object.values(t.v).forEach(walk); } }; walk(b); return out; };
const mapsIn = tag => tagsIn(tag).filter(v => v.id?.v === 'minecraft:filled_map').map(v => v.Damage.v);
test('a world put into the open save brings its mobs, frames and maps, and the players keep what they have and start at its spawn', async () => {
  const N = PSE.nbt, s = await saveOf(), a = s.archive, before = new Map(a.names().map(n => [n, a.get(n)])), players = [...before.keys()].filter(n => /^[PN]_|^players\//.test(n));
  const old = [...before.keys()].filter(n => /^data\/map_/.test(n)), id = +old[0].match(/\d+/)[0];
  let free = 0; while (PSE.wallmaps.numbers(a).used.has(free)) free++;
  assert.ok(old.length && players.length);
  // Someone in the save slept in a bed, and stood in the Nether.
  a.set(players[0], PSE.players.patch(a.get(players[0]), v => { v.SpawnX = v.SpawnY = v.SpawnZ = N.I(9); v.SpawnForced = N.B(1); v.Dimension = N.I(-1);
    // A map in their hands whose picture is gone, with the first number that looks free.
    v.Inventory.it = 10; v.Inventory.v.push(N.C({ Slot: N.B(35), id: N.Str('minecraft:filled_map'), Count: N.B(1), Damage: N.S(free) })); }));
  const had = PSE.nbt.read(a.get(players[0])).tag.v;
  const src = await A.open(await zipOf()), c0 = (await src.raws()).find(c => c.dim === 0 && !c.x && !c.z), held = n => N.C({ id: N.Str('minecraft:filled_map'), Count: N.B(1), Damage: N.S(n) });
  // The world that comes has a picture under a number the save uses too, in a frame, in a chest and in the hand of a zombie, and one map without a picture.
  const world = { chunks: { 0: [{ x: 0, z: 0, raw: c0.raw }] }, spawn: [3, 200, 3], version: '1.12', maps: [{ id, scale: 1, dim: 0, x: 0, z: 0, locked: false, colors: new Uint8Array(16384).fill(34) }],
    frames: { 0: [{ x: 3, y: 70, z: 3, face: 0, turn: 0, item: held(id) }], '-1': [], 1: [] },
    mobs: { 0: PSE.mobs.fromJava([{ id: 'minecraft:zombie', Pos: [4, 70, 4], HandItems: [{ id: 'minecraft:filled_map', Count: 1, Damage: id }, {}] }], 1343, new Map()), '-1': [], 1: [] },
    player: PSE.carry.toJava({ name: 'Player', items: [N.C({ Slot: N.B(0), id: N.Str('minecraft:filled_map'), Count: N.B(1), Damage: N.S(id) }), N.C({ Slot: N.B(1), id: N.Str('minecraft:filled_map'), Count: N.B(1), Damage: N.S(3000) })], ender: [], pos: null, rot: [0, 0], dim: 0, xp: 0, xpPart: 0, health: 20, food: 20 }, '1.12', [3, 200, 3], new Map()) };
  const r = await A.into(await A.open(new Blob([PSE.zip.make(await PSE.javawrite.build(world))])), { size: 54, hell: 3 }, { archive: a });
  assert.deepEqual([r.maps, r.mobs, r.carried.chests], [1, 1, 2]);
  s.edit(PSE.layers.LABEL, x => A.arrive(x, r), null, () => false);
  // The pictures the save had are as they were, and the new one has a number of its own.
  for (const n of old) assert.deepEqual(a.get(n), before.get(n), n);
  const added = a.names().filter(n => /^data\/map_/.test(n) && !before.has(n)), now = +added[0].match(/\d+/)[0];
  assert.equal(added.length, 1); assert.notEqual(now, free); assert.equal(PSE.world.mapColors(a.get(added[0]))[5], 34);
  const list = PSE.wallmaps.numbers(a); assert.ok(list && list.used.has(now), 'the list of numbers has the new one, and is still one the site knows');
  const e = PSE.entities.read(a.get('entities.dat')), there = e.chunks.flatMap(k => k.tag.v.Entities.v.map(t => t.v.id.v)).sort();
  assert.deepEqual(there, ['minecraft:item_frame', 'minecraft:zombie']);
  assert.deepEqual(e.chunks.flatMap(k => mapsIn(k.tag)), [now, now]);
  const chests = (await PSE.terrain.open(r.files)).rawChunks().flatMap(c => PSE.items.tiles(PSE.legacychunk.decode(c.raw))).flatMap(mapsIn).sort((x, y) => x - y);
  assert.equal(chests.length, 2); assert.ok(chests.includes(now)); assert.ok(chests.every(n => !old.includes(`data/map_${n}.dat`)), 'the map without a picture does not show one of the save');
  // Everyone stands at the spawn, on the ground, with what they had.
  for (const n of players) {
    const v = N.read(a.get(n)).tag.v, was = N.read(before.get(n)).tag.v;
    assert.deepEqual([v.Pos.v.map(x => x.v), v.Dimension.v, v.SpawnX, v.SpawnForced], [[r.spawn[0] + .5, r.feet, r.spawn[2] + .5], 0, undefined, undefined], n);
    for (const k of ['Inventory', 'EnderItems', 'Attributes', 'Health', 'GamePrivileges', 'XpLevel', 'abilities']) assert.deepEqual(v[k], n === players[0] ? had[k] : was[k], n + k);
  }
  const t = await PSE.terrain.open(r.files), at = y => t.get(0, r.spawn[0], y, r.spawn[2])?.id || 0;
  assert.ok(r.feet < 200 && at(r.feet - 1) && !at(r.feet) && !at(r.feet + 1));
  // One undo brings all of it back.
  assert.equal(s.changes().length, 1); s.undo();
  assert.deepEqual(a.names().sort(), [...before.keys()].sort());
  for (const [n, b] of before) if (n !== players[0]) assert.deepEqual(a.get(n), b, n);
  assert.deepEqual(N.read(a.get(players[0])).tag.v, had);
});
test('a PS4 save put into another one can be exported', async () => {
  const S = await PSE.save.open(require('./helpers.js').raw), a = S.archive, src = await A.open(await zipOf());
  // The game leaves old bytes behind the mobs of many saves, and the other save's are not this one's.
  const e = PSE.entities.read(src.files.get('entities.dat')); e.tail = new Uint8Array(500).fill(7); src.files.set('entities.dat', PSE.entities.write(e));
  const r = await A.into(src, { size: 54, hell: 3 }, { archive: a });
  S.edit(PSE.layers.LABEL, x => A.arrive(x, r), null, () => false);
  assert.ok(PSE.entities.read(a.get('entities.dat')).chunks.length, 'its mobs came along');
  await S.export();
});
test('nobody lands in lava: the spawn goes to the nearest dry place', async () => {
  const L = PSE.legacychunk, S = await PSE.save.open(require('./helpers.js').raw);
  const world = async lake => {
    const list = [];
    for (let x = -2; x < 2; x++) for (let z = -2; z < 2; z++) {
      const blocks = new Uint16Array(65536), liquid = new Uint16Array(65536); blocks.fill(16, 0, 64 * 256);
      for (let i = 0; i < 256; i++) if (Math.hypot(x * 16 + (i & 15) - 3, z * 16 + (i >> 4) - 3) < lake) blocks[63 * 256 + i] = 11 << 4;
      const lit = L.light(blocks, liquid);
      list.push({ x, z, time: 0, bytes: await PSE.javaconvert.stored(L.encode({ x, z, blocks, liquid, sky: lit.sky, light: lit.light, heights: L.heights(blocks), biomes: new Uint8Array(256), tiles: [], time: 0n })) });
    }
    const main = await PSE.consolewrite.wrapped(PSE.consolewrite.table([['level.dat', A.level({ name: 'Lake', spawn: [3, 64, 3] })]], false, 11), false);
    return A.open(new Blob([PSE.zip.make([{ name: 'GAMEDATA', bytes: main }, ...PSE.javaconvert.regionFiles(0, list)])]));
  };
  const dry = await A.into(await world(0), { size: 54, hell: 3 }, { archive: S.archive }), hot = await A.into(await world(9), { size: 54, hell: 3 }, { archive: S.archive });
  assert.deepEqual([...dry.spawn, dry.feet].map((n, i) => i === 1 ? 0 : n), [3, 0, 3, 64], 'a good spawn stays');
  const [x, , z] = hot.spawn; assert.ok(Math.hypot(x - 3, z - 3) >= 9 && Math.hypot(x - 3, z - 3) < 14, String(hot.spawn)); assert.equal(hot.feet, 64);
});
test('the host stays the host from one console to the next', async () => {
  const first = A.people(await A.open(await zipOf()))[0].name;
  for (const t of ['ps3', 'wiiu', 'switch', 'vita']) {
    const src = await A.open(new Blob([made[t].bytes]));
    assert.equal(A.people(src)[0].name, first, t);
    assert.equal(A.people(await A.open(new Blob([(await A.convert(src, 'ps4')).bytes])))[0].name, first, t + ' to ps4');
  }
});
test('a save whose level file is damaged still becomes a console world', async () => {
  for (const to of ['ps4', 'wiiu']) {
    const src = await A.open(new Blob([made.ps3.bytes]));
    src.files.set('level.dat', src.files.get('level.dat').slice(0, 40));
    const back = await A.open(new Blob([(await A.convert(src, to)).bytes]));
    assert.ok(PSE.world.readLevel(back.files.get('level.dat')).XZSize, to);
  }
});
test('frames of old Java worlds are not told as left behind', () => {
  const lost = new Map(); PSE.mobs.fromJava([{ id: 'ItemFrame', Pos: [0.5, 5, 0.5], Rotation: [0, 0] }], 0, lost);
  assert.equal(lost.size, 0);
});
