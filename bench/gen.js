// Made-up worlds in the PS4 region layout, the same on every run. They are not real saves.
const zlib = require('zlib'), fs = require('fs'), path = require('path');
const SIDE = 8; // chunks each way
const rand = seed => () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
const height = (x, z) => Math.floor(24 + 7 * Math.sin(x / 11) + 5 * Math.cos(z / 7) + 3 * Math.sin((x + z) / 5));

// Each world is a list of [x, y, z, id, data] plus the chests and signs that go with it.
function blocks(kind) {
  const n = SIDE * 16, h = 64, ids = new Uint16Array(n * h * n), data = new Uint8Array(n * h * n), tiles = [], r = rand(7);
  const set = (x, y, z, id, d = 0) => { if (x >= 0 && z >= 0 && y >= 0 && x < n && z < n && y < h) { ids[(y * n + z) * n + x] = id; data[(y * n + z) * n + x] = d; } };
  for (let x = 0; x < n; x++) for (let z = 0; z < n; z++) {
    if (kind === 'empty') continue;
    const top = kind === 'solid' || kind === 'caves' ? 47 : height(x, z);
    for (let y = 0; y <= top; y++) {
      if (kind === 'caves' && Math.sin(x / 4) + Math.sin(y / 3) + Math.sin(z / 5) + Math.sin((x + y + z) / 7) > 1.3) continue;
      set(x, y, z, y === 0 ? 7 : y === top && kind !== 'solid' ? 2 : y > top - 4 && kind !== 'solid' ? 3 : 1);
    }
    if (kind === 'caves' && r() < .01) set(x, 20 + Math.floor(r() * 20), z, 56);
  }
  if (kind === 'trees' || kind === 'mixed') for (let t = 0; t < n * n / 60; t++) {
    const x = Math.floor(r() * n), z = Math.floor(r() * n), y = height(x, z) + 1;
    for (let dy = 2; dy <= 5; dy++) for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) if (Math.abs(dx) + Math.abs(dz) + Math.max(0, dy - 3) < 4) set(x + dx, y + dy, z + dz, 18, t & 3);
    for (let dy = 0; dy < 4; dy++) set(x, y + dy, z, 17, t & 3);
  }
  if (kind === 'trees') for (let x = 0; x < n; x++) for (let z = 0; z < n; z++) for (let y = height(x, z) + 1; y <= 20; y++) set(x, y, z, 9);
  if (kind === 'mixed') {
    const PARTS = [44, 53, 85, 102, 95, 160, 20, 50, 37, 31, 63, 68, 54, 64, 96, 107, 139, 171, 78, 126, 134, 198, 349, 26, 144, 176, 55, 93, 149, 33, 154, 118, 101, 65, 66, 77, 70];
    for (let t = 0; t < n * n / 6; t++) {
      const x = Math.floor(r() * n), z = Math.floor(r() * n), y = height(x, z) + 1, id = PARTS[t % PARTS.length], d = Math.floor(r() * 16);
      set(x, y, z, id, d);
      if (r() < .5) set(x + 1, y, z, id, d);
      if (id === 54) tiles.push({ id: 'Chest', x, y, z });
      if (id === 63 || id === 68) tiles.push({ id: 'Sign', x, y, z, text: 'hello ' + (t % 5) });
      if (id === 144) tiles.push({ id: 'Skull', x, y, z, skull: t % 6 });
    }
    // Walled boxes with a glass side, so there are flat faces to join and see-through ones.
    for (let t = 0; t < 40; t++) {
      const x = Math.floor(r() * (n - 9)), z = Math.floor(r() * (n - 9)), y = 36;
      for (let i = 0; i < 8; i++) for (let j = 0; j < 6; j++) { set(x + i, y + j, z, 5); set(x + i, y + j, z + 7, 95, t & 15); set(x, y + j, z + i, 45); set(x + 7, y + j, z + i, 20); }
    }
  }
  return { w: n, h, l: n, blocks: ids, data, tiles };
}

// An empty chunk: header, a little padding where light and biomes would be, then its NBT.
function chunk(PSE, cx, cz) {
  const N = PSE.nbt, tail = N.write('', N.C({ Entities: N.List(0, []), TileEntities: N.List(0, []) }));
  const raw = new Uint8Array(0x4e + 256 + tail.length), v = new DataView(raw.buffer);
  raw[1] = 12; v.setInt32(4, cx); v.setInt32(8, cz); raw.set(tail, 0x4e + 256);
  return raw;
}
function region(PSE, chunks) {
  const packed = chunks.map(raw => ({ raw, z: zlib.deflateSync(raw) }));
  const sizes = packed.map(p => Math.ceil((p.z.length + 8) / 4096));
  const bytes = new Uint8Array((2 + sizes.reduce((a, b) => a + b, 0)) * 4096), v = new DataView(bytes.buffer);
  let sector = 2;
  packed.forEach((p, i) => {
    v.setUint32(i * 4, ((sector << 8) | sizes[i]) >>> 0, true);
    v.setUint32(sector * 4096, (p.z.length | 0x40000000) >>> 0, true); v.setUint32(sector * 4096 + 4, p.raw.length, true);
    bytes.set(p.z, sector * 4096 + 8); sector += sizes[i];
  });
  return PSE.terrain.pack(bytes);
}

// Writes the world once, with whichever engine is given, and returns its region files.
// side is how many chunks each way; bigger worlds repeat the same 8 by 8 chunks of building.
async function files(PSE, kind, side = SIDE) {
  if (kind === 'real') {
    const dir = path.join(__dirname, '..', 'test', 'fixtures', 'regions');
    return fs.readdirSync(dir).map(name => ({ name, bytes: new Uint8Array(fs.readFileSync(path.join(dir, name))) }));
  }
  // A region file holds 32 by 32 chunks, so a bigger world is several files.
  const regions = new Map();
  for (let cx = 0; cx < side; cx++) for (let cz = 0; cz < side; cz++) {
    const k = `${cx >> 5},${cz >> 5}`;
    if (!regions.has(k)) regions.set(k, []);
    regions.get(k).push(chunk(PSE, cx, cz));
  }
  const empty = [...regions].map(([k, list]) => { const [rx, rz] = k.split(',').map(n => n.toString(16).padStart(2, '0')); return { name: `GAMEDATA_0000${rx}${rz}`, bytes: region(PSE, list) }; });
  const world = await PSE.terrain.open(empty);
  if (kind === 'empty') return empty;
  const s = blocks(kind), N = PSE.nbt;
  s.tiles = s.tiles.map(t => N.C({ id: N.Str(t.id), x: N.I(t.x), y: N.I(t.y), z: N.I(t.z), ...(t.text ? { Text1: N.Str(t.text) } : {}), ...(t.skull != null ? { SkullType: N.B(t.skull), Rot: N.B(t.skull * 2) } : {}) }));
  for (let x = 0; x < side; x += SIDE) for (let z = 0; z < side; z += SIDE) if (!world.paste(0, [x * 16, 0, z * 16], s)) throw new Error('could not build ' + kind);
  return world.export();
}
module.exports = { files, SIDE, KINDS: ['empty', 'solid', 'rolling', 'caves', 'trees', 'mixed', 'real'] };
