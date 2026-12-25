const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), path = require('path');
require('../src/terrain.js');
const T = globalThis.PSE.terrain, dir = path.join(__dirname, 'fixtures', 'regions');
const files = () => fs.readdirSync(dir).map(name => ({ name, bytes: new Uint8Array(fs.readFileSync(path.join(dir, name))) }));

test('the whole overworld is read, with grass as the ground', async () => {
  const w = await T.open(files());
  assert.ok(w.count(0) > 2700);
  let grass = 0, n = 0;
  for (const c of w.surfaces(0)) for (const id of c.ids) { n++; grass += id === 2; }
  assert.ok(grass / n > 0.9);
});
test('an unedited world exports nothing', async () => {
  assert.deepEqual(await (await T.open(files())).export(), []);
});
test('every grid of every chunk survives being re-encoded', async () => {
  const w = await T.open(files());
  assert.deepEqual(w.selfCheck(), { bad: 0, chunks: w.count(0) + w.count(-1) + w.count(1) });
});
test('placing one block changes that block and nothing else, after export and reopen', async () => {
  const src = files(), w = await T.open(src);
  assert.equal(w.get(0, 3, 40, -5).id, 0);
  assert.equal(w.fill(0, [3, 40, -5], [3, 40, -5], 57, 0), 1);
  const out = await w.export();
  assert.equal(out.length, 1);
  const again = await T.open(src.map(f => out.find(o => o.name === f.name) || f)), before = await T.open(src);
  assert.deepEqual(again.get(0, 3, 40, -5), { id: 57, data: 0 });
  let differences = 0;
  for (let x = -16; x < 16; x++) for (let z = -16; z < 16; z++) for (let y = 0; y < 64; y++) {
    const a = again.get(0, x, y, z), b = before.get(0, x, y, z);
    differences += a.id !== b.id || a.data !== b.data;
  }
  assert.equal(differences, 1);
  assert.equal(again.count(0), before.count(0));
});
test('filling a box places every block in it, and undo puts them all back', async () => {
  const w = await T.open(files());
  assert.equal(w.fill(0, [-2, 30, -2], [2, 32, 2], 35, 14), 75);
  assert.deepEqual(w.get(0, 0, 31, 0), { id: 35, data: 14 });
  w.undo();
  assert.deepEqual(w.get(0, 0, 31, 0), { id: 0, data: 0 });
  assert.deepEqual(await w.export(), []);
});
test('blocks outside the saved world are refused', async () => {
  const w = await T.open(files());
  assert.equal(w.fill(0, [99999, 30, 0], [99999, 30, 0], 1, 0), 0);
});
require('../src/nbt.js');
test('a teleport block is saved with its destination and survives export and reopen', async () => {
  const src = files(), w = await T.open(src);
  assert.equal(w.teleport(0, [5, 14, 7], [100, 20, -60]), true);
  const out = await w.export();
  const again = await T.open(src.map(f => out.find(o => o.name === f.name) || f));
  assert.equal(again.get(0, 5, 14, 7).id, 209);
  assert.deepEqual(again.destination(0, 5, 14, 7), [100, 20, -60]);
});
test('removing a teleport block removes its destination too', async () => {
  const w = await T.open(files());
  w.teleport(0, [5, 14, 7], [1, 2, 3]);
  w.fill(0, [5, 14, 7], [5, 14, 7], 0, 0);
  assert.equal(w.destination(0, 5, 14, 7), null);
});
test('one undo removes a teleport block and its destination', async () => {
  const w = await T.open(files());
  w.teleport(0, [5, 14, 7], [1, 2, 3]);
  w.undo();
  assert.equal(w.get(0, 5, 14, 7).id, 0);
  assert.deepEqual(await w.export(), []);
});
require('../src/players.js');
const P = globalThis.PSE.players;
const reopen = async (src, w) => { const out = await w.export(); return T.open(src.map(f => out.find(o => o.name === f.name) || f)); };
const tags = list => list.map(i => P.itemToTag(i));
test('every container in the world is found, with its items', async () => {
  const w = await T.open(files()), all = [...w.containers(0), ...w.containers(-1), ...w.containers(1)];
  assert.equal(all.length, 91);
  assert.ok(all.filter(c => c.id === 'minecraft:shulker_box').every(c => c.items.length));
});
test('changing one item in a container survives export and reopen, and the other items are untouched', async () => {
  const src = files(), w = await T.open(src), c = w.containers(0).find(c => c.items.length > 2);
  const items = c.items.map(P.itemFromTag);
  items[0] = { ...items[0], id: 'minecraft:diamond', count: 64 };
  assert.equal(w.setContainer(0, [c.x, c.y, c.z], tags(items)), true);
  const got = (await reopen(src, w)).containers(0).find(k => k.x === c.x && k.y === c.y && k.z === c.z);
  assert.equal(got.items[0].v.id.v, 'minecraft:diamond');
  assert.equal(got.items[0].v.Count.v, 64);
  assert.deepEqual(got.items.slice(1), c.items.slice(1));
});
test('a container can be emptied, and undo brings its items back', async () => {
  const w = await T.open(files()), c = w.containers(0).find(c => c.items.length);
  const find = () => w.containers(0).find(k => k.x === c.x && k.y === c.y && k.z === c.z);
  w.setContainer(0, [c.x, c.y, c.z], []);
  assert.equal(find().items.length, 0);
  w.undo();
  assert.deepEqual(find().items, c.items);
});
test('a new chest is a chest block with an empty inventory that can be filled', async () => {
  const src = files(), w = await T.open(src);
  assert.equal(w.addChest(0, [5, 30, 7]), true);
  assert.equal(w.setContainer(0, [5, 30, 7], tags([{ slot: 3, id: 'minecraft:golden_apple', count: 12 }])), true);
  const again = await reopen(src, w), got = again.containers(0).find(k => k.x === 5 && k.y === 30 && k.z === 7);
  assert.equal(again.get(0, 5, 30, 7).id, 54);
  assert.equal(got.id, 'minecraft:chest');
  assert.equal(P.itemFromTag(got.items[0]).count, 12);
});
test('removing the block removes the chest and its items', async () => {
  const w = await T.open(files());
  w.addChest(0, [5, 30, 7]);
  w.fill(0, [5, 30, 7], [5, 30, 7], 0, 0);
  assert.ok(!w.containers(0).some(k => k.x === 5 && k.y === 30 && k.z === 7));
});
test('a chest is not placed on top of an existing container or outside the world', async () => {
  const w = await T.open(files()), c = w.containers(0)[0];
  assert.equal(w.addChest(0, [c.x, c.y, c.z]), false);
  assert.equal(w.addChest(0, [99999, 30, 0]), false);
  assert.equal(w.edits(), 0);
});
test('a kit chest is placed with its items in one step, so one undo removes it all', async () => {
  const w = await T.open(files());
  assert.equal(w.addChest(0, [5, 30, 7], tags([{ slot: 0, id: 'minecraft:bow', count: 1 }])), true);
  assert.equal(w.containers(0).find(k => k.x === 5 && k.y === 30).items.length, 1);
  assert.equal(w.edits(), 1);
  w.undo();
  assert.equal(w.get(0, 5, 30, 7).id, 0);
});
test('the spot for a chest next to a player is air, on solid ground, and not where they stand', async () => {
  const w = await T.open(files());
  w.fill(0, [0, 60, 0], [10, 60, 10], 1, 0);
  const s = w.spotNear(0, [5.5, 62.6, 5.5]);
  assert.equal(s[1], 61);
  assert.equal(w.get(0, ...s).id, 0);
  assert.equal(w.get(0, s[0], 60, s[2]).id, 1);
  assert.ok(s[0] !== 5 || s[2] !== 5);
  assert.equal(Math.max(Math.abs(s[0] - 5), Math.abs(s[2] - 5)), 1);
});
test('there is no spot for a chest outside the saved world', async () => {
  assert.equal((await T.open(files())).spotNear(0, [99999, 20, 0]), null);
});
require('../src/schematic.js');
const N2 = globalThis.PSE.nbt;
const house = () => ({ w: 3, h: 2, l: 2, blocks: Uint16Array.from([1, 0, 54, 4, 4, 4, 20, 20, 20, 0, 0, 0]), data: Uint8Array.from([0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0]),
  tiles: [N2.C({ id: N2.Str('minecraft:chest'), x: N2.I(2), y: N2.I(0), z: N2.I(0), Items: N2.List(10, tags([{ id: 'minecraft:diamond', count: 64, slot: 0 }])) })] });
