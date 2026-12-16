const { test } = require('node:test');
const assert = require('node:assert');
globalThis.window = globalThis;
require('../data/catalog.js');
require('../src/variants.js');
const tip = it => PSE.variants.tooltip(it).map(l => `${l.kind}: ${l.text}`);
test('a plain item shows its name and id', () => {
  assert.deepEqual(tip({ id: 'minecraft:golden_carrot' }), ['name: Golden carrot', 'id: minecraft:golden_carrot']);
});
test('a renamed, enchanted, worn sword shows all of it', () => {
  assert.deepEqual(tip({ id: 'minecraft:diamond_sword', damage: 1461, name: '§cEqq blade', lore: ['for pvp'], ench: [{ id: 16, lvl: 5 }, { id: 17, lvl: 1000 }] }),
    ['name: §cEqq blade', 'ench: Sharpness V', 'ench: Smite 1000', 'lore: for pvp', 'info: Durability: 100 / 1561', 'id: minecraft:diamond_sword']);
});
test('unbreakable is said', () => {
  assert.ok(tip({ id: 'minecraft:bow', unbreakable: true }).includes('info: Unbreakable'));
});
test('a colored block says which color', () => {
  assert.equal(tip({ id: 'minecraft:wool', damage: 14 })[0], 'name: Wool (Red)');
});
test('potion effects show their level and time', () => {
  assert.ok(tip({ id: 'minecraft:potion', potion: [{ id: 1, amp: 1, ticks: 36000 }] }).includes('effect: Speed II (30:00)'));
});
test('a shulker lists what is inside and counts the rest', () => {
  const inside = [{ id: 'minecraft:golden_apple', count: 64 }, { id: 'minecraft:bow', count: 1, name: 'Sniper' }, ...Array.from({ length: 6 }, () => ({ id: 'minecraft:arrow', count: 2 }))];
  const t = tip({ id: 'minecraft:lime_shulker_box', inside });
  assert.deepEqual(t.filter(l => l.startsWith('inside')), ['inside: Golden apple x64', 'inside: Sniper', 'inside: Arrow x2', 'inside: Arrow x2', 'inside: Arrow x2', 'inside: and 3 more']);
});
test('a map says its number', () => {
  assert.ok(tip({ id: 'minecraft:filled_map', damage: 7 }).includes('info: Map #7'));
});
test('the item tooltip has its own class, so its styles do not land on the ? help buttons', () => {
  const read = p => require('node:fs').readFileSync(require('node:path').join(__dirname, '..', p), 'utf8');
  const item = /const tip = h\('div', \{ className: '([^']+)'/.exec(read('ui/kit.js'))[1];
  const help = /className: '([^']+)' \}, b, h\('span', \{ role: 'tooltip'/.exec(read('ui/pages.js'))[1];
  assert.notEqual(item, help);
  assert.match(read('ui/app.css'), new RegExp(`^\\.${item}\\{position:fixed`, 'm'));
});
