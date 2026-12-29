// Flies the camera through a world in a real Chrome and says where the time of a frame goes: the page's own work, the graphics card's, and the
// pauses in between. SAVE=<zip> picks a world (default: a made-up one, SIDE chunks each way), SLOW=<n> slows the page's processor n times,
// REF=<git ref> takes a commit instead of the working tree, SET=<js> runs before the view opens, SHOT=<png> keeps a picture.
// DIST=<chunks|auto|all> is the render distance under the view, QUALITY=<performance|fast|balanced|high|epic> the quality,
// CORES=<n> says the processor has that many, FLAGS=--force_low_power_gpu takes the graphics chip in the processor, as a laptop would.
const fs = require('fs'), os = require('os'), path = require('path');
const { serve, launch, sleep } = require('./chrome');
async function made(side) {
  const file = path.join(os.tmpdir(), `legacy-forge-mixed-${side}.zip`);
  if (fs.existsSync(file)) return file;
  const P = require('./load')(), main = (await P.zip.openSave(new Uint8Array(fs.readFileSync(path.join(__dirname, '..', 'test', 'fixtures', 'decrypted.zip'))))).main.bytes;
  const files = await require('./gen').files(P, 'mixed', side);
  fs.writeFileSync(file, P.zip.make([{ name: 'send with .0/GAMEDATA', bytes: main }, ...files.map(f => ({ name: 'send with .1/' + f.name, bytes: f.bytes }))]));
  return file;
}
const WATCH = `localStorage.clear(); if ('${process.env.DIST || ''}') for (const k of ['view3d-distance', 'view3d-distance-epic']) localStorage.setItem(k, '${process.env.DIST || ''}'); localStorage.setItem('view3d-quality', '${process.env.QUALITY || 'balanced'}'); (() => {
  const T = window.T = { js: [], gpu: [], gaps: [], frames: [], by: {}, built: [], bytes: 0, on: false };
  const add = (k, ms) => { const b = T.by[k] ||= { n: 0, ms: 0, max: 0 }; b.n++; b.ms += ms; b.max = Math.max(b.max, ms); };
  const timed = (k, f) => function (...a) { const t = performance.now(); try { return f.apply(this, a); } finally { if (T.on) add(k, performance.now() - t); } };
  T.timed = timed; if (+'${process.env.CORES || 0}') Object.defineProperty(Navigator.prototype, 'hardwareConcurrency', { get: () => +'${process.env.CORES || 0}' });
  const P = WebGL2RenderingContext.prototype, data = P.bufferData, raf = window.requestAnimationFrame.bind(window), wait = window.setTimeout.bind(window);
  P.bufferData = timed('upload', function (...a) { if (T.on) T.bytes += a[1].byteLength || 0; if ((a[1].byteLength || 0) > 400) T.last = performance.now(); return data.apply(this, a); });
  const part = P.bufferSubData;
  P.bufferSubData = timed('upload', function (...a) { if (T.on) T.bytes += a[2].byteLength; T.last = performance.now(); return part.apply(this, a); });
  let ext = null, open = [];
  window.requestAnimationFrame = f => raf(f.name !== 'draw' ? f : t => {
    const gl = window.CV?.getContext('webgl2'); let q = null;
    if (gl && T.on) { ext ||= gl.getExtension('EXT_disjoint_timer_query_webgl2'); if (ext) { q = gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, q); } }
    const n = PSE.ui.stats3d().views.map?.frames, s = performance.now(); f(t); const e = performance.now(), drew = PSE.ui.stats3d().views.map?.frames !== n;
    if (q) { gl.endQuery(ext.TIME_ELAPSED_EXT); open.push(q); }
    if (T.on && drew) { T.js.push(e - s); if (T.drew) T.gaps.push(t - T.drew); T.drew = t; }
    while (open.length && gl.getQueryParameter(open[0], gl.QUERY_RESULT_AVAILABLE)) { const d = open.shift(); const ms = gl.getQueryParameter(d, gl.QUERY_RESULT) / 1e6; if (T.on && ms > .02) T.gpu.push(ms); gl.deleteQuery(d); }
  });
  window.setTimeout = (f, ms, ...a) => wait(typeof f === 'function' && ['scan', 'growOverview'].includes(f.name) ? timed(f.name, f) : f, ms, ...a);
  const W = window.Worker;
  window.Worker = class extends W { set onmessage(f) { super.onmessage = timed('answers', function (e) { if (T.on && e.data?.ms) T.built.push(e.data.ms); return f.call(this, e); }); } get onmessage() { return super.onmessage; } };
})();`;
const TOOLS = `
  // The parts of the page's own work that could hold up a frame.
  for (const [k, on, name] of [['copy', PSE.ui.state.blocks.world, 'copy'], ['land', PSE.lod, 'columns'], ['plan', PSE.stream, 'plan'], ['caves', PSE.caves, 'look']]) { const f = on[name]; on[name] = T.timed(k, f); }
  window.sum = a => { const s = [...a].sort((x, y) => x - y), at = p => +(s[Math.min(s.length - 1, Math.floor(s.length * p))] || 0).toFixed(1); return { n: s.length, mid: at(.5), p95: at(.95), p99: at(.99), max: at(1) }; };
  window.tour = (ms, move) => new Promise(done => { Object.assign(T, { js: [], gpu: [], gaps: [], drew: 0, frames: [], by: {}, built: [], bytes: 0, on: true }); const from = PSE.ui.stats3d().views.map; let t0 = 0, last = 0;
    requestAnimationFrame(function step(t) { t0 ||= t; if (last) T.frames.push(t - last); const dt = last ? (t - last) / 1000 : 0; last = t;
      if (t - t0 > ms) { T.on = false; const s = PSE.ui.stats3d().views.map; return done({ frame: sum(T.frames), over20: T.frames.filter(x => x > 20).length, over33: T.frames.filter(x => x > 34).length, shown: s.frames - from.frames, between: sum(T.gaps), reach: s.reach, size: s.size?.join('x'), js: sum(T.js), gpu: sum(T.gpu), draws: Math.round((s.draws - from.draws) / Math.max(1, s.frames - from.frames)),
        by: Object.fromEntries(Object.entries(T.by).map(([k, b]) => [k, b.n + 'x ' + b.ms.toFixed(0) + 'ms max ' + b.max.toFixed(1)])), worker: sum(T.built), MB: +(T.bytes / 1e6).toFixed(1), levels: s.levels.join('/'), wanted: s.wanted }); }
      move(dt); CV.onpointerleave(); requestAnimationFrame(step); }); });`;
