// Buildings as .schematic files (the MCEdit format): numeric block ids, the same ones the PS4 uses.
(() => {
  const PSE = (globalThis.PSE ||= {}), N = PSE.nbt;
  const pipe = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
  const OLD = { Chest: 'chest', Trap: 'dispenser', Dropper: 'dropper', Furnace: 'furnace', Sign: 'sign', Hopper: 'hopper', Cauldron: 'brewing_stand', MobSpawner: 'mob_spawner',
    Music: 'noteblock', RecordPlayer: 'jukebox', EnchantTable: 'enchanting_table', EnderChest: 'ender_chest', Beacon: 'beacon', Skull: 'skull', Banner: 'banner',
    FlowerPot: 'flower_pot', Comparator: 'comparator', DLDetector: 'daylight_detector', Control: 'command_block', Airportal: 'end_portal' };
  async function read(bytes) {
    let tag;
    try {
      if (bytes[0] === 0x1f && bytes[1] === 0x8b) bytes = await pipe(bytes, new DecompressionStream('gzip'));
      if (bytes[0] !== 10) throw 0;
      tag = N.read(bytes).tag.v;
    } catch { throw new Error('That is not a .schematic file'); }
    // A part that is missing or of the wrong kind trips up the reading below in ways that mean nothing to anyone.
    try { return fromTag(tag); } catch (e) { if (e instanceof TypeError || e instanceof RangeError) throw new Error('That file is damaged and cannot be read'); throw e; }
  }
  // Java writes the lines of a sign and the pages of a book as code. A PS4 has the bare words.
  function worded(t) {
    const say = PSE.javachunk?.plainText, code = x => { try { const v = JSON.parse(x); return v === null || typeof v === 'string' || typeof v === 'object'; } catch { return false; } };
    if (!say || !t?.v) return;
    const lines = ['Text1', 'Text2', 'Text3', 'Text4'].filter(k => t.v[k]?.t === 8), plain = x => N.Str(x === 'null' ? '' : say(x));
    // All of them are code there, also the empty ones, so words that only look like it stay.
    if (lines.length && lines.every(k => code(t.v[k].v))) for (const k of lines) t.v[k] = N.Str(PSE.javachunk.cutOff(plain(t.v[k].v).v, 15));
    for (const i of t.v.Items?.v || []) {
      const tag = i.v?.tag?.v, pages = tag?.pages?.v;
      if (tag?.title && pages?.length && pages.every(p => p.t === 8 && code(p.v))) tag.pages.v = pages.map(p => plain(p.v));
      if (tag?.BlockEntityTag) worded(tag.BlockEntityTag);
    }
  }
  function fromTag(tag) {
    if (PSE.schem?.is(tag)) return PSE.schem.convert(tag);
    if (!tag.Width || !tag.Blocks) throw new Error('That is not a .schematic, .schem or .litematic file');
    const u = t => t.v & 0xffff, w = u(tag.Width), h = u(tag.Height), l = u(tag.Length), n = w * h * l;
    if (!n || tag.Blocks.v.length !== n || tag.Data?.v.length !== n) throw new Error('That .schematic is damaged: its size does not match its blocks');
    const blocks = new Uint16Array(tag.Blocks.v), data = new Uint8Array(tag.Data.v), add = tag.AddBlocks?.v;
    if (add) for (let i = 0; i < n; i++) blocks[i] |= ((add[i >> 1] >> (i & 1 ? 0 : 4)) & 15) << 8;
    for (let i = 0; i < n; i++) data[i] &= 15;
    // A chest or sign that does not say where it is cannot be put anywhere.
    const tiles = (tag.TileEntities?.v || []).filter(t => ['x', 'y', 'z'].every(k => Number.isInteger(t.v?.[k]?.v)));
    for (const t of tiles) if (OLD[t.v.id?.v]) t.v.id = N.Str('minecraft:' + OLD[t.v.id.v]);
    if (!tag[OWN]) for (const t of tiles) worded(t);
    const bits = tag[WET]?.v;
    if (!bits || bits.length !== Math.ceil(n / 8)) return { w, h, l, blocks, data, tiles };
    const wet = new Uint8Array(n);
    for (let i = 0; i < n; i++) wet[i] = (bits[i >> 3] >> (i & 7)) & 1;
    return { w, h, l, blocks, data, tiles, wet };
  }
  // The blocks that stand in water, a bit each. The format has no place for it, so it goes under a name other programs pass over.
  const WET = 'LegacyForgeWater';
  // Marks a file made here: its texts are words already.
  const OWN = 'LegacyForge';
  function write(s) {
    const v = { Width: N.S(s.w), Height: N.S(s.h), Length: N.S(s.l), Materials: N.Str('Alpha'),
      Blocks: { t: 7, v: new Uint8Array(s.blocks) }, Data: { t: 7, v: s.data },
      Entities: N.List(10, []), TileEntities: N.List(10, s.tiles), [OWN]: N.B(1) };
    if (s.blocks.some(b => b > 255)) {
      const add = new Uint8Array(Math.ceil(s.blocks.length / 2));
      s.blocks.forEach((b, i) => { add[i >> 1] |= (b >> 8) << (i & 1 ? 0 : 4); });
      v.AddBlocks = { t: 7, v: add };
    }
    if (s.wet) {
      const bits = new Uint8Array(Math.ceil(s.wet.length / 8));
      s.wet.forEach((on, i) => { if (on) bits[i >> 3] |= 1 << (i & 7); });
      v[WET] = { t: 7, v: bits };
    }
    return pipe(N.write('Schematic', N.C(v)), new CompressionStream('gzip'));
  }
  // How each kind of block stores the way it faces, for one quarter turn to the right.
  const turn = new Map();
  const on = (ids, fn) => ids.forEach(id => turn.set(id, fn));
  const cycle = (mask, order) => d => { const i = order.indexOf(d & mask); return i < 0 ? d : (d & ~mask) | order[(i + 1) % order.length]; };
  const span = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
  on([53, 67, 108, 109, 114, 128, 134, 135, 136, 156, 163, 164, 180, 203, 291, 292, 293, ...span(323, 336)], cycle(3, [0, 2, 1, 3]));
  on([50, 75, 76, 77, 143, ...span(306, 310)], cycle(7, [1, 3, 2, 4]));
  on([69], d => { const k = d & 7, m = { 1: 3, 3: 2, 2: 4, 4: 1, 5: 6, 6: 5, 7: 0, 0: 7 }; return (d & 8) | m[k]; });
  on([23, 29, 33, 34, 54, 61, 62, 65, 68, 130, 137, 144, 146, 154, 158, 177, 198, 210, 211, 218, 260, 352, 355, 362, ...span(219, 234), ...span(342, 346)], cycle(7, [2, 5, 3, 4]));
  on([17, 162, 170, 202, 216, ...span(295, 300)], cycle(12, [4, 8]));
  on([155], cycle(15, [3, 4]));
  on([90], cycle(3, [1, 2]));
  // Coral fans on a wall: west, north, east, south.
  on([266, 267, 268], cycle(12, [0, 8, 4, 12]));
  // The cap of a big mushroom is numbered as a square of three by three, from the north west.
  on([99, 100], d => { const i = [1, 2, 3, 6, 9, 8, 7, 4].indexOf(d); return i < 0 ? d : [3, 6, 9, 8, 7, 4, 1, 2][i]; });
  on([64, 71, 193, 194, 195, 196, 197], d => (d & 8 ? d : (d & ~3) | ((d + 1) & 3)));
  on([26, 86, 91, 93, 94, 107, 120, 127, 131, 145, 149, 150, 183, 184, 185, 186, 187, 348, 350, 354, 359, 360, 361, ...span(235, 250)], d => (d & ~3) | ((d + 1) & 3));
  on([96, 167, ...span(274, 278)], cycle(3, [0, 3, 1, 2]));
  on([63, 176, ...span(337, 341)], d => (d + 4) & 15);
  on([106], d => ((d << 1) | (d >> 3)) & 15);
  const straight = [[0, 1], [2, 5, 3, 4]];
  const rail = (mask, groups) => d => { for (const g of groups) if (g.includes(d & mask)) return cycle(mask, g)(d); return d; };
  on([66], rail(15, [...straight, [6, 7, 8, 9]]));
  on([27, 28, 157], rail(7, straight));
  function rotate(s) {
    const w = s.l, l = s.w, blocks = new Uint16Array(s.blocks.length), data = new Uint8Array(s.data.length), wet = s.wet && new Uint8Array(s.wet.length), turned = [];
    // Every way a kind of block can face, turned once.
    for (const [id, fn] of turn) turned[id] = Uint8Array.from({ length: 16 }, (_, d) => fn(d));
    for (let y = 0, from = 0; y < s.h; y++) for (let z = 0; z < s.l; z++) for (let x = 0; x < s.w; x++, from++) {
      const to = (y * l + x) * w + (s.l - 1 - z), id = s.blocks[from], t = turned[id];
      blocks[to] = id; data[to] = t ? t[s.data[from] & 15] : s.data[from];
      if (wet) wet[to] = s.wet[from];
    }
    const tiles = s.tiles.map(t => {
      const c = structuredClone(t), x = t.v.x.v, z = t.v.z.v;
      c.v.x = N.I(s.l - 1 - z); c.v.z = N.I(x);
      const p = c.v.SpawnData?.v?.Pos?.v;
      if (p?.length === 3) c.v.SpawnData.v.Pos.v = [N.D(s.l - p[2].v), p[1], N.D(p[0].v)];
      // A head on the ground keeps the way it looks beside it, in sixteenths.
      if (c.v.SkullType && c.v.Rot) c.v.Rot = N.B((c.v.Rot.v + 4) & 15);
      return c;
    });
    // A build with no door has no front of its own, so the side its arrow marks is carried round with it.
    const facing = { south: 'west', west: 'north', north: 'east', east: 'south' }[s.facing || 'south'];
    return { w, h: s.h, l, blocks, data, tiles, ...(wet && { wet }), ...(facing !== 'south' && { facing }), ...(s.converted && { converted: s.converted }) };
  }
  // A building as something the 3D view can draw: its bottom layer at y 1, on a patch of grass. layers cuts it off from the top.
  const numbers = new WeakMap();
  let numbered = 0;
  function asWorld(s, layers = s.h) {
    if (!numbers.has(s)) numbers.set(s, ++numbered);
    const M = 8, at = (x, y, z) => (x < 0 || z < 0 || x >= s.w || z >= s.l || y < 1 || y > layers ? -1 : ((y - 1) * s.l + z) * s.w + x);
    const lawn = (x, z) => x >= -M && z >= -M && x < s.w + M && z < s.l + M;
    return {
      edits: () => 0,
      // Names what a chunk of this model looks like, so the 3D view builds it only once.
      signature: (dim, x, z) => `model${numbers.get(s)}:${layers}:${x},${z}`,
      *surfaces() {
        for (let cx = -M >> 4; cx <= (s.w + M - 1) >> 4; cx++) for (let cz = -M >> 4; cz <= (s.l + M - 1) >> 4; cz++) {
          const out = { x: cx, z: cz, ids: new Uint16Array(256), tops: new Int16Array(256).fill(-1) };
          for (let i = 0; i < 256; i++) {
            const x = cx * 16 + (i & 15), z = cz * 16 + (i >> 4);
            if (!lawn(x, z)) continue;
            out.tops[i] = 0; out.ids[i] = 2;
            for (let y = layers; y > 0; y--) { const o = at(x, y, z); if (o >= 0 && s.blocks[o]) { out.tops[i] = y; out.ids[i] = s.blocks[o]; break; } }
          }
          yield out;
        }
      },
      copy(dim, a, b) {
        const [w, h, l] = b.map((v, i) => v - a[i] + 1), blocks = new Uint16Array(w * h * l), data = new Uint8Array(w * h * l);
        for (let y = 0; y < h; y++) for (let z = 0; z < l; z++) for (let x = 0; x < w; x++) {
          const p = [a[0] + x, a[1] + y, a[2] + z], q = (y * l + z) * w + x, o = at(...p);
          if (o >= 0) { blocks[q] = s.blocks[o]; data[q] = s.data[o]; }
          else if (p[1] === 0 && lawn(p[0], p[2])) blocks[q] = 2;
        }
        const tiles = (s.tiles || []).filter(t => t.v.y.v < layers).map(t => {
          const c = structuredClone(t);
          c.v.x = PSE.nbt.I(t.v.x.v - a[0]); c.v.y = PSE.nbt.I(t.v.y.v + 1 - a[1]); c.v.z = PSE.nbt.I(t.v.z.v - a[2]);
          return c;
        });
        return { w, h, l, blocks, data, tiles };
      },
    };
  }
  const DOORS = new Uint8Array(65536);
  for (const id of [64, 71, 193, 194, 195, 196, 197]) DOORS[id] = 1;
  const fronts = new WeakMap();
  // Which way a building looks: the side its doors are closest to. An outside door counts for more than one deep inside.
  // The map asks each time it is drawn, so the answer is kept with the building.
  function front(s) {
    if (!fronts.has(s)) fronts.set(s, look(s));
    return fronts.get(s);
  }
  function look(s) {
    const votes = { south: 0, north: 0, west: 0, east: 0 };
    let door = false;
    const { w, l, blocks, data } = s;
    for (let i = 0; i < blocks.length; i++) {
      // Only the bottom half, so a door counts once.
      if (!DOORS[blocks[i]] || data[i] & 8) continue;
      const x = i % w, z = Math.floor(i / w) % l;
      const [side, far] = [['south', s.l - 1 - z], ['north', z], ['west', x], ['east', s.w - 1 - x]].sort((a, b) => a[1] - b[1])[0];
      votes[side] += 1 / (1 + far) ** 2;
      door = true;
    }
    return { side: door ? Object.keys(votes).sort((a, b) => votes[b] - votes[a])[0] : s.facing || 'south', door };
  }
  // The most blocks in one building, the empty space in it included. It goes for every export and import.
  const MAX = 110e6;
  PSE.schematic = { MAX, asWorld, read, write, rotate, front };
})();
