const test = require('node:test'), assert = require('node:assert');
const h = require('./helpers');
const ME = 'P_f46412fa5639_398135474_EQQX2.dat';
const me = async () => (await h.open()).get(ME);
test('writing back what was read changes nothing, for all 80 players', async () => {
  const a = await h.open(), names = a.names().filter(n => /^[PN]_/.test(n));
  assert.equal(names.length, 80);
  for (const n of names) {
    let b = a.get(n); const r = PSE.players.read(b);
    let o = PSE.players.setItems(b, 'Inventory', r.items);
    o = PSE.players.setItems(o, 'EnderItems', r.ender);
    if (r.hasInventory && r.hasEnder) assert.ok(h.same(o, b), n);
  }
});
test('reads the known test kit', async () => {
  const r = PSE.players.read(await me());
  const sword = r.items.find(i => i.slot === 1);
  assert.equal(sword.name, 'Sharp 1000');
  assert.deepEqual(sword.ench, [{ id: 16, lvl: 1000 }]);
  assert.deepEqual(r.items.find(i => i.slot === 4).potion, [{ id: 1, amp: 1, ticks: 36000 }]);
  assert.deepEqual(r.effects, [{ id: 16, amp: 0, ticks: 2147483647 }]);
});
test('a missing Inventory list is created', () => {
  const N = PSE.nbt, b = N.write('', N.C({ XpLevel: N.I(0) }));
  const o = PSE.players.setItems(b, 'Inventory', [{ slot: 0, id: 'minecraft:glass', count: 1 }]);
  assert.equal(PSE.players.read(o).items[0].id, 'minecraft:glass');
});
test('out-of-range numbers are clamped', async () => {
  const o = PSE.players.setItems(await me(), 'Inventory', [{ slot: 0, id: 'minecraft:stick', count: 500, ench: [{ id: 19, lvl: 99999 }] }]);
  const i = PSE.players.read(o).items[0];
  assert.equal(i.count, 127); assert.equal(i.ench[0].lvl, 1000);
});
test('renaming a shulker box keeps its contents', async () => {
  const b = await me(), r = PSE.players.read(b), box = r.ender[0];
  const inside = box.raw.v.tag.v.BlockEntityTag;
  box.name = '§6Loot'; box.lore = ['line one'];
  const after = PSE.players.read(PSE.players.setItems(b, 'EnderItems', r.ender)).ender[0];
  assert.equal(after.name, '§6Loot'); assert.deepEqual(after.lore, ['line one']);
  assert.deepEqual(after.raw.v.tag.v.BlockEntityTag, inside);
});
test('bytes after the NBT root are preserved', async () => {
  const b = await me(), tail = b.subarray(PSE.nbt.read(b).end);
  assert.ok(tail.length > 0);
  const o = PSE.players.setItems(b, 'Inventory', []);
  assert.ok(h.same(o.subarray(PSE.nbt.read(o).end), tail));
});
test('position, stats and effects can be set', async () => {
  let o = PSE.players.setPos(await me(), [10, 70, -20]);
  o = PSE.players.setStats(o, { health: 200, maxHealth: 200, xp: 50 });
  o = PSE.players.setEffects(o, [{ id: 1, amp: 2, ticks: 600 }]);
  const r = PSE.players.read(o);
  assert.deepEqual(r.pos, [10, 70, -20]);
  assert.deepEqual([r.health, r.maxHealth, r.xp], [200, 200, 50]);
  assert.deepEqual(r.effects, [{ id: 1, amp: 2, ticks: 600 }]);
});
test('clear empties inventory and only touches the ender chest when asked', async () => {
  const b = await me(), n = PSE.players.read(b).ender.length;
  let r = PSE.players.read(PSE.players.clear(b, { ender: false }));
  assert.equal(r.items.length, 0); assert.equal(r.ender.length, n);
  r = PSE.players.read(PSE.players.clear(b, { ender: true }));
  assert.equal(r.ender.length, 0);
});
test('privileges are read from the bit field', async () => {
  const N = PSE.nbt, mk = v => N.write('', N.C({ GamePrivileges: N.I(v) }));
  const mod = PSE.players.read(mk(129552)).priv;
  assert.deepEqual([mod.moderator, mod.creative, mod.doors, mod.chests, mod.teleport, mod.mine], [true, true, true, true, true, true]);
  const visitor = PSE.players.read(mk(1035)).priv;
  assert.deepEqual([visitor.moderator, visitor.mine, visitor.build, visitor.pvp, visitor.mobs, visitor.animals], [false, false, false, false, true, false]);
});
test('saving privileges unchanged keeps the exact number, including unknown bits', () => {
  const N = PSE.nbt, b = N.write('', N.C({ GamePrivileges: N.I(125456 | (1 << 28)) }));
  assert.ok(h.same(PSE.players.setPrivileges(b, PSE.players.read(b).priv), b));
});
test('giving mod changes only the moderator bit', () => {
  const N = PSE.nbt, b = N.write('', N.C({ GamePrivileges: N.I(1035) }));
  const o = PSE.players.setPrivileges(b, { moderator: true });
  assert.equal(N.read(o).tag.v.GamePrivileges.v, 1035 | 16);
});
test('build and creative also update the matching abilities', async () => {
  const o = PSE.players.setPrivileges(await me(), { build: false, creative: true });
  const ab = PSE.nbt.read(o).tag.v.abilities.v;
  assert.deepEqual([ab.mayBuild.v, ab.instabuild.v, ab.mayfly.v, ab.invulnerable.v], [0, 1, 1, 1]);
});
test('the dimension a player is in is read', () => {
  const N = PSE.nbt;
  assert.equal(PSE.players.read(N.write('', N.C({ Dimension: N.I(-1) }))).dim, -1);
});
test('flying and no damage are also given in the abilities, and creative keeps them', () => {
  const N = PSE.nbt, b = N.write('', N.C({ GamePrivileges: N.I(0), abilities: N.C({ mayfly: N.B(0), invulnerable: N.B(0), instabuild: N.B(0), mayBuild: N.B(1) }) }));
  const ab = o => Object.fromEntries(Object.entries(N.read(o).tag.v.abilities.v).map(([k, t]) => [k, t.v]));
  let o = PSE.players.setPrivileges(b, { fly: true, invulnerable: true });
  assert.deepEqual(ab(o), { mayfly: 1, invulnerable: 1, instabuild: 0, mayBuild: 1 });
  o = PSE.players.setPrivileges(PSE.players.setPrivileges(o, { creative: true }), { creative: false });
  assert.deepEqual(ab(o), { mayfly: 1, invulnerable: 1, instabuild: 0, mayBuild: 1 });
  o = PSE.players.setPrivileges(o, { fly: false, invulnerable: false });
  assert.deepEqual(ab(o), { mayfly: 0, invulnerable: 0, instabuild: 0, mayBuild: 1 });
});
