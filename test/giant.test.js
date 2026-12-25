// Giants are only placed by hand. On a PS4 no spawner makes one (tried 2026-12-25), and their own look is broken, so one can be unseen with only its armor showing.
const { test } = require('node:test');
const assert = require('node:assert');
globalThis.window = globalThis;
for (const f of ['../src/nbt', '../src/gamerules', '../data/catalog', '../data/textures', '../data/blocktex', '../src/variants', '../src/mesh', '../src/items', '../ui/blocks', '../src/itemlist', '../src/eggs', '../src/players', '../src/entities', '../src/generators']) require(f + '.js');
const N = PSE.nbt, P = PSE.players, E = PSE.entities;
test('a zombie becomes a giant and back, with what it wears and its name', () => {
  const c = { chunks: [] }, ref = E.add(c, { id: 'minecraft:zombie', pos: [1, 70, 2], name: 'Bob', baby: true, gear: { head: { id: 'minecraft:diamond_helmet', count: 1, damage: 0 } } });
  ref.v.Health = N.F(20);
  ref.v.Attributes = N.List(10, [N.C({ Name: N.Str('generic.movementSpeed'), Base: N.D(.23) })]);
  assert.equal(E.options(ref).giant, false);
  E.setOptions(ref, { giant: true });
  assert.equal(ref.v.id.v, 'minecraft:giant');
  assert.equal(E.options(ref).giant, true);
  assert.equal(ref.v.IsBaby, undefined);
  // The game gives a mob without these its own: a giant has 50 hearts.
  assert.equal(ref.v.Health, undefined);
  assert.equal(ref.v.Attributes, undefined);
  assert.equal(E.options(ref).maxHealth, 100);
  assert.equal(E.gear(ref).head.id, 'minecraft:diamond_helmet');
  assert.equal(E.options(ref).name, 'Bob');
  E.setOptions(ref, { giant: false });
  assert.equal(ref.v.id.v, 'minecraft:zombie');
});
test('hearts of its own stay when a zombie becomes a giant', () => {
  const ref = E.add({ chunks: [] }, { id: 'minecraft:zombie', pos: [0, 70, 0], health: 300 });
  E.setOptions(ref, { giant: true });
  assert.equal(ref.v.Health.v, 300);
  assert.equal(P.maxHealth(ref.v), 300);
  assert.deepEqual(['zombie', 'giant', 'husk', 'pig'].map(x => E.canGiant('minecraft:' + x)), [true, true, false, false]);
});
test('an unseen giant shows only its armor: it has the effect, as the switch of an armor stand does nothing for it', () => {
  const ref = E.add({ chunks: [] }, { id: 'minecraft:giant', pos: [0, 70, 0] }), effects = () => (ref.v.ActiveEffects?.v || []).map(e => Number(e.v.Id.v));
  ref.v.ActiveEffects = N.List(10, [N.C({ Id: N.B(5), Amplifier: N.B(1), Duration: N.I(600), Ambient: N.B(0), ShowParticles: N.B(1) })]);
  assert.equal(E.options(ref).Invisible, false);
  E.setOptions(ref, { Invisible: true });
  assert.deepEqual(effects(), [5, 14]); assert.equal(E.options(ref).Invisible, true); assert.equal(ref.v.Invisible, undefined);
  assert.equal(ref.v.ActiveEffects.v[1].v.Duration.v, 2000000000); assert.equal(ref.v.ActiveEffects.v[1].v.ShowParticles.v, 0);
  E.setOptions(ref, { Invisible: false });
  assert.deepEqual(effects(), [5]);
  E.setOptions(ref, { Invisible: true }); E.setOptions(ref, { giant: false });
  assert.deepEqual(effects(), [5], 'a zombie again is seen again');
});
test('no loadout has a giant spawner, as nothing comes out of one', () => {
  require('../src/generators.js'); require('../src/modded.js');
  assert.ok(!JSON.stringify(PSE.modded.boxes()).includes('minecraft:giant'));
});
