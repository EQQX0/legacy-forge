// Opens a Bedrock Edition world (a .mcworld zip or its folder) so the Java converter can read its chunks.
// Blocks keep their type, and the ones that hold something keep their facing. The rest lose it: Bedrock's block states are not the ones this edition uses.
(() => {
  const PSE = (globalThis.PSE ||= {});
  const dec = new TextDecoder();
  // Little endian NBT into plain values.
  function lenbt(b, at = 0) {
    const d = new DataView(b.buffer, b.byteOffset, b.byteLength), p = { i: at };
    const str = () => { const n = d.getUint16(p.i, true); p.i += 2; const s = dec.decode(b.subarray(p.i, p.i + n)); p.i += n; return s; };
    // A length no tag can have: the bytes after it are not what they say.
    const size = each => { const n = d.getInt32(p.i, true); p.i += 4; if (n < 0 || n * each > b.length - p.i) throw new Error('A tag runs past the end'); return n; };
    function val(t) {
      switch (t) {
        case 1: return d.getInt8(p.i++);
        case 2: { const v = d.getInt16(p.i, true); p.i += 2; return v; }
        case 3: { const v = d.getInt32(p.i, true); p.i += 4; return v; }
        case 4: { const v = d.getBigInt64(p.i, true); p.i += 8; return Number(v); }
        case 5: { const v = d.getFloat32(p.i, true); p.i += 4; return v; }
        case 6: { const v = d.getFloat64(p.i, true); p.i += 8; return v; }
        case 7: { const n = size(1); const v = b.subarray(p.i, p.i + n); p.i += n; return v; }
        case 8: return str();
        case 9: { const it = d.getUint8(p.i++), n = size(it ? 1 : 0); const v = []; for (let i = 0; it && i < n; i++) v.push(val(it)); return v; }
        case 10: { const v = {}; for (let k; (k = d.getUint8(p.i++));) { const name = str(); v[name] = k === 4 && name === 'RandomSeed' ? d.getBigInt64((p.i += 8) - 8, true) : val(k); } return v; }
        case 11: { const n = size(4); const v = []; for (let i = 0; i < n; i++, p.i += 4) v.push(d.getInt32(p.i, true)); return v; }
        case 12: { const n = size(8); p.i += n * 8; return []; }
        default: throw new Error('Unknown NBT tag ' + t);
      }
    }
    const t = d.getUint8(p.i++);
    str();
    return { value: val(t), end: p.i };
  }
  const COLORS = { silver: 'light_gray' };
  const color = c => COLORS[c] || c;
  // Bedrock's older names that carry the kind in a state, as the flattened name Java uses.
  const FLAT = {
    log: s => s.old_log_type && `${s.old_log_type}_log`, log2: s => s.new_log_type && `${s.new_log_type}_log`, planks: s => s.wood_type && `${s.wood_type}_planks`,
    leaves: s => s.old_leaf_type && `${s.old_leaf_type}_leaves`, leaves2: s => s.new_leaf_type && `${s.new_leaf_type}_leaves`, sapling: s => s.sapling_type && `${s.sapling_type}_sapling`,
    wool: s => s.color && `${color(s.color)}_wool`, carpet: s => s.color && `${color(s.color)}_carpet`, concrete: s => s.color && `${color(s.color)}_concrete`,
    concrete_powder: s => s.color && `${color(s.color)}_concrete_powder`, stained_glass: s => s.color && `${color(s.color)}_stained_glass`, stained_glass_pane: s => s.color && `${color(s.color)}_stained_glass_pane`,
    stained_hardened_clay: s => s.color && `${color(s.color)}_terracotta`, hardened_clay: () => 'terracotta',
  };
  // Which way a block faces, from either of the two states Bedrock has used for it.
  const facing = s => ({
    ...(s['minecraft:cardinal_direction'] ? { facing: s['minecraft:cardinal_direction'] } : s.facing_direction !== undefined ? { facing: ['down', 'up', 'north', 'south', 'west', 'east'][s.facing_direction] } : {}),
    ...(s.ground_sign_direction !== undefined ? { rotation: String(s.ground_sign_direction) } : {}),
  });
  let legacy = null;
  const legacyId = name => {
    if (!legacy) { const BW = PSE.bedrockwrite; legacy = new Map(); BW.NAMES.forEach((n, i) => { if (n && !legacy.has(n)) legacy.set(n, i); }); for (const [id, [n]] of Object.entries(BW.EXTRA)) if (!legacy.has(n)) legacy.set(n, +id); }
    return legacy.get(name);
  };
  // Bedrock keeps some blocks as a data value of another, like the fence of each wood: the number this edition has for it, or undefined.
  const FACE = [3, 1, 0, 2];
  // The first Bedrock worlds kept plain numbers, which part ways with this edition's here and there.
  const NUMBERS = { 95: 'invisiblebedrock', 125: 'dropper', 126: 'activator_rail', 157: 'double_wooden_slab', 158: 'wooden_slab', 188: 'repeating_command_block', 189: 'chain_command_block', 193: 'spruce_door', 194: 'birch_door', 195: 'jungle_door', 196: 'acacia_door', 197: 'dark_oak_door',
    198: 'grass_path', 200: 'chorus_flower', 201: 'purpur_block', 203: 'purpur_stairs', 205: 'undyed_shulker_box', 206: 'end_bricks', 207: 'frosted_ice', 208: 'end_rod', 209: 'end_gateway', 213: 'magma', 214: 'nether_wart_block', 215: 'red_nether_brick', 216: 'bone_block', 218: 'shulker_box',
    219: 'purple_glazed_terracotta', 220: 'white_glazed_terracotta', 221: 'orange_glazed_terracotta', 222: 'magenta_glazed_terracotta', 223: 'light_blue_glazed_terracotta', 224: 'yellow_glazed_terracotta', 225: 'lime_glazed_terracotta', 226: 'pink_glazed_terracotta', 227: 'gray_glazed_terracotta', 228: 'silver_glazed_terracotta', 229: 'cyan_glazed_terracotta',
    231: 'blue_glazed_terracotta', 232: 'brown_glazed_terracotta', 233: 'green_glazed_terracotta', 234: 'red_glazed_terracotta', 235: 'black_glazed_terracotta', 236: 'concrete', 237: 'concretePowder', 240: 'chorus_plant', 241: 'stained_glass', 243: 'podzol', 244: 'beetroot', 251: 'observer' };
  // What the writer calls each block, turned around: the block for an old name and data value, or undefined.
  let olds = null;
  function oldWord(name, val) {
    if (!olds) {
      const W = PSE.bedrockwrite; olds = new Map();
      // Several values here can share one there. First the blocks that are a value of another there, then those that are the same in both, then the newer ones.
      // Of two values of one block the lower is the real one. A shulker box keeps its direction elsewhere, and 1 is upright.
      const rank = (id, d, n) => { const p = W.plainName(id, d); return W.EXTRA[id]?.[1] !== undefined ? (d && n[1] === W.EXTRA[id][1] ? 9 : 0) : p && n[0] === p[0] && n[1] === d && p[1] === d ? (id === 85 && d ? 9 : 1) : id > 255 ? 2 : 3; };
      const best = new Map();
      for (let id = 1; id < 512; id++) for (let d = 0; d < 16; d++) {
        const n = W.nameOf(id, d);
        if (!n || ((id > 218 && id < 235 || id === 260) && d !== 1)) continue;
        const k = n[0].toLowerCase() + ':' + n[1], r = rank(id, d, n);
        if (olds.get(k) >> 4 === id) best.set(k, Math.min(best.get(k), r));
        else if (!(best.get(k) <= r)) { best.set(k, r); olds.set(k, id << 4 | d); }
      }
    }
    return olds.get(name.toLowerCase() + ':' + val);
  }
  // A block by its states, as the Java block of the same kind: { Name, Properties }, or null when the table has nothing on it.
  const forms = new Map();
  function formsOf(name) {
    const T = PSE.bedrockblocks, text = T?.read[name];
    if (!text) return null;
    if (!forms.has(name)) forms.set(name, text.split(' ').map(x => {
      const [main, n] = x.split(':'), shape = T.shapes[n], bar = shape.indexOf('|'), keys = shape.slice(0, bar);
      return { keys: keys ? keys.split(',') : [], rows: new Map(shape.slice(bar + 1).split(';').map(r => { const [, v, as, p] = /^([^>]*)>([^[]*)(?:\[(.*))?$/.exec(r); return [v, { Name: 'minecraft:' + (as || main), Properties: Object.fromEntries(p ? p.split(',').map(q => q.split('=')) : []) }]; })) };
    }));
    return forms.get(name);
  }
  function byStates(name, states) {
    for (const f of formsOf(name) || []) {
      if (!f.keys.every(k => k in states)) continue;
      const hit = f.rows.get(f.keys.map(k => states[k]).join());
      if (hit) return { Name: hit.Name, Properties: { ...hit.Properties } };
    }
    return null;
  }
  // The states of a block as an item is kept with: those that give this block and kind here, or null.
  function statesOf(name, id, kind) {
    const fit = b => b?.[0] === id && PSE.javachunk.kindOf(id, b[1]) === kind;
    const wood = ['oak', 'spruce', 'birch', 'jungle', 'acacia', 'dark_oak'][kind & 7], sea = ['blue', 'pink', 'purple', 'red', 'yellow'][kind & 7];
    if (name === 'wood') return wood ? { pillar_axis: 'y', stripped_bit: kind >> 3, wood_type: wood } : null;
    if (name === 'coral_block') return sea ? { coral_color: sea, dead_bit: kind >> 3 } : null;
    if (name === 'stone_slab4' && kind === 3) return { stone_slab_type_4: 'stone', top_slot_bit: 0 };
    const all = formsOf(name);
    if (!all) return kind || !PSE.bedrockblocks ? null : {};
    for (const f of all) for (const [v, to] of f.rows) {
      let b = null;
      try { b = PSE.javablocks.lookup(to.Name, to.Properties); } catch { /* not a block here */ }
      if (fit(b)) return Object.fromEntries(f.keys.map((k, i) => [k, /^-?\d+$/.test(v.split(',')[i]) ? +v.split(',')[i] : v.split(',')[i]]));
    }
    return null;
  }
  const variantId = (name, val) => { for (const [id, [n, d]] of Object.entries(PSE.bedrockwrite.EXTRA)) if (n === name && d && d === val) return +id; };
  // A palette entry as the Java chunk reader wants it.
  function entry(e) {
    const name = String(e.name || 'minecraft:air').replace(/^minecraft:/, ''), states = e.states || {};
    // The highest bit says which way a fan is turned, and says nothing of use on a double slab.
    if (e.val > 7 && !e.states && /^(coral_fan(_dead)?|double_stone_slab[34])$/.test(name)) return entry({ ...e, val: e.val & 7 });
    if (name === 'shulker_box' && e.val !== undefined && !e.states) return { Name: 'minecraft:air', Legacy: [(e.val & 15) === 10 ? 260 : 219 + (e.val & 15), 1] };
    // The frame itself is read with its item. FACE: which way it looks, as Java 1.12 counts.
    if (/^(glow_)?frame$/.test(name)) return { Name: 'minecraft:air', Properties: {}, Frame: e.states ? { 3: 0, 4: 1, 2: 2, 5: 3 }[states.facing_direction] : FACE[e.val & 3] };
    if (name === 'undyed_shulker_box') return { Name: 'minecraft:air', Legacy: [229, 1] };
    if (e.val !== undefined && !e.states) { const w = oldWord(name, e.val & 15); if (w !== undefined) return { Name: 'minecraft:air', Legacy: [w >> 4, w & 15] }; }
    // These say it all in one number, the same one here.
    if (/^(\w+_)?(skull|head)$/.test(name) && states.facing_direction !== undefined) return { Name: 'minecraft:air', Legacy: [144, states.facing_direction || 1] };
    if (name === 'vine' && states.vine_direction_bits !== undefined) return { Name: 'minecraft:air', Legacy: [106, states.vine_direction_bits & 15] };
    if (name === 'cauldron' && states.fill_level !== undefined && !/lava|snow/.test(states.cauldron_liquid)) return { Name: 'minecraft:air', Legacy: [118, Math.ceil(states.fill_level / 2)] };
    const face = facing(states);
    // Java 1.13 and these blocks both say "stone slab", for two kinds.
    if (/^(double_)?stone_(block_)?slab4$/.test(name) && states.stone_slab_type_4 === 'stone') return { Name: 'minecraft:air', Legacy: /^double/.test(name) ? [204, 3] : [205, 3 | (states.top_slot_bit || states['minecraft:vertical_half'] === 'top' ? 8 : 0)] };
    if (name === 'lit_redstone_lamp') return { Name: 'minecraft:air', Legacy: [124, 0] };
    if (name === 'coral' && states.dead_bit) return { Name: `minecraft:dead_${{ blue: 'tube', pink: 'brain', purple: 'bubble', red: 'fire', yellow: 'horn' }[states.coral_color]}_coral`, Properties: {} };
    const known = byStates(name, states);
    // A name with one form there can still say which way it looks.
    if (known) return known.Properties?.facing || !face.facing || !/chest$|furnace$|smoker$/.test(name) ? known : { ...known, Properties: { ...known.Properties, ...face } };
    if (name === 'wood' && states.wood_type) return { Name: `minecraft:${states.stripped_bit ? 'stripped_' : ''}${states.wood_type}_wood`, Properties: { axis: states.pillar_axis || 'y' } };
    if (name === 'coral_block' && states.coral_color) return { Name: `minecraft:${states.dead_bit ? 'dead_' : ''}${{ blue: 'tube', pink: 'brain', purple: 'bubble', red: 'fire', yellow: 'horn' }[states.coral_color]}_coral_block`, Properties: {} };
    if (e.val !== undefined && !e.states && legacyId(name) !== undefined) return { Name: 'minecraft:air', Legacy: [legacyId(name), e.val & 15] };
    const flat = FLAT[name]?.(states), sign = /^(?:(.+)_)?(standing|wall)_sign$/.exec(name);
    if (sign) return { Name: `minecraft:${(sign[1] || 'oak').replace('darkoak', 'dark_oak')}_${sign[2] === 'wall' ? 'wall_' : ''}sign`, Properties: facing(states) };
    if (/^lit_(furnace|blast_furnace|smoker)$/.test(name)) return { Name: 'minecraft:' + name.slice(4), Properties: { ...facing(states), lit: 'true' } };
    if (/chest$|furnace$|^(smoker|barrel|hopper|dispenser|dropper)$/.test(name)) return { Name: 'minecraft:' + name, Properties: facing(states) };
    return { Name: 'minecraft:' + (flat || name), Properties: {} };
  }
  const BITS_OK = new Set([1, 2, 3, 4, 5, 6, 8, 16]);
  // One block storage: { palette, indices } with indices in the order x * 256 + z * 16 + y, from byte at p.
  function storage(v, p, nbt = true) {
    const bits = v[p.i++] >> 1;
    // One block all through: nothing but its name.
    if (!bits) {
      const idx = new Uint16Array(4096);
      if (nbt) { const r = lenbt(v, p.i); p.i = r.end; return { palette: [r.value], idx }; }
      p.i += 4;
      return { palette: [new DataView(v.buffer, v.byteOffset, v.byteLength).getInt32(p.i - 4, true)], idx };
    }
    if (!BITS_OK.has(bits)) throw new Error('bits ' + bits);
    const per = Math.floor(32 / bits), words = Math.ceil(4096 / per), dv = new DataView(v.buffer, v.byteOffset, v.byteLength), idx = new Uint16Array(4096), mask = 2 ** bits - 1;
    for (let w = 0; w < words; w++) { const n = dv.getUint32(p.i + w * 4, true); for (let k = 0; k < per && w * per + k < 4096; k++) idx[w * per + k] = Math.floor(n / 2 ** (k * bits)) & mask; }
    p.i += words * 4;
    const count = dv.getInt32(p.i, true); p.i += 4;
    const palette = [];
    for (let i = 0; i < count; i++) { if (nbt) { const r = lenbt(v, p.i); palette.push(r.value); p.i = r.end; } else { palette.push(dv.getInt32(p.i, true)); p.i += 4; } }
    return { palette, idx };
  }
  // A subchunk as a 1.18 style Java section: its block palette and the index of every block in Java's order.
  function section(v, Y) {
    const ver = v[0], p = { i: 1 }, java = new Uint16Array(4096);
    let pal;
    if (ver === 8 || ver === 9 || ver === 1) {
      const layers = ver === 1 ? 1 : v[p.i++];
      if (ver === 9) p.i++;
      if (!layers) return null;
      const s = storage(v, p);
      for (let x = 0; x < 16; x++) for (let z = 0; z < 16; z++) for (let y = 0; y < 16; y++) java[y * 256 + z * 16 + x] = s.idx[(x * 16 + z) * 16 + y];
      pal = s.palette.map(entry);
      // The second layer is the water a block stands in.
      const over = layers > 1 ? storage(v, p) : null, wet = over?.palette.map(e => /water$/.test(e.name));
      if (wet?.some(Boolean)) {
        const soaked = new Map(), dry = pal.length;
        for (let x = 0; x < 16; x++) for (let z = 0; z < 16; z++) for (let y = 0; y < 16; y++) {
          const at = y * 256 + z * 16 + x, k = java[at];
          if (k >= dry || !wet[over.idx[(x * 16 + z) * 16 + y]]) continue;
          if (!soaked.has(k)) { soaked.set(k, pal.length); const b = pal[k]; pal.push(b.Legacy ? { ...b, Wet: true } : b.Name === 'minecraft:air' && b.Frame === undefined ? { Name: 'minecraft:water', Properties: {} } : { ...b, Properties: { ...b.Properties, waterlogged: 'true' } }); }
          java[at] = soaked.get(k);
        }
      }
    } else if (ver <= 7) {
      // The first layout: 4096 numbers, then 2048 data nibbles, both in x, z, y order.
      const ids = v.subarray(1, 4097), data = v.subarray(4097, 6145), keys = new Map();
      pal = [];
      for (let x = 0; x < 16; x++) for (let z = 0; z < 16; z++) for (let y = 0; y < 16; y++) {
        const i = (x * 16 + z) * 16 + y, d = (data[i >> 1] >> (i & 1 ? 4 : 0)) & 15, key = ids[i] * 16 + d;
        let k = keys.get(key);
        if (k === undefined) { k = pal.length; keys.set(key, k); pal.push(ids[i] === 199 ? { Name: 'minecraft:air', Properties: {}, Frame: FACE[d & 3] } : ids[i] ? entry({ name: NUMBERS[ids[i]] || PSE.bedrockwrite.NAMES[ids[i]] || 'stone', val: d }) : { Name: 'minecraft:air', Legacy: [0, 0] }); }
        java[y * 256 + z * 16 + x] = k;
      }
    } else return null;
    return { Y, block_states: { palette: pal, indices: java } };
  }
  // The biome of every column, from Data2D (one byte each) or the first storage of Data3D.
  function biomes(two, three, bottom) {
    const out = new Uint8Array(256).fill(1);
    if (two && two.length >= 768) { out.set(two.subarray(512, 768)); return out; }
    if (three && three.length > 512) {
      try {
        const p = { i: 512 }, stores = [];
        for (let n = 0; n < 24 && p.i < three.length; n++) {
          if (three[p.i] === 0xff) { stores.push(stores.at(-1)); p.i++; continue; }
          const s = storage(three, p, false);
          stores.push(s);
        }
        const s = stores[Math.min(stores.length - 1, Math.max(0, -bottom))];
        if (s) for (let x = 0; x < 16; x++) for (let z = 0; z < 16; z++) out[z * 16 + x] = s.palette[s.idx[(x * 16 + z) * 16 + 0]] & 255 || 1;
      } catch { /* the biomes stay plains */ }
    }
    return out;
  }
  // The block entities of a chunk, one compound after another, as Java ones.
  // frames gets the item frames among them, as they are.
  function tiles(v, ids, frames) {
    const out = [];
    try {
      for (let p = 0; v && p < v.length;) {
        const r = lenbt(v, p); p = r.end;
        numbered(r.value, ids);
        if (/^(Glow)?ItemFrame$/.test(r.value.id)) { frames.push(r.value); continue; }
        const t = PSE.items.fromBedrockTile(r.value);
        if (t) out.push(t);
      }
    } catch { /* what was read before the damage stays */ }
    return out;
  }
  // A shulker box says beside the block which way it opens: 1 is up, which is how it was read.
  function turned(v, sections) {
    try {
      for (let p = 0; v && p < v.length;) {
        const { value: t, end } = lenbt(v, p); p = end;
        if (t.id !== 'ShulkerBox' || !(t.facing >= 0 && t.facing < 6) || t.facing === 1) continue;
        const s = sections.find(s => s.Y === t.y >> 4)?.block_states, i = (t.y & 15) * 256 + (t.z & 15) * 16 + (t.x & 15), b = s?.palette[s.indices[i]];
        if (!b || !(b.Legacy ? b.Legacy[0] === 260 || (b.Legacy[0] > 218 && b.Legacy[0] < 235) : /shulker_box$/.test(b.Name))) continue;
        s.indices[i] = s.palette.length;
        s.palette.push(b.Legacy ? { ...b, Legacy: [b.Legacy[0], t.facing] } : { ...b, Properties: { ...b.Properties, facing: ['down', 'up', 'north', 'south', 'west', 'east'][t.facing] } });
      }
    } catch { /* what was read before the damage stays */ }
  }
  // Bedrock's map numbers can be longer than the other versions have room for. Every drawn map under v gets its shorter one as its data value.
  function numbered(v, ids) {
    if (!v || typeof v !== 'object' || ArrayBuffer.isView(v)) return;
    if (v.tag?.map_uuid !== undefined) v.Damage = ids.get(v.tag.map_uuid) ?? -1;
    for (const x of Object.values(v)) numbered(x, ids);
  }
  // The mobs of a chunk: one after another in the old record, or each on its own.
  function mobsOf(c, ids) {
    const out = [], take = (b, at) => { const r = lenbt(b, at); numbered(r.value, ids); out.push(r.value); return r.end; };
    for (const a of c.actors || []) { try { take(a, 0); } catch { /* a damaged mob is left out */ } }
    try { for (let p = 0; !c.actors && c.mobs && p < c.mobs.length;) p = take(c.mobs, p); } catch { /* what was read before the damage stays */ }
    return out;
  }
  const hexOf = k => [...k].map(c => c.toString(16).padStart(2, '0')).join('');

  const ACTOR = hexOf(new TextEncoder().encode('actorprefix'));

  // source: { files }. The same shape as a Java world, so PSE.javaconvert can take it.
  async function open(source) {
    const levels = source.files.filter(f => /(^|\/)level\.dat$/.test(f.path)).sort((a, b) => a.path.split('/').length - b.path.split('/').length);
    if (!levels.length) throw new Error('There is no level.dat in that. Pick the world folder or the .mcworld file.');
    const root = levels[0].path.slice(0, -'level.dat'.length);
    if (!source.files.some(f => f.path.startsWith(root + 'db/'))) throw new Error('That world has no db folder, so it is not a Bedrock world.');
    const bytes = await levels[0].read();
    let lvl;
    try { lvl = lenbt(bytes, 8).value; } catch { throw new Error('That level.dat is damaged, so the world cannot be read.'); }
    let db;
    try { db = await PSE.leveldb.read(source, root); } catch (e) { throw e instanceof TypeError || e instanceof RangeError ? new Error('That world is damaged and cannot be read.') : e; }
    const own = db.get(hexOf(new TextEncoder().encode('~local_player')))?.value;
    let player = null;
    try { if (own) player = lenbt(own).value; } catch { /* a damaged player is left out */ }
    const drawn = [];
    for (const [, { key, value }] of db) {
      const m = value && key[0] === 0x6d && /^map_(-?\d+)$/.exec(String.fromCharCode(...key));
      if (m) try { drawn.push({ long: Number(m[1]), tag: lenbt(value).value }); } catch { /* a damaged map is left out */ }
    }
    drawn.sort((a, b) => a.long - b.long);
    const short = drawn.every(m => m.long >= 0 && m.long <= 32767), ids = new Map(drawn.map((m, i) => [m.long, short ? m.long : i]));
    numbered(player, ids);
    // Sort the chunk keys into one list per dimension.
    const dims = { 0: new Map(), '-1': new Map(), 1: new Map() }, listed = [];
    for (const [, { key, value }] of db) {
      // Since 1.18.30 a chunk lists its mobs, which have records of their own.
      if (value && key.length >= 12 && key[0] === 0x64 && key[1] === 0x69 && key[2] === 0x67 && key[3] === 0x70) { listed.push([key, value]); continue; }
      if (!value || (key.length !== 9 && key.length !== 10 && key.length !== 13 && key.length !== 14)) continue;
      const d = new DataView(key.buffer, key.byteOffset, key.byteLength), dimId = key.length >= 13 ? d.getInt32(8, true) : 0, at = key.length >= 13 ? 12 : 8, tag = key[at];
      if (![0x2f, 0x2b, 0x2d, 0x31, 0x32].includes(tag) || (tag === 0x2f ? key.length !== at + 2 : key.length !== at + 1)) continue;
      const dim = dimId === 1 ? -1 : dimId === 2 ? 1 : dimId === 0 ? 0 : null;
      if (dim === null) continue;
      const cx = d.getInt32(0, true), cz = d.getInt32(4, true), id = cx + ',' + cz, m = dims[dim];
      if (!m.has(id)) m.set(id, { cx, cz, subs: new Map(), two: null, three: null });
      const c = m.get(id);
      if (tag === 0x2f) c.subs.set(new DataView(key.buffer, key.byteOffset, key.byteLength).getInt8(at + 1), value); else if (tag === 0x2d) c.two = value; else if (tag === 0x31) c.tiles = value; else if (tag === 0x32) c.mobs = value; else c.three = value;
    }
    for (const [key, value] of listed) {
      const d = new DataView(key.buffer, key.byteOffset, key.byteLength), dimId = key.length >= 16 ? d.getInt32(12, true) : 0;
      const c = dims[dimId === 1 ? -1 : dimId === 2 ? 1 : 0].get(d.getInt32(4, true) + ',' + d.getInt32(8, true));
      if (!c) continue;
      c.actors = [];
      for (let i = 0; i + 8 <= value.length; i += 8) { const a = db.get(ACTOR + hexOf(value.subarray(i, i + 8)))?.value; if (a) c.actors.push(a); }
    }
    if (!dims[0].size && !dims[-1].size && !dims[1].size) throw new Error('That world has no chunks in it.');
    const damaged = new Set();
    return {
      format: 'bedrock', damaged, flat: PSE.flatworld?.ofBedrock(lvl) || null, player,
      play: { mode: lvl.GameType === 1 || lvl.GameType === 2 ? lvl.GameType : 0, difficulty: lvl.Difficulty ?? 2, time: BigInt(Math.max(0, lvl.currentTick ?? lvl.Time ?? 0)), day: BigInt(Math.max(0, lvl.Time ?? 1000)) }, maps: drawn.map(m => ({ id: ids.get(m.long), tag: m.tag })), name: lvl.LevelName || '', dataVersion: 0, version: Array.isArray(lvl.lastOpenedWithVersion) ? 'Bedrock ' + lvl.lastOpenedWithVersion.slice(0, 3).join('.') : 'Bedrock',
      spawn: [lvl.SpawnX | 0, lvl.SpawnY | 0, lvl.SpawnZ | 0], seed: lvl.RandomSeed != null ? String(lvl.RandomSeed) : null, time: 0,
      dims: new Map(Object.entries(dims).filter(([, m]) => m.size).map(([k, m]) => [+k, [...m.values()]])),
      list: dim => [...(dims[dim] || new Map()).values()].map(c => ({ kind: 'bedrock', dim, cx: c.cx, cz: c.cz, c })),
      async chunks(e) {
        const c = e.c, ys = [...c.subs.keys()], low = ys.length ? Math.min(...ys) : 0, sections = [];
        for (const [Y, v] of c.subs) { try { const s = section(v, Y); if (s) sections.push(s); } catch { damaged.add(`${e.dim}:${c.cx}:${c.cz}`); /* that part is left out, and told */ } }
        turned(c.tiles, sections);
        const hung = [], block_entities = tiles(c.tiles, ids, hung);
        const frames = hung.flatMap(t => {
          const s = sections.find(s => s.Y === t.y >> 4)?.block_states, face = s?.palette[s.indices[(t.y & 15) * 256 + (t.z & 15) * 16 + (t.x & 15)]]?.Frame;
          return face === undefined ? [] : [PSE.wallmaps.bedrockFrame(t, face)];
        });
        return [{ x: c.cx, z: c.cz, tag: { xPos: c.cx, zPos: c.cz, yPos: low, sections, Biomes: biomes(c.two, c.three, low), block_entities, frames, mobs: mobsOf(c, ids) } }];
      },
    };
  }
  PSE.bedrockworld = { oldWord, open, lenbt, section, entry, legacyId, variantId, statesOf };
})();
