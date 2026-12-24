// Light worked out after an edit is exactly what one plain walk over the whole world gives, also round the corner where four chunks meet.
const { test } = require('node:test'), assert = require('node:assert');
for (const f of ['nbt', 'archive', 'legacychunk', 'javaconvert', 'terrain']) require(`../src/${f}.js`);
const L = PSE.legacychunk, R = 3, SIDE = R * 2 * 16;
const flat = () => { const b = new Uint16Array(65536); b.fill(7 << 4, 0, 256); b.fill(1 << 4, 256, 512); return b; };
async function world() {
  const list = [];
  for (let x = -R; x < R; x++) for (let z = -R; z < R; z++) {
    const blocks = flat(), liquid = new Uint16Array(65536), lit = L.light(blocks, liquid);
    list.push({ x, z, time: 0, bytes: await PSE.javaconvert.stored(L.encode({ x, z, blocks, liquid, sky: lit.sky, light: lit.light, heights: L.heights(blocks), biomes: new Uint8Array(256), tiles: [], time: 0n })) });
  }
  return PSE.terrain.open(PSE.javaconvert.regionFiles(0, list));
}
// All of the world as one box, lit in one go.
function plain(chunks) {
  const at = (x, y, z) => (y * SIDE + z) * SIDE + x, H = 40, op = new Uint8Array(SIDE * SIDE * H), light = new Uint8Array(op.length), sky = new Uint8Array(op.length);
  for (const c of chunks) for (let i = 0; i < H * 256; i++) { const id = c.blocks[i] >> 4, k = at((c.x + R) * 16 + (i & 15), i >> 8, (c.z + R) * 16 + ((i >> 4) & 15)); op[k] = L.opacity[id]; light[k] = L.glow[id]; }
  for (let x = 0; x < SIDE; x++) for (let z = 0; z < SIDE; z++) for (let y = H - 1, v = 15; y >= 0; y--) { const o = op[at(x, y, z)]; v = o >= 15 ? 0 : Math.max(0, v - o); sky[at(x, y, z)] = v; }
  for (const f of [light, sky]) {
    const q = []; f.forEach((v, i) => { if (v > 1) q.push(i); });
    for (let h = 0; h < q.length; h++) {
      const i = q[h], v = f[i], x = i % SIDE, z = Math.floor(i / SIDE) % SIDE, y = Math.floor(i / SIDE / SIDE);
      for (const [a, b, c] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
        const X = x + a, Y = y + b, Z = z + c;
        if (X < 0 || Z < 0 || Y < 0 || X >= SIDE || Z >= SIDE || Y >= H) continue;
        const j = at(X, Y, Z), n = v - Math.max(1, op[j]);
        if (op[j] < 15 && n > f[j]) { f[j] = n; q.push(j); }
      }
    }
  }
  return { H, light: (x, y, z) => light[at(x, y, z)], sky: (x, y, z) => sky[at(x, y, z)] };
}
function wrong(w) {
  const chunks = w.rawChunks().map(c => ({ ...L.decode(c.raw), x: c.x, z: c.z })), good = plain(chunks);
  let n = 0;
  for (const c of chunks) for (let i = 0; i < good.H * 256; i++) { const p = [(c.x + R) * 16 + (i & 15), i >> 8, (c.z + R) * 16 + ((i >> 4) & 15)]; if (c.light[i] !== good.light(...p) || c.sky[i] !== good.sky(...p)) n++; }
  return n;
}
test('light goes round a wall where four chunks meet, and is taken away again', async () => {
  const w = await world();
  // A dark box over the corner, open inside, with walls that let the light pass only by going through all four chunks.
  w.fill(0, [-8, 2, -8], [7, 8, 7], 1); w.fill(0, [-7, 3, -7], [6, 3, 6], 0);
  w.fill(0, [0, 3, -7], [0, 3, -2], 1);
  w.fill(0, [2, 3, 1], [6, 3, 1], 1);
  assert.equal(wrong(w), 0, 'before the lamp');
  w.fill(0, [-2, 3, -3], [-2, 3, -3], 89); assert.equal(wrong(w), 0, 'with a lamp');
  w.fill(0, [-2, 3, -3], [-2, 3, -3], 0); assert.equal(wrong(w), 0, 'without it again');
});
test('many edits by chance around that corner leave every light right', async () => {
  const w = await world();
  let seed = 11; const rnd = n => { seed = (seed * 1103515245 + 12345) % 2147483648; return (seed >> 8) % n; };
  w.fill(0, [-9, 2, -9], [8, 9, 8], 1); w.fill(0, [-8, 3, -8], [7, 5, 7], 0);
  for (let k = 0; k < 40; k++) {
    const a = [rnd(16) - 8, 3, rnd(16) - 8], along = rnd(2) * 2, b = a.slice(); b[1] = 5; b[along] = Math.min(7, b[along] + rnd(9));
    try { w.fill(0, a, k % 5 === 0 ? a : b, k % 5 === 0 ? 89 : k % 7 === 6 ? 0 : 1); } catch (e) { assert.fail(e.message); }
    assert.equal(wrong(w), 0, 'edit ' + k);
  }
});