test('a pasted building is in the world after export and reopen, and copies back out identical', async () => {
  const src = files(), w = await T.open(src);
  assert.equal(w.paste(0, [-38, 40, 21], house()), true);
  const back = await reopen(src, w), c = back.copy(0, [-38, 40, 21], [-36, 41, 22]);
  assert.deepEqual([c.w, c.h, c.l, [...c.blocks], [...c.data]], [3, 2, 2, [...house().blocks], [...house().data]]);
  assert.equal(c.tiles.length, 1);
  assert.deepEqual([c.tiles[0].v.x.v, c.tiles[0].v.y.v, c.tiles[0].v.z.v], [2, 0, 0]);
  assert.equal(c.tiles[0].v.Items.v[0].v.id.v, 'minecraft:diamond');
  assert.ok(back.containers(0).some(t => t.x === -36 && t.y === 40 && t.z === 21));
});
test('a building that crosses a chunk border is one undo', async () => {
  const w = await T.open(files());
  w.paste(0, [15, 40, 15], house());
  assert.equal(w.edits(), 1);
  assert.equal(w.get(0, 17, 40, 15).id, 54);
  w.undo();
  assert.equal(w.get(0, 17, 40, 15).id, 0);
  assert.equal(w.get(0, 15, 40, 15).id, 0);
});
test('the plan for a paste counts what is placed and what it replaces', async () => {
  const w = await T.open(files());
  w.fill(0, [30, 40, 30], [30, 40, 30], 41, 0);
  const p = w.planPaste(0, [30, 40, 30], house());
  assert.deepEqual([p.placed, p.outside, p.replaced], [8, 0, { 41: 1 }]);
  assert.equal(w.edits(), 1);
});
test('empty space in a building leaves the world alone unless asked to clear it', async () => {
  const w = await T.open(files());
  w.fill(0, [31, 40, 30], [31, 40, 30], 41, 0);
  w.paste(0, [30, 40, 30], house());
  assert.equal(w.get(0, 31, 40, 30).id, 41);
  w.undo();
  w.paste(0, [30, 40, 30], house(), { air: true });
  assert.equal(w.get(0, 31, 40, 30).id, 0);
});
test('a building that sticks out of the world is counted and refused', async () => {
  const w = await T.open(files());
  assert.ok(w.planPaste(0, [30, 255, 30], house()).outside > 0);
  assert.equal(w.paste(0, [30, 255, 30], house()), false);
  assert.equal(w.paste(0, [999999, 40, 30], house()), false);
  assert.equal(w.edits(), 0);
});
test('blocks the PS4 does not have are pasted as nothing', async () => {
  const w = await T.open(files());
  w.paste(0, [30, 40, 30], { w: 2, h: 1, l: 1, blocks: Uint16Array.from([900, 1]), data: new Uint8Array(2), tiles: [] });
  assert.deepEqual([w.get(0, 30, 40, 30).id, w.get(0, 31, 40, 30).id], [0, 1]);
});
test('the newer PS4 blocks with ids above 255 are pasted, not dropped', async () => {
  const src = files(), w = await T.open(src);
  w.paste(0, [30, 40, 30], { w: 1, h: 1, l: 1, blocks: Uint16Array.from([312]), data: new Uint8Array(1), tiles: [] });
  assert.equal((await reopen(src, w)).get(0, 30, 40, 30).id, 312);
});
test('previewing a building shows it in place without changing the world', async () => {
  const w = await T.open(files()), at = [5, 40, 7], p = w.preview(0, [-16, -16], [31, 31], { paste: { origin: at, s: house() } });
  assert.deepEqual([...p.copy(0, at, [7, 41, 8]).blocks], [...house().blocks]);
  assert.equal(w.get(0, 5, 40, 7).id, 0);
  assert.equal(w.edits(), 0);
  assert.deepEqual(await w.export(), []);
});
test('a preview looks the same as really pasting, with and without clearing empty space', async () => {
  for (const air of [false, true]) {
    const w = await T.open(files()), at = [5, 12, 7], p = w.preview(0, [-16, -16], [31, 31], { paste: { origin: at, s: house(), air } });
    const seen = p.copy(0, [0, 8, 0], [15, 20, 15]);
    w.paste(0, at, house(), { air });
    const real = w.copy(0, [0, 8, 0], [15, 20, 15]);
    assert.deepEqual([seen.blocks, seen.data], [real.blocks, real.data], 'air ' + air);
  }
});
test('a preview only has the chunks around the spot, and they are tall enough for the building', async () => {
  const w = await T.open(files()), p = w.preview(0, [0, 0], [31, 15], { paste: { origin: [5, 90, 7], s: house() } });
  const chunks = [...p.surfaces(0)];
  assert.deepEqual(chunks.map(c => c.x + ':' + c.z).sort(), ['0:0', '1:0']);
  assert.equal(Math.max(...chunks.find(c => c.x === 0).tops), 91);
  assert.ok(Math.max(...[...w.surfaces(0)].find(c => c.x === 0 && c.z === 0).tops) < 91);
});
test('the original world can still be previewed after it has been edited', async () => {
  const w = await T.open(files());
  w.fill(0, [3, 40, 5], [3, 40, 5], 57, 0);
  assert.equal(w.preview(0, [0, 0], [15, 15], { original: true }).copy(0, [3, 40, 5], [3, 40, 5]).blocks[0], 0);
  assert.equal(w.preview(0, [0, 0], [15, 15]).copy(0, [3, 40, 5], [3, 40, 5]).blocks[0], 57);
});
test('changed() says where the edits are, per dimension', async () => {
  const w = await T.open(files());
  assert.deepEqual(w.changed(), []);
  w.fill(0, [3, 40, 5], [3, 40, 5], 57, 0); w.fill(0, [40, 40, -20], [40, 40, -20], 57, 0);
  assert.deepEqual(w.changed(), [{ dim: 0, lo: [0, -32], hi: [47, 15] }]);
});
test('the world stamp is different after undoing and making another edit, even though the edit count is the same', async () => {
  const w = await T.open(files()), fresh = w.stamp();
  w.fill(0, [3, 40, 5], [3, 40, 5], 57, 0);
  const first = w.stamp();
  assert.notEqual(first, fresh);
  w.undo();
  w.fill(0, [3, 40, 5], [3, 40, 5], 41, 0);
  assert.equal(w.edits(), 1);
  assert.notEqual(w.stamp(), first);
});
test('a moved teleport block keeps its destination, and one undo puts it back', async () => {
  const w = await T.open(files());
  w.teleport(0, [5, 14, 7], [100, 20, -60]);
  assert.equal(w.moveTeleport(0, [5, 14, 7], [9, 15, 2]), true);
  assert.deepEqual(w.gateways(0), [{ pos: [9, 15, 2], to: [100, 20, -60] }]);
  assert.equal(w.get(0, 5, 14, 7).id, 0);
  w.undo();
  assert.deepEqual(w.gateways(0), [{ pos: [5, 14, 7], to: [100, 20, -60] }]);
  assert.equal(w.get(0, 9, 15, 2).id, 0);
});
test('a tall teleport block moves as a whole, also onto its own upper half, and one that sends nowhere yet still does', async () => {
  const w = await T.open(files()), n = w.edits();
  w.teleport(0, [5, 200, 7], [100, 20, -60], 2);
  assert.equal(w.moveTeleport(0, [5, 200, 7], [5, 201, 7]), true);
  assert.deepEqual([200, 201, 202].map(y => w.get(0, 5, y, 7).id), [0, 209, 209]);
  assert.deepEqual(w.gate(0, 5, 202, 7), { pos: [5, 201, 7], tall: 2, to: [100, 20, -60] });
  w.undo();
  assert.deepEqual([w.gate(0, 5, 201, 7).pos, w.edits()], [[5, 200, 7], n + 1]);
  w.fill(0, [9, 201, 7], [9, 201, 7], 1, 0);
  assert.equal(w.moveTeleport(0, [5, 200, 7], [9, 200, 7]), false, 'its upper half has no room there');
  assert.deepEqual([w.gate(0, 5, 200, 7).tall, w.edits()], [2, n + 2]);
  w.teleport(0, [3, 200, 3], [3, 200, 3]);
  w.moveTeleport(0, [3, 200, 3], [4, 210, 4]);
  assert.deepEqual(w.gate(0, 4, 210, 4).to, [4, 210, 4]);
});
test('a teleport block is not moved into another block', async () => {
  const w = await T.open(files());
  w.teleport(0, [5, 14, 7], [1, 2, 3]);
  w.fill(0, [9, 15, 2], [9, 15, 2], 1, 0);
  assert.equal(w.moveTeleport(0, [5, 14, 7], [9, 15, 2]), false);
  assert.equal(w.get(0, 5, 14, 7).id, 209);
});
test('filling only one kind of block leaves the rest of the box alone', async () => {
  const w = await T.open(files()), at = x => w.get(0, x, 40, 30);
  w.paste(0, [30, 40, 30], house());
  const before = [at(30), at(31), at(32)];
  assert.equal(w.fill(0, [30, 40, 30], [32, 41, 31], 41, 0, { id: 1 }), 1);
  assert.deepEqual(at(30), { id: 41, data: 0 });
  assert.deepEqual([at(31), at(32)], before.slice(1));
  // The chest keeps what is in it, and is only dropped when its own block is replaced.
  assert.equal(w.containers(0).some(t => t.x === 32 && t.y === 40 && t.z === 30), true);
  assert.equal(w.fill(0, [30, 40, 30], [32, 41, 31], 0, 0, { id: 54 }), 1);
  assert.equal(w.containers(0).some(t => t.x === 32 && t.y === 40 && t.z === 30), false);
});
test('a colour can be replaced without touching the other colours', async () => {
  const w = await T.open(files());
  w.fill(0, [30, 60, 30], [30, 60, 30], 35, 14);
  w.fill(0, [31, 60, 30], [31, 60, 30], 35, 3);
  assert.equal(w.fill(0, [30, 60, 30], [31, 60, 30], 41, 0, { id: 35, data: 14 }), 1);
  assert.equal(w.get(0, 30, 60, 30).id, 41);
  assert.deepEqual(w.get(0, 31, 60, 30), { id: 35, data: 3 });
});
test('replacing a block that is not there changes nothing', async () => {
  const w = await T.open(files());
  assert.equal(w.fill(0, [30, 40, 30], [32, 41, 31], 41, 0, { id: 57 }), 0);
  assert.equal(w.edits(), 0);
});
test('replacing all changes every block and leaves the air alone', async () => {
  const w = await T.open(files());
  w.fill(0, [30, 60, 30], [30, 60, 30], 35, 14);
  w.fill(0, [31, 60, 30], [31, 60, 30], 1, 0);
  assert.equal(w.fill(0, [30, 60, 30], [32, 60, 30], 41, 0, { id: null }), 2);
  assert.equal(w.get(0, 31, 60, 30).id, 41);
  assert.equal(w.get(0, 32, 60, 30).id, 0);
});
test('air can be the block that is replaced', async () => {
  const w = await T.open(files());
  w.fill(0, [30, 60, 30], [30, 60, 30], 1, 0);
  assert.equal(w.fill(0, [30, 60, 30], [31, 60, 30], 41, 0, { id: 0 }), 1);
  assert.equal(w.get(0, 30, 60, 30).id, 1);
  assert.equal(w.get(0, 31, 60, 30).id, 41);
});
test('several kinds of block can be replaced at once', async () => {
  const w = await T.open(files());
  [1, 3, 57].forEach((id, i) => w.fill(0, [30 + i, 60, 30], [30 + i, 60, 30], id, 0));
  assert.equal(w.fill(0, [30, 60, 30], [33, 60, 30], 41, 0, [{ id: 1 }, { id: 57 }, { id: 0 }]), 3);
  assert.deepEqual([30, 31, 32, 33].map(x => w.get(0, x, 60, 30).id), [41, 3, 41, 41]);
});
test('a change can be kept to one part of the box', async () => {
  const count = async part => (await T.open(files())).fill(0, [30, 60, 30], [34, 63, 34], 41, 0, null, part);
  assert.deepEqual(await Promise.all(['all', 'walls', 'floor', 'top', 'shell', 'inside'].map(count)), [100, 64, 25, 25, 82, 18]);
});
test('a chest outside the changed part keeps what is in it', async () => {
  const w = await T.open(files());
  w.paste(0, [30, 40, 30], house());
  w.fill(0, [30, 39, 30], [32, 41, 31], 41, 0, null, 'floor');
  assert.equal(w.containers(0).some(t => t.x === 32 && t.y === 40 && t.z === 30), true);
});
test('replacing a variant finds it however it is turned', async () => {
  const w = await T.open(files());
  w.fill(0, [30, 60, 30], [30, 60, 30], 17, 9);
  w.fill(0, [31, 60, 30], [31, 60, 30], 17, 2);
  assert.equal(w.fill(0, [30, 60, 30], [31, 60, 30], 41, 0, { id: 17, data: 1, mask: 3 }), 1);
  assert.deepEqual(w.get(0, 31, 60, 30), { id: 17, data: 2 });
});
test('a spawner block keeps its spawn data through export and reopen, and one undo removes it', async () => {
  const N = PSE.nbt, src = files(), w = await T.open(src);
  const fields = { EntityId: N.Str('minecraft:item'), SpawnData: N.C({ id: N.Str('minecraft:item'), Item: N.C({ id: N.Str('minecraft:diamond'), Count: N.B(1), Damage: N.S(0) }) }), MinSpawnDelay: N.S(100) };
  assert.equal(w.spawner(0, [5, 14, 9], fields), true);
  const out = await w.export(), again = await T.open(src.map(f => out.find(o => o.name === f.name) || f));
  assert.equal(again.get(0, 5, 14, 9).id, 52);
  const t = again.spawnerAt(0, 5, 14, 9);
  assert.deepEqual([t.SpawnData.v.id.v, t.SpawnData.v.Item.v.id.v, t.MinSpawnDelay.v], ['minecraft:item', 'minecraft:diamond', 100]);
  w.undo();
  assert.equal(w.get(0, 5, 14, 9).id, 0);
  assert.equal(w.spawnerAt(0, 5, 14, 9), null);
});
test('a hopper and a chest keep their tiles through export and reopen', async () => {
  const N = PSE.nbt, src = files(), w = await T.open(src);
  assert.equal(w.tileBlock(0, [8, 14, 9], 54, 4, 'minecraft:chest', { Items: N.List(10, []) }), true);
  assert.equal(w.tileBlock(0, [8, 15, 9], 154, 0, 'minecraft:hopper', { Items: N.List(10, []), TransferCooldown: N.I(0) }), true);
  const out = await w.export(), again = await T.open(src.map(f => out.find(o => o.name === f.name) || f));
  assert.deepEqual([again.get(0, 8, 14, 9), again.get(0, 8, 15, 9)], [{ id: 54, data: 4 }, { id: 154, data: 0 }]);
  w.undo(); w.undo();
  assert.equal(w.get(0, 8, 14, 9).id, 0);
});
test('a preview answers which block is somewhere, the same as its copy shows', async () => {
  const w = await T.open(files()), s = house(), a = [0, 38, 0], b = [20, 60, 20];
  const before = w.get(0, 3, 40, 5);
  w.fill(0, [3, 40, 5], [3, 40, 5], 41, 0);
  for (const o of [{}, { original: true }, { paste: { origin: [5, 40, 7], s } }, { paste: { origin: [5, 40, 7], s, air: true } }]) {
    const p = w.preview(0, [-1e6, -1e6], [1e6, 1e6], o), c = p.copy(0, a, b);
    for (let y = 0; y < c.h; y++) for (let z = 0; z < c.l; z++) for (let x = 0; x < c.w; x++) {
      const i = (y * c.l + z) * c.w + x, g = p.get(0, x + a[0], y + a[1], z + a[2]);
      if (g.id !== c.blocks[i] || (g.id && g.data !== c.data[i])) assert.fail(`${JSON.stringify(Object.keys(o))} ${x},${y},${z}: ${g.id}:${g.data} is not ${c.blocks[i]}:${c.data[i]}`);
    }
  }
  assert.equal(w.preview(0, [0, 0], [1, 1], { original: true }).get(0, 3, 40, 5).id, before.id);
  assert.equal(w.preview(0, [0, 0], [1, 1]).get(0, 3, 40, 5).id, 41);
  assert.equal(w.preview(0, [0, 0], [1, 1]).get(0, 1e5, 40, 1e5).id, 0);
});
require('../src/shapes.js');
const SH = PSE.shapes, MIX = [{ id: 155, data: 1, pct: 50 }, { id: 169, data: 0, pct: 30 }, { id: 0, data: 0, pct: 20 }];
const lo = [28, 38, 28], hi = [40, 46, 42], SIZE = [13, 9, 15];
test('a shape fills just its own cells with its mix, and one undo takes it back', async () => {
  const w = await T.open(files());
  w.fill(0, lo, hi, 3, 0);
  const steps = w.edits(), before = w.copy(0, lo, hi), s = SH.build(SH.mask('sphere', SIZE, { hollow: true, empty: true }), SIZE, MIX, { seed: 4 });
  assert.equal(w.fill(0, lo, hi, null, 0, null, s), s.mask.filter(v => v).length);
  const now = w.copy(0, lo, hi);
  s.mask.forEach((m, i) => assert.deepEqual([now.blocks[i], now.data[i]], m ? [s.blocks[i], s.data[i]] : [3, 0]));
  assert.equal(w.edits(), steps + 1);
  w.undo();
  assert.deepEqual(w.copy(0, lo, hi).blocks, before.blocks);
});
test('what is shown before a shape is filled is what ends up in the world', async () => {
  const w = await T.open(files());
  w.fill(0, lo, hi, 3, 0);
  const s = SH.build(SH.mask('dome', SIZE, { hollow: true, empty: true }), SIZE, MIX, { seed: 9 }), p = w.preview(0, [16, 16], [63, 63], { paste: { origin: lo, s } });
  const shown = p.copy(0, lo, hi), one = p.get(0, 34, 40, 35);
  w.fill(0, lo, hi, null, 0, null, s);
  assert.deepEqual(shown.blocks, w.copy(0, lo, hi).blocks); assert.deepEqual(shown.data, w.copy(0, lo, hi).data);
  assert.deepEqual(one, w.get(0, 34, 40, 35));
});
test('replacing and clearing with a shape stay inside it', async () => {
  const w = await T.open(files()), s = SH.build(SH.mask('cylinder', SIZE, { hollow: true, empty: true }), SIZE, MIX.slice(0, 2), { seed: 2 });
  w.fill(0, lo, hi, 3, 0); w.fill(0, lo, [40, 42, 42], 5, 2);
  w.fill(0, lo, hi, null, 0, { id: 5 }, s);
  const now = w.copy(0, lo, hi), low = 13 * 15 * 5;
  s.mask.forEach((m, i) => assert.equal(now.blocks[i], i >= low ? 3 : m === 1 ? s.blocks[i] : 5));
  w.fill(0, lo, hi, 0, 0, null, s);
  w.copy(0, lo, hi).blocks.forEach((id, i) => assert.equal(id === 0, s.mask[i] > 0));
});
test('a shape over a chest takes its contents away, a shape beside it does not', async () => {
  const w = await T.open(files()), chest = () => w.containers(0).some(t => t.x === 32 && t.y === 40 && t.z === 30);
  w.paste(0, [30, 40, 30], house());
  const go = shape => w.fill(0, [30, 39, 30], [32, 41, 31], null, 0, null, SH.build(SH.mask(shape, [3, 3, 2]), [3, 3, 2], MIX.slice(0, 1)));
  go('floor'); assert.equal(chest(), true);
  go('box'); assert.equal(chest(), false);
});
test('a shape that reaches under or over the world keeps its place', async () => {
  const w = await T.open(files()), size = [3, 4, 3], s = SH.build(SH.mask('floor', size), size, MIX.slice(0, 1));
  assert.equal(w.fill(0, [30, -2, 30], [32, 1, 32], null, 0, null, s), 0);
  s.mask.fill(1, 27); s.blocks.fill(41, 27);
  assert.equal(w.fill(0, [30, -2, 30], [32, 1, 32], null, 0, null, s), 9);
  assert.equal(w.get(0, 31, 1, 31).id, 41);
});
test('a tall solid mix fits in its chunks, and reads back after export', async () => {
  const src = files(), w = await T.open(src), size = [32, 190, 32], to = [15, 249, 15], from = [-16, 60, -16];
  const list = [155, 169, 17, 235, 1, 4, 48, 98].map(id => ({ id, data: 0, pct: 12.5 })), s = SH.build(SH.mask('box', size), size, list, { pattern: 'speckle', seed: 3 });
  assert.equal(w.fill(0, from, to, null, 0, null, s), 32 * 190 * 32);
  const now = w.copy(0, from, to);
  assert.deepEqual(now.blocks, s.blocks); assert.deepEqual(now.data, s.data);
  const out = await w.export(), again = await T.open(src.map(f => out.find(o => o.name === f.name) || f));
  assert.deepEqual(again.copy(0, from, to).blocks, s.blocks);
  // A block set in such a chunk later leaves the rest as it is.
  again.fill(0, [0, 100, 0], [0, 100, 0], 57, 0);
  assert.equal(again.get(0, 0, 100, 0).id, 57); assert.equal(again.get(0, 1, 100, 0).id, now.blocks[(40 * 32 + 16) * 32 + 17]);
});
test('the ground of a preview is the top block of every column, whatever shape the building has', async () => {
  const w = await T.open(files()), size = { w: 21, h: 9, l: 19 };
  w.fill(0, [0, 38, 0], [6, 48, 6], 35, 1);
  for (const [air, mask, y0] of [[false, false, 36], [true, false, 36], [false, true, 36], [false, false, 90], [false, true, 40]]) {
    const n = size.w * size.h * size.l, s = { ...size, blocks: new Uint16Array(n), data: new Uint8Array(n), tiles: [], ...(mask ? { mask: new Uint8Array(n) } : {}) };
    for (let y = 0; y < s.h; y++) for (let z = 0; z < s.l; z++) for (let x = 0; x < s.w; x++) {
      const o = (y * s.l + z) * s.w + x, r = Math.hypot(x - 10, z - 9) + y;
      if (r < 7) s.blocks[o] = 57; if (mask && r < 9) s.mask[o] = r < 7 ? 1 : 3;
    }
    const p = w.preview(0, [-40, -40], [60, 60], { paste: { origin: [-5, y0, -4], s, air } }), plain = new Map([...w.preview(0, [-40, -40], [60, 60]).surfaces(0)].map(c => [c.x + ',' + c.z, c]));
    let apart = 0;
    for (const c of p.surfaces(0)) {
      if (c === plain.get(c.x + ',' + c.z)) { apart++; continue; }
      for (let i = 0; i < 256; i++) {
        const x = c.x * 16 + (i & 15), z = c.z * 16 + (i >> 4); let y = 255;
        while (y >= 0 && !p.get(0, x, y, z).id) y--;
        assert.deepEqual([c.tops[i], c.ids[i]], [y, y < 0 ? 0 : p.get(0, x, y, z).id], [air, mask, y0, x, z].join());
      }
    }
    assert.ok(apart > 10, 'chunks the building does not touch are the same ones as before');
  }
});
test('the top of a tall plant is read as the kind of the half under it', async () => {
  const w = await T.open(files());
  w.fill(0, [3, 100, 5], [3, 100, 5], 175, 2);
  w.fill(0, [3, 101, 5], [3, 101, 5], 175, 8);
  const c = [...w.surfaces(0)].find(c => c.x === 0 && c.z === 0), i = 5 * 16 + 3;
  assert.deepEqual([c.tops[i], c.ids[i], c.datas[i]], [101, 175, 10]);
});
test('a roof of bedrock can be looked under, and stays in the save', async () => {
  const w = await T.open(files()), dim = 0, all = [[-1e6, -1e6], [1e6, 1e6]];
  assert.equal(w.under(dim), 255, 'no roof');
  const [x, z] = w.places(dim).next().value, X = x * 16, Z = z * 16;
  // Only one chunk gets the roof, so only that one is asked about.
  w.fill(dim, [X, 100, Z], [X + 15, 127, Z + 15], 0, 0);
  w.fill(dim, [X, 123, Z], [X + 15, 127, Z + 15], 7, 0);
  w.fill(dim, [X, 110, Z], [X + 15, 122, Z + 15], 87, 0);
  w.fill(dim, [X + 2, 105, Z + 2], [X + 2, 105, Z + 2], 89, 0);
  const seen = max => [...w.preview(dim, ...all, { max }).surfaces()].find(c => c.x === x && c.z === z), o = 2 * 16 + 2;
  assert.equal(seen(255).tops[o], 127);
  assert.equal(seen(122).tops[o], 122); assert.equal(seen(122).ids[o], 87);
  assert.equal(seen(109).tops[o], 105); assert.equal(seen(109).ids[o], 89);
  const flat = [...w.columns(dim, () => true, 109)].find(c => c.x === x && c.z === z);
  assert.equal(flat.tops[o], 105); assert.equal(flat.ids[o], 89);
  const v = w.preview(dim, ...all, { max: 109 });
  assert.equal(v.get(dim, X + 2, 123, Z + 2).id, 0); assert.equal(v.get(dim, X + 2, 105, Z + 2).id, 89);
  const c = v.copy(dim, [X, 100, Z], [X + 15, 127, Z + 15]);
  assert.ok(c.blocks.subarray(10 * 256).every(b => b === 0)); assert.equal(c.blocks[5 * 256 + 2 * 16 + 2], 89);
  assert.notEqual(v.signature(dim, x, z), w.preview(dim, ...all, { max: 90 }).signature(dim, x, z));
  // The world itself is as it was.
  assert.equal(w.get(dim, X + 2, 123, Z + 2).id, 7);
  assert.equal([...w.surfaces(dim)].find(k => k.x === x && k.z === z).tops[o], 127);
  // A building above the limit is not shown, one across it is cut.
  const s = { w: 1, h: 4, l: 1, blocks: new Uint16Array(4).fill(1), data: new Uint8Array(4), tiles: [] };
  const p = w.preview(dim, ...all, { max: 109, paste: { origin: [X + 2, 108, Z + 2], s } });
  assert.equal([...p.surfaces()].find(k => k.x === x && k.z === z).tops[o], 109);
  assert.deepEqual([108, 109, 110].map(y => p.get(dim, X + 2, y, Z + 2).id), [1, 1, 0]);
  assert.deepEqual([...p.copy(dim, [X + 2, 107, Z + 2], [X + 2, 111, Z + 2]).blocks], [0, 1, 1, 0, 0]);
});
test('the height to look under a roof is found for a hollow Nether and a natural one', async () => {
  const w = await T.open(files()), dim = 0, spots = [...w.places(dim)];
  const layer = (lo, hi, id, every = 1) => { for (const [x, z] of spots) for (let i = 0; i < 16; i += every) w.fill(dim, [x * 16 + i, lo, z * 16], [x * 16 + i, hi, z * 16 + 15], id, 0); };
  layer(5, 127, 0); layer(123, 127, 7);
  assert.equal(w.under(dim), 122, 'hollow');
  // Bedrock down one side in every sixteen is a wall; rock under the roof, half open from 95 down, is what a natural one has.
  layer(96, 122, 87); layer(40, 95, 87, 2); 
  assert.equal(w.under(dim), 95, 'natural');
});
test('changing where a teleport block sends leaves one destination, and one undo brings the old one back', async () => {
  const w = await T.open(files());
  w.teleport(0, [5, 14, 7], [1, 2, 3]);
  assert.equal(w.teleport(0, [5, 14, 7], [40, 50, 60]), true);
  assert.deepEqual(w.gateways(0), [{ pos: [5, 14, 7], to: [40, 50, 60] }]);
  w.undo();
  assert.deepEqual(w.destination(0, 5, 14, 7), [1, 2, 3]);
  w.redo();
  assert.deepEqual(w.destination(0, 5, 14, 7), [40, 50, 60]);
});
test('a teleport block can be two blocks tall, and both halves are one thing', async () => {
  const w = await T.open(files()), one = [5, 200, 7], up = [5, 201, 7], id = p => w.get(0, ...p).id;
  assert.equal(w.teleport(0, one, [100, 20, -60], 2), true);
  assert.equal(w.edits(), 1);
  for (const p of [one, up]) assert.deepEqual(w.gate(0, ...p), { pos: one, tall: 2, to: [100, 20, -60] });
  const again = await T.open(await w.export());
  assert.deepEqual(again.gate(0, ...up), { pos: one, tall: 2, to: [100, 20, -60] }, 'also after export and reopen');
  // Another place to go, and one block again: one step each.
  w.teleport(0, one, [1, 2, 3], 2);
  assert.deepEqual([w.destination(0, ...one), w.destination(0, ...up), w.edits()], [[1, 2, 3], [1, 2, 3], 2]);
  w.teleport(0, one, [1, 2, 3], 1);
  assert.deepEqual([w.gate(0, ...one), id(up), w.gate(0, ...up), w.edits()], [{ pos: one, tall: 1, to: [1, 2, 3] }, 0, null, 3]);
  w.undo();
  assert.deepEqual(w.gate(0, ...up), { pos: one, tall: 2, to: [1, 2, 3] }, 'one undo brings the upper half back');
  w.undo(); w.undo();
  assert.deepEqual([id(one), id(up), w.gateways(0).filter(g => g.pos[1] >= 200).length], [0, 0, 0]);
});
test('two teleport blocks on top of each other that send to different places stay apart', async () => {
  const w = await T.open(files());
  w.teleport(0, [5, 200, 7], [1, 2, 3]); w.teleport(0, [5, 201, 7], [4, 5, 6]);
  assert.deepEqual([w.gate(0, 5, 200, 7).tall, w.gate(0, 5, 201, 7).pos, w.gate(0, 5, 201, 7).tall], [1, [5, 201, 7], 1]);
  assert.equal(w.teleport(0, [5, 255, 7], [1, 2, 3], 2), false, 'there is nothing over 255');
});
test('making a teleport block short undoes in one step, with the light it changed in the chunks beside it', async () => {
  require('../src/legacychunk.js');
  const w = await T.open(files()), [cx, cz] = [...w.places(0)].find(([x, z]) => w.get(0, x * 16 - 1, 200, z * 16) && w.get(0, x * 16, 200, z * 16 - 1)), p = [cx * 16, 200, cz * 16];
  w.teleport(0, p, [1, 2, 3], 2);
  const bytes = () => [...w.rawChunks()].map(c => Buffer.from(c.raw).toString('base64')).sort().join(), was = bytes();
  w.teleport(0, p, [1, 2, 3], 1);
  assert.notEqual(bytes(), was);
  w.undo();
  assert.ok(bytes() === was);
});
test('a very big fill is lit in parts, as a small one is, and sets the heights', async () => {
  require('../src/legacychunk.js');
  const L = PSE.legacychunk, w = await T.open(files()), places = [...w.places(0)], xs = places.map(p => p[0]), zs = places.map(p => p[1]);
  const lights = () => new Map([...w.rawChunks()].filter(c => c.dim === 0).map(c => { const d = L.decode(c.raw); return [c.x + ',' + c.z, d]; })), was = lights();
  assert.ok(places.length > 400);
  w.fill(0, [Math.min(...xs) * 16, 230, Math.min(...zs) * 16], [Math.max(...xs) * 16 + 15, 230, Math.max(...zs) * 16 + 15], 1, 0);
  const now = lights(), key = [...now.keys()].find(k => { const [x, z] = k.split(',').map(Number); return [-1, 0, 1].every(i => [-1, 0, 1].every(j => now.has(x + i + ',' + (z + j)))); });
  // In a chunk with others around it, it is dark right under a roof of stone at 230, and the open sky above it.
  assert.equal(now.get(key).sky[231 * 256 + 120], 15); assert.ok(now.get(key).sky[229 * 256 + 120] < was.get(key).sky[229 * 256 + 120]);
  assert.deepEqual([...now.get(key).heights], [...L.heights(now.get(key).blocks)]);
});
test('a region file that claims an impossible size is refused, and an empty one has no chunks', async () => {
  const bad = new Uint8Array(8); new DataView(bad.buffer).setUint32(0, 0xfffffff0, true);
  await assert.rejects(T.open([{ name: 'GAMEDATA_00000000', bytes: bad }]), /damaged/);
  assert.equal([...(await T.open([{ name: 'GAMEDATA_00000000', bytes: new Uint8Array(0) }])).places(0)].length, 0);
});
