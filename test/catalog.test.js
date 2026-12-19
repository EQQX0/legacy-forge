const test = require('node:test'), assert = require('node:assert');
require('../data/catalog.js'); require('../data/textures.js'); require('../src/gamerules.js');
// Items on the Minecraft Wiki's Legacy Console data values page.
const WIKI = 'bowl mushroom_stew wheat_seeds wheat flint porkchop wooden_door iron_door brick clay_ball reeds paper book chest_minecart furnace_minecart glowstone_dust sugar repeater pumpkin_seeds melon_seeds beef chicken rotten_flesh gold_nugget nether_wart glass_bottle spider_eye fermented_spider_eye blaze_powder magma_cream cauldron speckled_melon writable_book written_book flower_pot carrot potato baked_potato poisonous_potato carrot_on_a_stick pumpkin_pie firework_charge enchanted_book comparator netherbrick tnt_minecart hopper_minecart prismarine_shard prismarine_crystals rabbit cooked_rabbit rabbit_stew rabbit_foot rabbit_hide iron_horse_armor golden_horse_armor diamond_horse_armor command_block_minecart mutton cooked_mutton end_crystal spruce_door birch_door jungle_door acacia_door dark_oak_door chorus_fruit_popped beetroot beetroot_seeds beetroot_soup dragon_breath spectral_arrow tipped_arrow spruce_boat birch_boat jungle_boat acacia_boat dark_oak_boat shulker_shell iron_nugget leather_horse_armor turtle_shell_piece turtle_helmet kelp dried_kelp fish_bucket salmon_bucket puffer_bucket tropical_bucket nautilus_core nautilus phantom_membrane sign_spruce sign_birch sign_acacia sign_jungle sign_dark_oak banner_pattern record_13 record_cat record_blocks record_chirp record_far record_mall record_mellohi record_stal record_strad record_ward record_11 record_wait'.split(' ');

test('every item the edition has can be picked, has a picture and can be given to new players', () => {
  const items = new Set(PSE.catalog.items);
  assert.deepEqual(WIKI.filter(n => !items.has('minecraft:' + n)), []);
  assert.deepEqual(WIKI.filter(n => !PSE.textures.icons[n]), []);
  assert.deepEqual(PSE.gamerules.write(WIKI.map((n, slot) => ({ slot, id: 'minecraft:' + n, count: 1 })), [0, 64, 0]).skipped, []);
});
test('the trident enchantments and the newest effects are listed', () => {
  const by = list => Object.fromEntries(list.map(e => [e.id, e.name]));
  assert.deepEqual([80, 81, 82, 83].map(i => by(PSE.catalog.enchants)[i]), ['Impaling', 'Riptide', 'Loyalty', 'Channeling']);
  assert.deepEqual([28, 29, 31, 32].map(i => by(PSE.catalog.effects)[i]), ['Slow Falling', 'Conduit Power', 'Bad Omen', 'Hero of the Village']);
});
