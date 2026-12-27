// Superflat worlds: which layers the game lays where nobody has been, as each version writes it down.
// Everywhere else that is { layers: [[block number, how many], ...] from the bottom up, biome: number }.
(() => {
  const PSE = (globalThis.PSE ||= {});
  const NAME = 'Classic Flat', SIZE = 1024;
  const classic = () => ({ layers: [[7, 1], [3, 2], [2, 1]], biome: 1 });
  const clean = (layers, biome) => {
    const out = layers.filter(([id, n]) => id >= 0 && n > 0).map(([id, n]) => [id, Math.min(256, n)]);
    return out.length ? { layers: out, biome } : null;
  };

  // ---- PS4: 5, a name, the layers as two numbers each, then what grows on it: 16 is the biome. Zeros fill the rest. ----
  function read(b) {
    if (!b || b.length < 8 || b[0] !== 5) return null;
    const u16 = i => ((b[i] & 255) << 8) | (b[i + 1] & 255);
    let p = 3 + u16(1);
    const n = b[p++], layers = [];
    if (!n || p + n * 4 + 5 > b.length) return null;
    for (let i = 0; i < n; i++, p += 4) layers.push([u16(p), u16(p + 2)]);
    return clean(layers, b[p] && b[p + 1] === 16 ? u16(p + 3) : 1);
  }
  function write({ layers, biome }) {
    const out = new Uint8Array(SIZE), d = new DataView(out.buffer), some = layers.slice(0, 200);
    out[0] = 5; d.setUint16(1, NAME.length); out.set(new TextEncoder().encode(NAME), 3);
    let p = 3 + NAME.length;
    out[p++] = some.length;
    for (const [id, n] of some) { d.setUint16(p, id); d.setUint16(p + 2, n); p += 4; }
    out.set([1, 16, 1], p); d.setUint16(p + 3, biome);
    return out;
  }
  // Makes the land around a console world flat, or normal when "flat" is null. detail: write the layers too.
  function apply(data, flat, detail = true) {
    const N = PSE.nbt;
    data.generatorName = N.Str(flat ? 'flat' : 'default'); data.generatorVersion = N.I(flat ? 0 : 1);
    if (flat && detail) data.generatorOptions = { t: 7, v: write(flat) };
    else delete data.generatorOptions;
  }
  // The same from a level.dat's own values, or null when the world is not flat.
  const ofConsole = data => (data.generatorName?.v === 'flat' ? (data.generatorOptions?.t === 7 && read(data.generatorOptions.v)) || classic() : null);

  // ---- Java ----
  const bare = n => String(n).replace(/^minecraft:/, '');
  const named = s => clean([...(s.layers || [])].map(l => {
    const r = PSE.javablocks.lookup('minecraft:' + bare(l.block), {});
    return [r ? r[0] : 1, Number(l.height)];
  }), PSE.javachunk.biomeNamed(s.biome || 'plains'));
  // "3;minecraft:bedrock,2*minecraft:dirt,minecraft:grass;1;village", and before 1.8 "2;7,2x3,2;1;village".
  function spelled(text) {
    const [version, list, biome] = text.split(';');
    if (!list) return null;
    return clean(list.split(',').map(part => {
      const [, n, block] = /^(?:(\d+)[x*])?(.+)$/.exec(part.trim()) || [], id = bare(block ?? '').replace(/:\d+$/, '');
      return [/^\d+$/.test(id) ? +id : version > 2 ? PSE.items.BLOCKS.indexOf(id) : -1, +(n || 1)];
    }), /^\d+$/.test(biome) ? +biome : 1);
  }
  // root: level.dat's Data. made: what world_gen_settings.dat holds, since 26.1.
  function ofJava(root, made) {
    const g = (made?.dimensions || root.WorldGenSettings?.dimensions)?.['minecraft:overworld']?.generator;
    if (g) return bare(g.type) === 'flat' ? named(g.settings || {}) || classic() : null;
    if (String(root.generatorName).toLowerCase() !== 'flat') return null;
    const o = root.generatorOptions;
    return (typeof o === 'string' ? spelled(o) : o?.layers ? named(o) : null) || classic();
  }
  // ---- Bedrock: a Superflat world is number 2, with its layers written as JSON ----
  function ofBedrock(level) {
    if (level.Generator !== 2) return null;
    try {
      const f = JSON.parse(level.FlatWorldLayers), list = (f.block_layers || []).map(l => {
        const e = PSE.bedrockworld.entry({ name: l.block_name ?? 'minecraft:stone', states: {} }), r = e.Legacy || PSE.javablocks.lookup(e.Name, {});
        return [r ? r[0] : 1, Number(l.count)];
      });
      // Old worlds were moved up to where new ones start, on a cushion of air that is not theirs.
      if (list.length > 1 && list[0][0] === 0) list.shift();
      return clean(list, f.biome_id ?? 1) || classic();
    } catch { return classic(); }
  }
  // Numbers past 255 are blocks Java 1.12 does not have.
  const toJava = ({ layers, biome }) => `2;${layers.map(([id, n]) => (n > 1 ? n + 'x' : '') + (id > 255 ? 1 : id)).join(',')};${biome < 40 || (biome > 126 && biome < 168) ? biome : 1};`;
  PSE.flatworld = { read, write, apply, ofConsole, ofJava, ofBedrock, toJava, classic };
})();
