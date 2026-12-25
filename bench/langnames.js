// Prints every name of the game the site shows, by where it comes from. bench/langnames.py finds them in the game's own language files.
for (const f of ['src/nbt', 'src/players', 'src/modded', 'src/villagerkits', 'src/biomes', 'src/blockstate', 'src/generators', 'src/variants', 'src/items', 'src/mobs', 'src/entities', 'data/catalog', 'data/textures', 'data/blocktex', 'src/mesh', 'ui/blocks', 'src/potions', 'src/eggs', 'src/itemlist', 'src/world']) require('../' + f);
const { itemList, blockInfo, variants, catalog, villagerKits, world } = PSE, out = {};
const add = (kind, name, id = '') => { if (name && !/^Block \d+$/.test(name)) (out[name] ||= []).push(kind + (id !== '' ? ':' + id : '')); };
for (const x of itemList.all()) add(x.mob ? 'egg' : x.spawns ? 'spawner' : x.brew ? 'brew' : 'item', x.name, x.mob || x.spawns || x.brew || x.id.slice(10) + ':' + x.damage);
for (const [name] of itemList.TABS) add('tab', name);
for (const v of blockInfo.list) add('block', v.name, v.id + ':' + v.data);
for (let id = 0; id < 512; id++) add('block', blockInfo.name(id), id);
// What else can stand in a world. The game's id with spaces, as UI.mob asks for it.
for (const id of 'item,xp_orb,area_effect_cloud,egg,leash_knot,painting,arrow,snowball,fireball,small_fireball,ender_pearl,eye_of_ender_signal,potion,xp_bottle,item_frame,wither_skull,tnt,falling_block,fireworks_rocket,spectral_arrow,shulker_bullet,dragon_fireball,armor_stand,evocation_fangs,commandblock_minecart,boat,minecart,chest_minecart,furnace_minecart,tnt_minecart,hopper_minecart,spawner_minecart,llama_spit,lightning_bolt,trident,drowned,phantom,cod,salmon,tropical_fish,pufferfish,turtle,dolphin'.split(',')) add('mob', id.replace(/_/g, ' '));
for (const f of blockInfo.families) { add('family', f.name); for (const v of f.variants) add('variant', v.label || v.name); }
for (const id of variants.ids) for (const [n, name] of variants.of(id).list) add('kind', name, id + ':' + n);
for (const a of variants.attributes) add('attribute', a.name, a.id);
for (const s of variants.slots) add('place', s.name, s.id);
for (const k of ['enchants', 'effects']) for (const e of catalog[k]) add(k, e.name, e.id);
for (const m of new Set([...catalog.mobs, ...PSE.entities.KNOWN || []])) add('mob', String(m).replace(/^minecraft:/, '').replace(/_/g, ' '));
for (const s of world.sizes) add('size', s.name);
for (let i = 0; i < 256; i++) { const n = PSE.biomes.name(i); if (!/^Biome /.test(n)) add('biome', n, i); }
console.log(JSON.stringify(out));
