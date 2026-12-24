// The practice world of the tour: a small flat world with a house, trees and a pond, made here so that nobody needs a save to try the site.
(() => {
  const PSE = (globalThis.PSE ||= {});
  const NAME = 'You', SPAWN = [8, 5, 14], HALF = 4; // chunks each way from the middle
  const at = (x, y, z) => y * 256 + z * 16 + x;

  // Puts every block of the world down by its place: put(x, y, z, id, data).
  function build(put) {
    const box = (a, b, id, data = 0) => { for (let x = a[0]; x <= b[0]; x++) for (let y = a[1]; y <= b[1]; y++) for (let z = a[2]; z <= b[2]; z++) put(x, y, z, id, data); };
    const end = HALF * 16 - 1, start = -HALF * 16;
    box([start, 0, start], [end, 0, end], 7); box([start, 1, start], [end, 3, end], 3); box([start, 4, start], [end, 4, end], 2);
    // The house: stone brick floor, plank walls with log corners, a door way, windows and a stepped roof.
    box([2, 4, 0], [14, 4, 10], 98); box([2, 5, 0], [14, 8, 10], 5); box([3, 5, 1], [13, 8, 9], 0);
    for (const x of [2, 14]) for (const z of [0, 10]) box([x, 5, z], [x, 8, z], 17);
    box([8, 5, 10], [8, 6, 10], 0);
    for (const x of [5, 11]) for (const z of [0, 10]) box([x - 1, 6, z], [x, 7, z], 20);
    for (const x of [2, 14]) box([x, 6, 4], [x, 7, 6], 20);
    for (let i = 0; i < 6; i++) box([1, 9 + i, i - 1], [15, 9 + i, 11 - i], i === 5 ? 98 : 45);
    for (const [x, z] of [[4, 2], [12, 2], [4, 8], [12, 8]]) put(x, 5, z, 89);
    put(8, 5, 2, 58); put(9, 5, 2, 47); put(7, 5, 2, 47);
    // A path from the door to the pond, and the pond.
    box([7, 4, 11], [9, 4, 26], 13);
    for (let x = -4; x <= 20; x++) for (let z = 27; z <= 43; z++) { const d = ((x - 8) / 12) ** 2 + ((z - 35) / 8) ** 2; if (d <= 1.25) put(x, 4, z, 12); if (d <= 1) { put(x, 4, z, 9); put(x, 3, z, 9); put(x, 2, z, 12); } }
    for (const [x, z, h] of [[-9, 6, 5], [-15, 20, 6], [24, 8, 5], [28, 24, 6], [-6, -12, 6], [20, -14, 5], [34, -4, 5], [-26, -6, 6], [-24, 34, 5], [36, 40, 6]]) {
      box([x - 2, 3 + h, z - 2], [x + 2, 4 + h, z + 2], 18); box([x - 1, 5 + h, z - 1], [x + 1, 6 + h, z + 1], 18); box([x, 5, z], [x, 4 + h, z], 17);
    }
    // Flowers and grass, always in the same places.
    for (let i = 0, n = 7; i < 260; i++) { n = (n * 1103515245 + 12345) % 2147483648; const x = (n >> 8) % (end * 2) - end, z = (n >> 17) % (end * 2) - end; put(x, 5, z, i % 9 ? 31 : i % 2 ? 37 : 38, i % 9 ? 1 : 0, true); }
  }
  function chunks() {
    const L = PSE.legacychunk, all = new Map();
    for (let x = -HALF; x < HALF; x++) for (let z = -HALF; z < HALF; z++) all.set(x + ':' + z, { x, z, blocks: new Uint16Array(65536) });
    // gently: only on grass, and only where nothing is.
    build((x, y, z, id, data = 0, gently = false) => {
      const c = all.get((x >> 4) + ':' + (z >> 4)), i = at(x & 15, y, z & 15);
      if (!c || gently && (c.blocks[i] || c.blocks[i - 256] >> 4 !== 2)) return;
      c.blocks[i] = id << 4 | data;
    });
    return [...all.values()].map(c => {
      const liquid = new Uint16Array(65536), lit = L.light(c.blocks, liquid);
      return { x: c.x, z: c.z, raw: L.encode({ ...c, liquid, sky: lit.sky, light: lit.light, heights: L.heights(c.blocks), biomes: new Uint8Array(256).fill(1), tiles: [], time: 0n }) };
    });
  }
  function player() {
    const N = PSE.nbt, floats = (t, l) => N.List(t, l.map(t === 6 ? N.D : N.F));
    const bare = N.write('', N.C({
      UUID: N.Str(called()), Pos: floats(6, [SPAWN[0] + .5, SPAWN[1], SPAWN[2] + .5]), Motion: floats(6, [0, 0, 0]), Rotation: floats(5, [180, 0]), Dimension: N.I(0),
      Health: N.F(20), foodLevel: N.I(20), foodSaturationLevel: N.F(5), XpLevel: N.I(0), XpP: N.F(0), XpTotal: N.I(0), DataVersion: N.I(1024), GamePrivileges: N.I(0),
      Inventory: N.List(10, []), EnderItems: N.List(10, []),
    }));
    const item = (id, slot, count = 1) => ({ id: 'minecraft:' + id, slot, count, damage: 0 });
    return PSE.players.setItems(bare, 'Inventory', [item('iron_sword', 0), item('iron_pickaxe', 1), item('torch', 2, 32), item('bread', 8, 12)]);
  }
  function map() {
    const N = PSE.nbt, colors = N.read(PSE.players.patch(N.write('', N.C({})), v => { v.c = { t: 7, v: new Uint8Array(16384) }; })).tag.v.c;
    return N.write('', N.C({ data: N.C({ unlimitedTracking: N.B(0), scale: N.B(3), dimension: N.B(0), xCenter: N.I(0), zCenter: N.I(0), trackingPosition: N.B(1), width: N.S(128), colors, height: N.S(128), locked: N.B(0), lockIndex: N.S(0) }) }));
  }
  // The world as the zip the bot would send: a GAMEDATA and its block files.
  // The player's name, in the language of the page.
  const called = () => PSE.lang?.name(NAME) ?? NAME;
  async function zip() {
    const J = PSE.javaconvert, stored = [], W = PSE.world;
    for (const c of chunks()) stored.push({ x: c.x, z: c.z, time: 0, bytes: await J.stored(c.raw) });
    const files = new Map([
      ['level.dat', PSE.anyworld.level({ name: 'Practice world', spawn: SPAWN, play: { mode: 1, day: 6000 } })],
      ['P_0_0_' + called() + '.dat', player()], ['data/map_0.dat', map()], [W.MAP_TABLE, W.mapTable([0])],
      ...Object.values(PSE.wallmaps.ENTITIES).map(n => [n, new Uint8Array(4)]),
    ]);
    const main = await PSE.consolewrite.wrapped(PSE.consolewrite.table([...files], false, 11), false);
    return PSE.zip.make([{ name: 'GAMEDATA', bytes: main }, ...J.regionFiles(0, stored)]);
  }
  PSE.practice = { NAME, SPAWN, zip };
})();