(async () => {
  const save = process.env.SAVE || await made(+process.env.SIDE || 96), slow = +process.env.SLOW || 1;
  const server = await serve(process.env.REF), chrome = await launch();
  try {
    const page = await chrome.open(server.url, WATCH);
    await page.until(`document.querySelector('input[type=file]')`); await page.pick(save);
    await page.until(`PSE.ui.state.blocks?.world`, 30000); await sleep(500);
    await page.run(TOOLS + `
      const style = document.createElement('style'); style.textContent = '.w3-canvas{position:fixed!important;left:0;top:0;width:2560px!important;height:1440px!important;max-width:none!important;max-height:none!important;z-index:99}'; document.head.append(style);
      const made = PSE.ui.world3d; PSE.ui.world3d = (w, d, s, o = {}) => { window.CAM ||= { x: s[0], y: 60, z: s[2], yaw: .7, pitch: .35, dist: 0, fly: true }; return made(w, d, s, { ...o, cam: CAM }); };
      location.hash = '#map'; 0`);
    if (process.env.SET) await page.run(process.env.SET + ';0');
    await sleep(800);
    if (slow > 1) await page.call('Emulation.setCPUThrottlingRate', { rate: slow });
    await page.run(`Object.assign(T, { by: {}, built: [], on: true }); window.t0 = performance.now(); if (!document.querySelector('canvas.w3-canvas')) PSE.ui.solidMap(); 0`);
    await page.until(`(window.CV = document.querySelector('canvas.w3-canvas'))?.width > 0`, 30000);
    const loaded = await page.run(`new Promise(done => { const end = performance.now() + 30000; const look = setInterval(() => { const v = PSE.ui.stats3d().views.map, now = performance.now(); if ((v.frames && T.last && now - T.last > 900) || now > end) { clearInterval(look); T.on = false; done({ ms: Math.round(T.last - t0), levels: v.levels.join('/'), MB: Math.round(v.residentBytes / 1e6), overview: v.overviewTiles, worker: sum(T.built), by: Object.fromEntries(Object.entries(T.by).map(([k, b]) => [k, b.n + 'x ' + b.ms.toFixed(0) + 'ms max ' + b.max.toFixed(1)])) }); } }, 50); })`);
    const say = (name, o) => console.log(name.padEnd(5), JSON.stringify(o).replace(/"/g, ''));
    say('card', await page.run(`(() => { const g = CV.getContext('webgl2'), e = g.getExtension('WEBGL_debug_renderer_info'); return g.getParameter(e.UNMASKED_RENDERER_WEBGL); })()`));
    say('load', loaded);
    if (process.env.SHOT) { await page.run(`Object.assign(CAM, { yaw: 2.3, pitch: .3, y: 90 }); CV.onpointerleave(); new Promise(r => setTimeout(r, 1500))`); }
    if (process.env.SHOT) fs.writeFileSync(process.env.SHOT, Buffer.from((await page.run(`CV.toDataURL('image/png')`)).split(',')[1], 'base64'));
    say('turn', await page.run(`tour(4000, dt => { CAM.yaw += dt * 1.2; })`));
    if (process.env.PROFILE) { await page.call('Profiler.enable'); await page.call('Profiler.start'); }
    say('fly', await page.run(`(CAM.yaw = .7, tour(8000, dt => { CAM.x += Math.sin(CAM.yaw) * dt * 120; CAM.z -= Math.cos(CAM.yaw) * dt * 120; CAM.yaw += dt * .5; }))`));
    if (process.env.PROFILE) {
      const { profile } = await page.call('Profiler.stop'), self = {}, ms = profile.timeDeltas, at = Object.fromEntries(profile.nodes.map(n => [n.id, n.callFrame]));
      profile.samples.forEach((id, i) => { const f = at[id], k = f.functionName + ' ' + f.url.split('/').pop() + ':' + f.lineNumber; self[k] = (self[k] || 0) + ms[i] / 1000; });
      // The longest stretches without a pause, and what they were made of.
      const runs = []; let run = null;
      profile.samples.forEach((id, i) => { const n = at[id].functionName, d = ms[i] / 1000; if (n === '(idle)' || n === '(program)') { run = null; return; } if (!run) runs.push(run = { ms: 0, by: {} }); run.ms += d; run.by[n] = (run.by[n] || 0) + d; });
      for (const r of runs.sort((x, y) => y.ms - x.ms).slice(0, 6)) console.log('stretch ' + r.ms.toFixed(0) + ' ms: ' + Object.entries(r.by).sort((x, y) => y[1] - x[1]).slice(0, 4).map(([k, v]) => k + ' ' + v.toFixed(0)).join(', '));
      console.log(Object.entries(self).sort((x, y) => y[1] - x[1]).slice(0, 24).map(([k, v]) => v.toFixed(0).padStart(6) + ' ms  ' + k).join('\n'));
    }
    if (page.errors.length) console.log('errors', page.errors.slice(0, 3));
  } finally { await chrome.close(); server.close(); }
})().catch(e => { console.error('FAILED', e.message); process.exit(1); });
