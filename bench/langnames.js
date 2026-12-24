// Prints every name of the game the site shows, by where it comes from. bench/langnames.py finds them in the game's own language files.
for (const f of ['src/nbt', 'src/players', 'src/modded', 'src/villagerkits', 'src/biomes', 'src/blockstate', 'src/generators', 'src/variants', 'src/items', 'src/mobs', 'src/entities', 'data/catalog', 'data/textures', 'data/blocktex', 'src/mesh', 'ui/blocks', 'src/potions', 'src/eggs', 'src/itemlist', 'src/world']) require('../' + f);
const { itemList, blockInfo, variants, catalog, villagerKits, world } = PSE, out = {};
const add = (kind, name, id = '') => { if (name && !/^Block \d+$/.test(name)) (out[name] ||= []).push(kind + (id !== '' ? ':' + id : '')); };
for (const x of itemList.all()) add(x.mob ? 'egg' : x.spawns ? 'spawner' : x.brew ? 'brew' : 'item', x.name, x.mob || x.spawns || x.brew || x.id.slice(10) + ':' + x.damage);
for (const [name] of itemList.TABS) add('tab', name);
for (const v of blockInfo.list) add('block', v.name, v.id + ':' + v.data);
add('block', 'Air', '0:0');
for (const f of blockInfo.families) { add('family', f.name); for (const v of f.variants) add('variant', v.label || v.name); }
for (const id of variants.ids) for (const [n, name] of variants.of(id).list) add('kind', name, id + ':' + n);
for (const a of variants.attributes) add('attribute', a.name, a.id);
for (const s of variants.slots) add('place', s.name, s.id);
for (const k of ['enchants', 'effects']) for (const e of catalog[k]) add(k, e.name, e.id);
for (const m of new Set([...catalog.mobs, ...PSE.entities.KNOWN || []])) add('mob', String(m).replace(/^minecraft:/, '').replace(/_/g, ' '));
for (const s of world.sizes) add('size', s.name);
for (let i = 0; i < 256; i++) { const n = PSE.biomes.name(i); if (!/^Biome /.test(n)) add('biome', n, i); }
console.log(JSON.stringify(out));
