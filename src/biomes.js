// Biomes: where a PS4 chunk keeps them, and the color they give grass, leaves and water. The flat map and the 3D view both ask here, so they agree.
// The colors are the ones Java Edition shows for the same biomes. The block pictures are already in the colors of the plains, so what is asked for
// is how much more or less of each color a biome has than the plains.
(() => {
  const PSE = (globalThis.PSE ||= {});
  const HEAD = 0x4e, PLAINS = 1;
  // [grass, leaves and vines], and water where it is not the usual blue.
  const plains = ['91bd59', '77ab2f'], hot = ['bfb755', 'aea42a'], cold = ['80b497', '60a17b'], hills = ['8ab689', '6da36b'], mild = ['8eb971', '71a74d'];
  const taiga = ['86b783', '68a464'], jungle = ['59c93c', '30bb0b'], edge = ['64c73f', '3eb80f'], forest = ['79c05a', '59ae30'], birch = ['88bb67', '6ba941'];
  const swamp = ['6a7039', '6a7039', '617b64'], roofed = ['507a32', '59ae30'], mesa = ['90814d', '9e814d'], mushroom = ['55c93f', '2bbb0f'], mega = ['86b87f', '68a55f'];
  const COLORS = {
    0: mild, 1: plains, 2: hot, 3: hills, 4: forest, 5: taiga, 6: swamp, 7: mild, 8: hot, 9: mild, 10: [...cold, '3938c9'], 11: [...cold, '3938c9'], 12: cold, 13: cold,
    14: mushroom, 15: mushroom, 16: plains, 17: hot, 18: forest, 19: taiga, 20: hills, 21: jungle, 22: jungle, 23: edge, 24: mild, 25: hills, 26: ['83b593', '64a278', '3d57d6'],
    27: birch, 28: birch, 29: roofed, 30: [...cold, '3d57d6'], 31: [...cold, '3d57d6'], 32: mega, 33: mega, 34: hills, 35: hot, 36: hot, 37: mesa, 38: mesa, 39: mesa,
    44: [...mild, '43d5ee'], 45: [...mild, '45adf2'], 46: [...mild, '3d57d6'], 47: [...mild, '43d5ee'], 48: [...mild, '45adf2'], 49: [...mild, '3d57d6'], 50: [...mild, '3938c9'],
  };
  const rgb = hex => [0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16)), WATER = '3f76e4';
  // A rarer form of a biome has the number of the usual one and 128 more.
  const of = biome => COLORS[biome] || COLORS[biome - 128] || plains;
  // What takes the color of the biome: 0 nothing, 1 grass, 2 leaves and vines, 3 water. Spruce and birch leaves always keep their own color.
  const GRASS = 1, LEAVES = 2, WET = 3;
  const kind = (id, data = 0) => {
    if (id === 2 || id === 83) return GRASS;
    if (id === 31) return data ? GRASS : 0;
    if (id === 175) return (data & 7) === 2 || (data & 7) === 3 ? GRASS : 0;
    if (id === 18) return (data & 3) === 1 || (data & 3) === 2 ? 0 : LEAVES;
    if (id === 161 || id === 106) return LEAVES;
    return id === 8 || id === 9 ? WET : 0;
  };
  // For each kind and biome: red, green and blue compared with the plains, 1 for the same. Can be over 1.
  const made = [];
  function factor(k, biome) {
    const at = k * 256 + (biome & 255);
    return (made[at] ||= k ? rgb(of(biome & 255)[k - 1] || WATER).map((v, i) => v / rgb(plains[k - 1] || WATER)[i]) : [1, 1, 1]);
  }
  // The 256 biomes of a chunk, z * 16 + x, or null when the chunk is not as it should be. They come after the blocks and four lists of light.
  const kept = new WeakMap();
  function read(c) {
    let out = kept.get(c);
    if (out !== undefined) return out;
    out = null;
    if (c.length > HEAD) {
      let p = HEAD + (((c[0x1c] << 8) | c[0x1d]) << 8), k = 0;
      for (; k < 4 && p + 4 <= c.length; k++) {
        const n = ((c[p] << 24) | (c[p + 1] << 16) | (c[p + 2] << 8) | c[p + 3]) >>> 0;
        if (n > 128) break;
        p += 132 + n * 128;
      }
      if (k === 4 && p + 514 <= c.length) out = c.subarray(p + 258, p + 514);
    }
    kept.set(c, out);
    return out;
  }
  const NAMES = {
    0: 'Ocean', 1: 'Plains', 2: 'Desert', 3: 'Extreme hills', 4: 'Forest', 5: 'Taiga', 6: 'Swampland', 7: 'River', 8: 'Nether', 9: 'The End',
    10: 'Frozen ocean', 11: 'Frozen river', 12: 'Ice plains', 13: 'Ice mountains', 14: 'Mushroom island', 15: 'Mushroom shore', 16: 'Beach',
    17: 'Desert hills', 18: 'Forest hills', 19: 'Taiga hills', 20: 'Extreme hills edge', 21: 'Jungle', 22: 'Jungle hills', 23: 'Jungle edge',
    24: 'Deep ocean', 25: 'Stone beach', 26: 'Cold beach', 27: 'Birch forest', 28: 'Birch forest hills', 29: 'Roofed forest', 30: 'Cold taiga',
    31: 'Cold taiga hills', 32: 'Mega taiga', 33: 'Mega taiga hills', 34: 'Extreme hills+', 35: 'Savanna', 36: 'Savanna plateau', 37: 'Mesa',
    38: 'Mesa plateau F', 39: 'Mesa plateau', 40: 'Small end islands', 41: 'End midlands', 42: 'End highlands', 43: 'End barrens',
    44: 'Warm ocean', 45: 'Lukewarm ocean', 46: 'Cold ocean', 47: 'Deep warm ocean', 48: 'Deep lukewarm ocean', 49: 'Deep cold ocean', 50: 'Deep frozen ocean',
    127: 'The void', 129: 'Sunflower plains', 130: 'Desert M', 131: 'Extreme hills M', 132: 'Flower forest', 133: 'Taiga M', 134: 'Swampland M',
    140: 'Ice plains spikes', 149: 'Jungle M', 151: 'Jungle edge M', 155: 'Birch forest M', 156: 'Birch forest hills M', 157: 'Roofed forest M',
    158: 'Cold taiga M', 160: 'Mega spruce taiga', 161: 'Mega spruce taiga hills', 162: 'Extreme hills+ M', 163: 'Savanna M', 164: 'Savanna plateau M',
    165: 'Mesa (Bryce)', 166: 'Mesa plateau F M', 167: 'Mesa plateau M',
  };
  PSE.biomes = { name: id => NAMES[id] || `Biome ${id}`, read, kind, factor, GRASS, LEAVES, WET, PLAINS };
})();
