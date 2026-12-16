const { test } = require('node:test');
const assert = require('node:assert');
for (const m of ['nbt', 'players']) require('../src/' + m + '.js');
const N = PSE.nbt, P = PSE.players;
const item = (slot, id, damage = 0) => N.C({ Slot: N.B(slot), id: N.Str(id), Count: N.B(1), Damage: N.S(damage) });
const player = items => N.write('', N.C({ Inventory: N.List(items.length ? 10 : 0, items) }));
test('the map goes into the first empty slot, with its number', () => {
  const out = P.giveMap(player([item(0, 'minecraft:stone'), item(2, 'minecraft:dirt')]), 7);
  const m = P.read(out).items.find(i => i.id === 'minecraft:filled_map');
  assert.deepEqual([m.slot, m.damage, m.count], [1, 7, 1]);
  assert.equal(P.read(out).items.length, 3);
});
test('a player with no inventory tag gets one', () => {
  const out = P.giveMap(N.write('', N.C({})), 0);
  assert.equal(P.read(out).items[0].id, 'minecraft:filled_map');
});
test('armor slots do not count as room', () => {
  const full = Array.from({ length: 36 }, (_, i) => item(i, 'minecraft:stone'));
  assert.equal(P.giveMap(player(full), 3), null);
  full.pop();
  assert.ok(P.giveMap(player([...full, item(103, 'minecraft:diamond_helmet')]), 3));
});
test('hasMap looks for that exact map, by name or old number id', () => {
  const b = player([item(4, 'minecraft:filled_map', 2), item(5, '358', 9)]);
  assert.deepEqual([2, 9, 3].map(n => P.hasMap(b, n)), [true, true, false]);
});
