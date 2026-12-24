// Bugs found by going through the whole site: what moves with a building or a world, and what Java items keep.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path');
for (const [, f] of fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8').matchAll(/src="((?:src|data)\/[^"?]+)/g)) require(path.join(__dirname, '..', f));
const PSE = globalThis.PSE, N = PSE.nbt, G = PSE.generators, L = PSE.legacychunk, C = PSE.javachunk;
const save = async () => { const s = await PSE.zip.openSave(new Uint8Array(fs.readFileSync(path.join(__dirname, 'fixtures', 'decrypted.zip')))); return PSE.terrain.open(s.blocks); };
const plain = t => (t == null ? t : t.t === 10 ? Object.fromEntries(Object.entries(t.v).map(([k, v]) => [k, plain(v)])) : t.t === 9 ? t.v.map(plain) : t.v);
const gens = (w, dim = 0) => { const out = []; for (const c of w.rawChunks()) if (c.dim === dim) for (const t of PSE.items.tiles(L.decode(c.raw))) if (t.v.SpawnData?.v?.NoAI) { const p = [t.v.x.v, t.v.y.v, t.v.z.v]; out.push([p, G.read(t.v, p).drop]); } return out; };
const set = G.clean({ items: [{ id: 'minecraft:diamond', count: 1, damage: 0, slot: 0 }], drop: [2, 1, 0] });

test('a generator keeps its drop spot beside it when it is copied, saved to a file or turned', async () => {
  const w = await save(), at = [20, 60, 20];
  w.spawner(0, at, G.fields(set, at));
  const c = w.copy(0, at, at), to = [36, 60, 20], drop = () => gens(w).find(([p]) => p[0] === 36)?.[1];
  w.paste(0, to, c, {}); assert.deepEqual(drop(), [2, 1, 0]); w.undo();
  w.paste(0, to, await PSE.schematic.read(await PSE.schematic.write(c)), {}); assert.deepEqual(drop(), [2, 1, 0]); w.undo();
  w.paste(0, to, PSE.schematic.rotate(c), {}); assert.deepEqual(drop(), [0, 1, 2]); w.undo();
  // A file from before still has the old place in it.
  const old = structuredClone(c); N.spotMoved(old.tiles[0].v, [200, 60, 200]);
  w.paste(0, to, old, {}); assert.deepEqual(drop(), [0, 0, 0]);
});
test('a generator comes back whole from Java, and a plain spawner stays plain', () => {
  const at = { x: 20, y: 60, z: 20 }, j = { id: 'minecraft:mob_spawner', ...at, ...plain(N.C(G.fields(set, [20, 60, 20]))) };
  const back = C.tile(j, [4, 60, 4]);
  const bare = s => JSON.stringify(s, (k, v) => (k === 'raw' ? undefined : v));
  assert.equal(bare(G.read(back.v, [4, 60, 4])), bare(G.read(N.C(G.fields(set, [4, 60, 4])).v, [4, 60, 4])));
  assert.equal(C.tile({ id: 'minecraft:mob_spawner', ...at, SpawnData: { id: 'minecraft:zombie' } }, [4, 60, 4]).v.EntityId.v, 'minecraft:zombie');
  // Nobody brings the dragon itself over, but the game has a spawner for it.
  assert.equal(C.tile({ id: 'minecraft:mob_spawner', ...at, SpawnData: { id: 'minecraft:ender_dragon' } }, [4, 60, 4]).v.EntityId.v, 'minecraft:ender_dragon');
});
const java = (tiles, chunks = [[21, 21]], spawn = [340, 61, 340]) => ({
  kind: 'java', dataVersion: 1343, spawn, time: 0, list: d => (d ? [] : [{ cx: 21, cz: 21 }]), damaged: new Set(), entities: () => [],
  chunks: async () => chunks.map(([x, z]) => ({ x, z, tag: { DataVersion: 1343, Level: { xPos: x, zPos: z, TerrainPopulated: 1, LightPopulated: 1, Biomes: new Uint8Array(256).fill(1), Entities: [], TileEntities: tiles.filter(t => t.x >> 4 === x && t.z >> 4 === z), Sections: [3, 4].map(Y => ({ Y, Blocks: (() => { const b = new Uint8Array(4096); for (const t of tiles) if (t.x >> 4 === x && t.z >> 4 === z && t.y >> 4 === Y) b[(t.y & 15) * 256 + (t.z & 15) * 16 + (t.x & 15)] = t.block; if (Y === 3) b.fill(1, 0, 2048); return b; })(), Data: new Uint8Array(2048), BlockLight: new Uint8Array(2048), SkyLight: new Uint8Array(2048) })) } } })),
});
test('teleport blocks and generators point to the same place after the world has moved', async () => {
  const gen = { id: 'minecraft:mob_spawner', block: 52, x: 340, y: 66, z: 340, ...plain(N.C(G.fields(set, [340, 66, 340]))) };
  const r = await PSE.javaconvert.convert(java([{ id: 'minecraft:end_gateway', block: 209, x: 342, y: 65, z: 341, ExitPortal: { X: 345, Y: 61, Z: 338 }, ExactTeleport: 1 }, gen]), { size: 54, hellScale: 3, keepRaw: true });
  const [mx, mz] = r.moved(0), tiles = PSE.items.tiles(L.decode(r.raws[0][0].raw)), gate = tiles.find(t => /gateway/.test(t.v.id.v)), sp = tiles.find(t => /spawner/.test(t.v.id.v));
  assert.ok(mx || mz);
  assert.deepEqual(['X', 'Y', 'Z'].map(k => gate.v.ExitPortal.v[k].v), [345 + mx, 61, 338 + mz]);
  assert.deepEqual(G.read(sp.v, [sp.v.x.v, sp.v.y.v, sp.v.z.v]).drop, [2, 1, 0]);
});
test('light goes over the borders of converted chunks', async () => {
  const r = await PSE.javaconvert.convert(java([{ id: 'x', block: 89, x: 351, y: 66, z: 340 }], [[21, 21], [22, 21]]), { size: 54, hellScale: 3, keepRaw: true });
  const [mx, mz] = r.moved(0), c = r.raws[0].find(c => c.x === 22 + mx / 16), d = L.decode(c.raw);
  assert.equal(d.light[66 * 256 + 4 * 16 + 0], 14);
});
test('a chunk that cannot be read is counted when a world is converted', async () => {
  const w = java([], [[21, 21], [22, 21]]), all = await w.chunks(); Object.defineProperty(all[1].tag.Level.Sections[0], 'Blocks', { get() { throw new Error('damaged'); } }); w.chunks = async () => all;
  await PSE.javaconvert.convert(w, { size: 54, hellScale: 3, keepRaw: true });
  assert.equal(w.damaged.size, 1);
});
test('a spawn outside the land that comes along goes to the nearest land that does', async () => {
  const w = await save(), raws = w.rawChunks().filter(c => c.dim === 0), files = new Map();
  const src = { kind: 'ps4', files, times: [], raws: async () => raws, size: 320, hell: 8, spawn: [-1200, 5, 350], seed: '0', flat: null };
  const r = await PSE.anyworld.into(src, { size: 20, hell: 3 });
  assert.ok(Math.abs(r.spawn[0]) <= 160 && Math.abs(r.spawn[2]) <= 160, String(r.spawn));
  assert.ok(r.spawn[1] > 0 && r.spawn[1] < 255);
});
const item = j => { const lost = new Map(), r = C.losing(lost, () => C.item(j)); return [plain(r), lost]; };
test('Java items keep what they add, their patterns, fireworks, effects and spawners', () => {
  const a = item({ id: 'minecraft:diamond_sword', Count: 1, Damage: 0, tag: { AttributeModifiers: [{ AttributeName: 'generic.attackDamage', Amount: 50, Operation: 0, UUIDMost: 1n, UUIDLeast: 113n, Slot: 'mainhand' }] } })[0].tag.AttributeModifiers;
  assert.deepEqual(a, [{ ID: 4, Amount: 50, Operation: 0, UUID: 7, Slot: 'mainhand' }]);
  const b = item({ id: 'minecraft:diamond_sword', count: 1, components: { 'minecraft:attribute_modifiers': [{ type: 'minecraft:attack_damage', amount: 9, operation: 'add_multiplied_base', id: 'a:b', slot: 'any' }] } })[0].tag.AttributeModifiers[0];
  assert.deepEqual([b.ID, b.Amount, b.Operation, b.Slot], [4, 9, 1, undefined]);
  assert.deepEqual(item({ id: 'minecraft:banner', Count: 1, Damage: 4, tag: { BlockEntityTag: { Patterns: [{ Pattern: 'cre', Color: 15 }] } } })[0].tag.BlockEntityTag.Patterns, [{ Pattern: 'cre', Color: 15 }]);
  assert.deepEqual(item({ id: 'minecraft:blue_banner', count: 1, components: { 'minecraft:banner_patterns': [{ pattern: 'minecraft:creeper', color: 'white' }] } })[0].tag.BlockEntityTag.Patterns, [{ Pattern: 'cre', Color: 15 }]);
  assert.equal(item({ id: 'minecraft:shield', count: 1, components: { 'minecraft:base_color': 'black' } })[0].tag.BlockEntityTag.Base, 0);
  assert.equal(item({ id: 'minecraft:mob_spawner', Count: 1, Damage: 0, tag: { BlockEntityTag: { SpawnData: { id: 'minecraft:zombie' } } } })[0].tag.BlockEntityTag.SpawnData.id, 'minecraft:zombie');
  const f = item({ id: 'minecraft:firework_rocket', count: 64, components: { 'minecraft:fireworks': { flight_duration: 2, explosions: [{ shape: 'star', colors: Int32Array.of(255) }] } } })[0].tag.Fireworks;
  assert.deepEqual([f.Flight, f.Explosions[0].Type, [...f.Explosions[0].Colors]], [2, 2, [255]]);
  assert.equal(item({ id: 'minecraft:firework_charge', Count: 1, Damage: 0, tag: { Explosion: { Type: 1, Colors: Int32Array.of(255) } } })[0].tag.Explosion.Type, 1);
  for (const j of [{ count: 1, components: { 'minecraft:potion_contents': { potion: 'minecraft:water', custom_effects: [{ id: 'minecraft:speed', amplifier: 1, duration: 200 }] } } }, { Count: 1, tag: { custom_potion_effects: [{ id: 'minecraft:speed', amplifier: 1, duration: 200 }] } }])
    assert.deepEqual(item({ id: 'minecraft:potion', ...j })[0].tag.CustomPotionEffects[0], { Id: 1, Amplifier: 1, Duration: 200, Ambient: 0, ShowParticles: 1 });
  const [egg, lost] = item({ id: 'minecraft:warden_spawn_egg', count: 1 }); assert.equal(egg, null); assert.equal(lost.get('warden_spawn_egg'), 1);
});
test('signs and books of a Java .schematic show words, not code', async () => {
  const sign = t => N.C({ id: N.Str('Sign'), x: N.I(0), y: N.I(0), z: N.I(0), ...Object.fromEntries(t.map((l, i) => ['Text' + (i + 1), N.Str(l)])) });
  const read = async t => { const s = await PSE.schematic.read(N.write('Schematic', N.C({ Width: N.S(1), Height: N.S(1), Length: N.S(1), Materials: N.Str('Alpha'), Blocks: { t: 7, v: Uint8Array.of(63) }, Data: { t: 7, v: Uint8Array.of(0) }, Entities: N.List(10, []), TileEntities: N.List(10, [sign(t)]) }))); return [1, 2, 3, 4].map(i => s.tiles[0].v['Text' + i].v); };
  assert.deepEqual(await read(['{"text":"Shop"}', '""', 'null', '{"text":"","extra":[{"text":"Open"}]}']), ['Shop', '', '', 'Open']);
  assert.deepEqual(await read(['"Shop"', '', 'hi', '']), ['"Shop"', '', 'hi', '']);
});
test('land far away has the colour of its kind of block, and a wall to the bottom where chunks meet', () => {
  const color = (id, d) => [id, d * 10, 0], at = { x0: 0, z0: 0, size: 16, heightAt: () => 9, idAt: () => 35, dataAt: (x, z) => (x < 8 ? 14 : 3), color };
  const seen = PSE.lod.columns(at); assert.equal(seen.D[1 * 18 + 1], 14);
  const colors = []; PSE.lod.ground({ ...at, color: (id, d, f) => { colors.push(d); return color(id, d); } });
  assert.ok(colors.includes(14) && colors.includes(3));
  // One top for each colour, and a wall on the four sides.
  assert.equal(PSE.lod.ground(at).count > PSE.lod.ground({ ...at, idAt: () => 9, dataAt: () => 0 }).count, true);
});
test('filling a very big area lights it like a small one', async () => {
  const w = await save(), all = [...w.places(0)], x = Math.min(...all.map(p => p[0])), z = Math.min(...all.map(p => p[1]));
  const lo = [x * 16, 90, z * 16], hi = [(x + 25) * 16 - 1, 90, (z + 25) * 16 - 1];
  w.fill(0, lo, hi, 1, 0);
  const c = w.rawChunks().find(c => c.dim === 0 && c.x === x + 3 && c.z === z + 3), d = L.decode(c.raw);
  assert.equal(d.sky[91 * 256 + 5 * 16 + 5], 15); assert.ok(d.sky[89 * 256 + 5 * 16 + 5] < 15);
});

test('a PS4 save without its .0 half says which half is missing', async () => {
  const file = { path: 'save/GAMEDATA_0000abcd', size: 4, read: async () => new Uint8Array(4) };
  await assert.rejects(PSE.anyworld.openFiles({ files: [file] }), /GAMEDATA/);
});

test('a generator cut out of a Java world keeps its drop spot, also from a deep one', async () => {
  const cutOne = async (at, base) => {
    const j = { id: 'minecraft:mob_spawner', x: at[0], y: at[1], z: at[2], ...plain(N.C(G.fields(set, at))) };
    const tag = { DataVersion: 3465, xPos: at[0] >> 4, zPos: at[2] >> 4, Status: 'minecraft:full', sections: [{ Y: at[1] >> 4, block_states: { palette: [{ Name: 'minecraft:spawner' }] } }], block_entities: [j] };
    const w = { list: () => [{ kind: 'region', rx: at[0] >> 9, rz: at[2] >> 9 }], chunks: async () => [{ x: at[0] >> 4, z: at[2] >> 4, tag }] };
    const s = await PSE.javacut.cut(w, { dim: 0, a: at, b: at });
    return G.read(s.tiles[0].v, [0, 0, 0]).drop;
  };
  assert.deepEqual(await cutOne([340, 66, 340]), [2, 1, 0]);
  assert.deepEqual(await cutOne([5, -30, 5]), [2, 1, 0]);
});

test('a PS4 chunk with a damaged block grid or block list does not count as whole', async () => {
  const w = await save(), c = w.rawChunks().find(c => c.dim === 0 && c.raw[0x3e]);
  assert.equal(L.whole(c.raw), true);
  const grid = c.raw.slice(), base = 0x4e + ((grid[0x1e] << 8) | grid[0x1f]); grid[base + 1] = 0x10;
  assert.equal(L.whole(grid), false);
  // With only its list of chests damaged, its blocks are still good.
  const d = L.decode(c.raw), list = c.raw.slice(); list.fill(0xff, list.length - d.nbt.length + 1); assert.deepEqual([L.whole(list), L.listed(list), L.listed(c.raw)], [true, false, true]);
});

test('words that look like code stay as they were written', async () => {
  const t = lines => C.tile({ id: 'minecraft:sign', x: 1, y: 60, z: 1, ...Object.fromEntries(lines.map((x, i) => ['Text' + (i + 1), x])) }, [1, 60, 1]).v;
  const v = t(['"[1]"', '{"text":"{}"}', '"\\"hi\\""', '{"text":"","extra":["[2]",{"text":"a"}]}']);
  assert.deepEqual([1, 2, 3, 4].map(n => v['Text' + n].v), ['[1]', '{}', '"hi"', '[2]a']);
  assert.equal(t(['"12345678901234\u{1F600}x"'.replace('\\u{1F600}', '\u{1F600}'), '""', '""', '""']).Text1.v, '12345678901234');
  assert.deepEqual(item({ id: 'minecraft:writable_book', Count: 1, Damage: 0, tag: { pages: ['"hello"', '[1,2]'], display: { Name: '[7]' } } })[0].tag, { pages: ['"hello"', '[1,2]'], display: { Name: '[7]' } });
  assert.equal(item({ id: 'minecraft:written_book', Count: 1, Damage: 0, tag: { title: 'a', author: 'b', pages: ['{"text":"[1]"}'] } })[0].tag.pages[0], '[1]');
  const sign = { v: Object.fromEntries([['id', N.Str('minecraft:sign')], ['x', N.I(0)], ['y', N.I(0)], ['z', N.I(0)], ...['[1]', '{}', '"x"', 'null'].map((x, i) => ['Text' + (i + 1), N.Str(x)])]), t: 10 };
  const own = await PSE.schematic.read(await PSE.schematic.write({ w: 1, h: 1, l: 1, blocks: Uint16Array.of(63), data: Uint8Array.of(0), tiles: [sign] }));
  assert.deepEqual([1, 2, 3, 4].map(n => own.tiles[0].v['Text' + n].v), ['[1]', '{}', '"x"', 'null']);
});

test('a spawner item from an older Java keeps its mob', () => {
  const mob = box => item({ id: 'minecraft:mob_spawner', Count: 1, Damage: 0, tag: { BlockEntityTag: box } })[0].tag.BlockEntityTag.SpawnData.id;
  assert.equal(mob({ EntityId: 'Zombie' }), 'minecraft:zombie');
  assert.equal(mob({ SpawnPotentials: [{ Weight: 1, Entity: { id: 'minecraft:creeper' } }] }), 'minecraft:creeper');
});

test('a region file that is cut off right at its start is counted', () => {
  let bad = 0; assert.deepEqual(PSE.javaworld.region(new Uint8Array(500), () => bad++), []); assert.equal(bad, 1);
  PSE.javaworld.region(new Uint8Array(0), () => bad++); assert.equal(bad, 1);
});

test('a kept world whose block file ends too soon still opens, a new one does not', async () => {
  const s = await PSE.zip.openSave(new Uint8Array(fs.readFileSync(path.join(__dirname, 'fixtures', 'decrypted.zip')))), files = s.blocks.map(f => ({ ...f, bytes: f.bytes.subarray(0, Math.floor(f.bytes.length * .9)) }));
  await assert.rejects(PSE.layers.open(files), /damaged/);
  const top = await PSE.layers.open(files, undefined, [], true); assert.ok(top.world.rawChunks().length);
});

test('the zip of a conversion knows the size and the name of its .1 save', async () => {
  const s = await PSE.zip.openSave(new Uint8Array(fs.readFileSync(path.join(__dirname, 'fixtures', 'decrypted.zip')))), root = '2 - CUSA00265-261222220519.1/';
  const z = PSE.zip.make([{ name: '1 - CUSA00265-261222220519.0/files/GAMEDATA', bytes: s.main.bytes }, { name: root + 'sce_sys/param.sfo', bytes: PSE.sfo.blank('CUSA00265') }, { name: root + 'sce_sys/keystone', bytes: new Uint8Array(96) }, { name: root + 'files/GAMEDATA_00030000', bytes: new Uint8Array(5) }, ...s.blocks.map(b => ({ name: root + 'files/' + b.name, bytes: b.bytes }))]);
  const got = await PSE.zip.openSave(z instanceof Uint8Array ? z : new Uint8Array(await z.arrayBuffer()));
  assert.deepEqual([got.sfo.map(f => f.slot), got.half.name, got.half.sys.map(f => f.name), got.half.odd.map(f => f.name)], [['1'], 'CUSA00265-261222220519.1', ['keystone'], ['GAMEDATA_00030000']]);
});

test('work that is kept while the save is packed holds one moment', async () => {
  const s = await PSE.zip.openSave(new Uint8Array(fs.readFileSync(path.join(__dirname, 'fixtures', 'decrypted.zip')))), v = await PSE.save.open(s.main.bytes);
  const kept = v.dump(); v.edit('later', a => a.set('level.dat', PSE.world.writeLevel ? a.get('level.dat').slice() : a.get('level.dat').slice().fill(1, 0, 1)));
  assert.equal((await kept).history.length, 0);
});

test('a generator from an older building file that says where it once was drops on top of itself', async () => {
  const w = await save(), at = [20, 60, 20]; w.spawner(0, at, G.fields(set, at));
  const old = structuredClone(w.copy(0, at, at)); N.spotMoved(old.tiles[0].v, [5, 14, 9]);
  w.paste(0, [36, 60, 20], old, {}); assert.deepEqual(gens(w).find(([p]) => p[0] === 36)?.[1], [0, 0, 0]);
});
