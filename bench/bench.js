// Timings on made-up worlds (and the test fixture's real one), in Node on this PC. Not a PS4 or browser measurement.
// node --expose-gc --max-semi-space-size=512 bench/bench.js [git ref, or nothing for the working tree] > out.json
const load = require('./load'), C = require('./common');
const PSE = load(process.argv[2]), RUNS = 9;
let parsing = 0, parses = 0;
const read = PSE.nbt.read;
PSE.nbt.read = b => { const t = performance.now(); parses++; try { return read(b); } finally { parsing += performance.now() - t; } };
const stat = a => { const s = [...a].sort((x, y) => x - y); return { med: s[Math.floor(s.length / 2)], p95: s[Math.min(s.length - 1, Math.ceil(s.length * .95) - 1)] }; };

(async () => {
  const out = {};
  for (const kind of C.gen.KINDS) {
    const files = await C.gen.files(load('48781ec'), kind), t = { copy: [], extras: [], build: [], split: [], total: [], cull: [] };
    let meshes, counts;
    for (let run = -1; run < RUNS; run++) {
      const world = await C.open(PSE, files), chunks = C.pick(world, kind !== 'real'), sum = { copy: 0, build: 0, split: 0 };
      parsing = 0; parses = 0; meshes = []; counts = { chunks: chunks.length, triangles: 0 };
      global.gc();
      for (const c of chunks) {
        let a = performance.now(); const s = C.copy(world, c); let b = performance.now(); sum.copy += b - a;
        const m = C.build(PSE, s, c); a = performance.now(); sum.build += a - b;
        if (!m.count) continue;
        const split = PSE.mesh.split(m.bytes); sum.split += performance.now() - a;
        meshes.push({ box: C.meshBox(c), parts: split.parts, glass: split.parts.some(p => p.glass) }); counts.triangles += m.count / 3;
      }
      counts.parses = parses;
      if (run < 0) continue;
      for (const k in sum) t[k].push(sum[k]);
      t.extras.push(parsing); t.total.push(sum.copy + sum.build + sum.split);
    }
    const b = meshes[0]?.box || [0, 0, 0], cams = C.views([b[0] + 40, 30, b[2] + 40]);
    let calls = 0, tris = 0;
    const count = (f, n) => { calls++; tris += n / 3; };
    for (const cam of cams) C.frame(PSE, meshes, cam, count);
    counts.calls = calls / cams.length; counts.drawnTriangles = tris / cams.length;
    const none = () => {};
    for (let run = -3; run < RUNS; run++) {
      const a = performance.now();
      for (let k = 0; k < 5; k++) for (const cam of cams) C.frame(PSE, meshes, cam, none);
      if (run >= 0) t.cull.push((performance.now() - a) / (cams.length * 5));
    }
    global.gc();
    const before = process.memoryUsage().heapUsed;
    for (const cam of cams) C.frame(PSE, meshes, cam, none);
    counts.bytesPerFrame = (process.memoryUsage().heapUsed - before) / cams.length;
    out[kind] = { ...counts, ...Object.fromEntries(Object.entries(t).map(([k, v]) => [k, stat(v)])) };
    process.stderr.write(kind + ' ');
  }
  console.log(JSON.stringify(out));
})();
