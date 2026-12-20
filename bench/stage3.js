// Stage 2 against Stage 3 in a real Chrome with the real WebGL2 renderer: load times, GPU buffer bytes, process memory, frame times, draw calls.
// node bench/stage3.js path/to/Decrypted-Saves.zip [runs] [out.json]
// To narrow it: ONLY=text keeps the worlds whose name has it, TARGETS=stage2 or stage3, SIDES=8,16 sets the made-up worlds (chunks each way).
// GPU memory: the page counts every byte it hands to bufferData and takes back with deleteBuffer ("gpuLive"), which is exactly what the page holds in
// vertex buffers. Chrome's GPU process is read from the operating system too ("gpuProc"), but that holds the driver, the textures and the
// other tabs of this throwaway profile as well, so it is a coarse figure. Neither is the graphics card's own counter, which Chrome does not offer.
const fs = require('fs'), os = require('os'), path = require('path');
const { spawn } = require('child_process');
const { serve, launch, sleep } = require('./chrome');
const gen = require('./gen'), load = require('./load');
const [save, runs = 3, outFile = 'out/stage3.json'] = process.argv.slice(2);
const STAGE2 = '987070b';

async function worlds(dir) {
  const P = load(), zip = async p => P.zip.openSave(new Uint8Array(fs.readFileSync(p)));
  const main = (await zip(path.join(__dirname, '..', 'test', 'fixtures', 'decrypted.zip'))).main.bytes;
  const out = [];
  for (const side of (process.env.SIDES || '8,16,32,128').split(',').map(Number)) {
    const files = await gen.files(P, 'mixed', side), file = path.join(dir, `mixed-${side}.zip`);
    fs.writeFileSync(file, P.zip.make([{ name: 'send with .0/GAMEDATA', bytes: main }, ...files.map(f => ({ name: 'send with .1/' + f.name, bytes: f.bytes }))]));
    out.push({ name: `${(side * side).toLocaleString('en')} chunks`, file });
  }
  if (save) out.push({ name: 'your save', file: save });
  return out;
}

const WATCH = `
  window.seen = { t0: 0, useful: 0, uploads: 0, last: 0, gpuLive: 0, gpuPeak: 0, draws: 0, frames: [], drawsPerFrame: [], long: [], posted: 0, answered: 0, inFlight: 0, inFlightMax: 0, workers: 0, heap: 0, marks: {} };
  const buffers = new WeakMap(), binding = new WeakMap(), proto = WebGL2RenderingContext.prototype;
  const bind = proto.bindBuffer, data = proto.bufferData, del = proto.deleteBuffer, drawA = proto.drawArrays;
  proto.bindBuffer = function (t, b) { if (t === this.ARRAY_BUFFER) binding.set(this, b); return bind.call(this, t, b); };
  proto.bufferData = function (t, d, u) {
    const b = t === this.ARRAY_BUFFER ? binding.get(this) : null, n = typeof d === 'number' ? d : d.byteLength;
    if (b) {
      seen.gpuLive += n - (buffers.get(b) || 0); buffers.set(b, n);
      seen.gpuPeak = Math.max(seen.gpuPeak, seen.gpuLive);
      if (seen.t0 && !(d instanceof Float32Array)) { seen.uploads++; seen.last = performance.now(); }
    }
    return data.call(this, t, d, u);
  };
  proto.deleteBuffer = function (b) { if (b && buffers.has(b)) { seen.gpuLive -= buffers.get(b); buffers.delete(b); } return del.call(this, b); };
  proto.drawArrays = function (...a) { seen.draws++; return drawA.apply(this, a); };
  const W = window.Worker;
  window.Worker = class extends W {
    constructor(...a) { super(...a); seen.workers++; this.addEventListener('message', e => { if (e.data && e.data.id) { seen.answered++; seen.inFlight--; } }); }
    postMessage(m, t) { if (m && m.id) { seen.posted++; seen.inFlight++; seen.inFlightMax = Math.max(seen.inFlightMax, seen.inFlight); } return super.postMessage(m, t); }
  };
  new PerformanceObserver(list => { for (const e of list.getEntries()) seen.long.push([e.startTime, e.duration]); }).observe({ type: 'longtask', buffered: true });
  requestAnimationFrame(function tick(t) { seen.frames.push(t); seen.drawsPerFrame.push(seen.draws); seen.draws = 0; seen.heap = Math.max(seen.heap, performance.memory.usedJSHeapSize); requestAnimationFrame(tick); });
  document.addEventListener('change', e => { if (e.target.type === 'file') seen.t0 = performance.now(); }, true);
  // Useful: a quarter of the sampled points are drawn and are not sky. A blank canvas does not count.
  const SKY = [135, 184, 235];
  setInterval(() => {
    const cv = document.querySelector('canvas.w3-canvas');
    if (!cv || !seen.t0 || seen.useful || !cv.width) return;
    const g = cv.getContext('webgl2'), px = new Uint8Array(4); let solid = 0, total = 0;
    for (let i = 1; i < 10; i++) for (let j = 1; j < 10; j++) {
      g.readPixels(Math.floor(cv.width * i / 10), Math.floor(cv.height * j / 10), 1, 1, g.RGBA, g.UNSIGNED_BYTE, px); total++;
      if (px[3] === 255 && Math.abs(px[0] - SKY[0]) + Math.abs(px[1] - SKY[1]) + Math.abs(px[2] - SKY[2]) > 24) solid++;
    }
    if (solid / total > .25) seen.useful = performance.now();
  }, 40);
  let there = false;
  setInterval(() => {
    if (there || !seen.t0 || document.querySelector('#nav')?.hidden !== false) return;
    if (location.hash !== '#map') location.hash = '#map';
    const b = [...document.querySelectorAll('button')].find(b => b.textContent === '3D view');
    if (b) { there = true; b.click(); }
  }, 50);
  localStorage.clear();
`;

function memory(pids) {
  const ps = spawn('powershell', ['-NoProfile', '-Command', `while($true){ $s=0; Get-Process -Id ${pids.join(',')} -ErrorAction SilentlyContinue | % { $s += $_.PrivateMemorySize64 }; [Console]::Out.WriteLine($s); Start-Sleep -Milliseconds 250 }`]);
  const got = { peak: 0, now: 0 };
  let rest = '';
  ps.stdout.on('data', d => { const lines = (rest + d).split('\n'); rest = lines.pop(); for (const l of lines) if (+l) { got.now = +l; got.peak = Math.max(got.peak, got.now); } });
  got.stop = () => ps.kill();
  return got;
}
const sorted = a => [...a].sort((x, y) => x - y);
const at = (a, q) => sorted(a)[Math.min(a.length - 1, Math.floor(a.length * q))] ?? 0;

async function once(url, world) {
  const chrome = await launch();
  try {
    const page = await chrome.open(url, WATCH);
    await page.until(`document.querySelector('input[type=file]')`);
    await sleep(500);
    const { processInfo } = await chrome.send('SystemInfo.getProcessInfo');
    const mem = { renderer: memory(processInfo.filter(p => p.type === 'renderer').map(p => p.id)), gpu: memory(processInfo.filter(p => p.type === 'GPU').map(p => p.id)) };
    await sleep(1000);
    const metrics = async () => Object.fromEntries((await page.call('Performance.getMetrics')).metrics.map(m => [m.name, m.value]));
    const out = { errors: [] };
    const before = { renderer: mem.renderer.now, gpu: mem.gpu.now };
    await page.pick(world.file);
    // Time until the picture is useful, and until nothing more is being built.
    await page.until(`seen.useful > 0`, +process.env.USEFUL_WAIT || 180000).catch(e => { throw new Error(e.message + ' | page errors: ' + JSON.stringify(page.errors.slice(0, 4)) + ' | logs: ' + JSON.stringify((page.logs || []).slice(-6))); });
    out.useful = await page.run(`seen.useful - seen.t0`);
    await page.until(`seen.uploads > 0 && performance.now() - seen.last > 2500 && !document.querySelector('.w3 [role=status]')?.textContent`, 240000);
    out.full = await page.run(`seen.last - seen.t0`);
    out.uploads = await page.run(`seen.uploads`);
    const state = async label => {
      await sleep(1500);
      out[label] = await page.run(`({ gpuLive: seen.gpuLive, gpuPeak: seen.gpuPeak })`);
      out[label].gpuProc = mem.gpu.now; out[label].renderer = mem.renderer.now;
    };
    await state('loaded');
    // The same camera path in every version: ten steps one way, ten back, then the whole map, then back to the start.
    const walk = async (label, steps, gap) => {
      await page.run(`(() => { seen.frames.length = 0; seen.drawsPerFrame.length = 0; seen.draws = 0; seen.mark = performance.now(); })()`);
      for (let i = 0; i < steps; i++) {
        await page.run(`document.querySelector('canvas.w3-canvas').dispatchEvent(new KeyboardEvent('keydown', { key: ${i % 20 < 10 ? "'ArrowRight'" : "'ArrowLeft'"}, bubbles: true }))`);
        await sleep(gap);
      }
      const r = await page.run(`({ f: seen.frames.slice(), d: seen.drawsPerFrame.slice(), gpuLive: seen.gpuLive })`);
      const gaps = r.f.slice(1).map((t, i) => t - r.f[i]);
      out[label] = { frames: gaps.length, median: at(gaps, .5), p95: at(gaps, .95), max: Math.max(0, ...gaps), draws: at(r.d.filter(n => n > 0), .5), drawsMax: Math.max(0, ...r.d), gpuLive: r.gpuLive };
    };
    await walk('zoomedIn', 40, 50);
    await walk('rapid', 80, 12);
    await page.run(`[...document.querySelectorAll('button')].find(b => b.textContent === 'See the whole map').click()`);
    const t1 = Date.now();
    await sleep(500);
    await page.until(`performance.now() - seen.last > 2000 && !document.querySelector('.w3 [role=status]')?.textContent`, 120000);
    out.overviewSettle = Math.max(0, Date.now() - t1 - 2000);
    await state('overview');
    await walk('zoomedOut', 20, 50);
    // Back to the start: how long until the detail has come in.
    await page.run(`(() => { seen.mark = performance.now(); seen.upBack = seen.uploads; })()`);
    await page.run(`[...document.querySelectorAll('button')].find(b => b.textContent === 'Back to spawn').click()`);
    // A version that kept every chunk has nothing to load here, and answers 0.
    const loaded = await page.until(`seen.uploads > seen.upBack`, 8000).catch(() => false);
    out.transitionFirst = loaded ? await page.run(`seen.last - seen.mark`) : 0;
    await page.until(`performance.now() - seen.last > 1500 && !document.querySelector('.w3 [role=status]')?.textContent`, 120000);
    out.transition = loaded ? await page.run(`seen.last - seen.mark`) : 0;
    await state('backNear');
    const after = await metrics();
    out.heapPeakMB = await page.run(`seen.heap / 1e6`);
    out.heapNowMB = (await metrics()).JSHeapUsedSize / 1e6;
    out.workers = await page.run(`({ made: seen.workers, jobs: seen.posted, inFlightMax: seen.inFlightMax })`);
    out.processMB = { rendererBefore: before.renderer / 1e6, rendererPeak: mem.renderer.peak / 1e6, gpuBefore: before.gpu / 1e6, gpuPeak: mem.gpu.peak / 1e6 };
    out.errors = page.errors;
    out.cpuMs = (after.TaskDuration) * 1000;
    mem.renderer.stop(); mem.gpu.stop();
    return out;
  } finally { await chrome.close(); }
}

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lf-worlds-'));
  const servers = [await serve(STAGE2), await serve()];
  const targets = [['stage2', servers[0].url], ['stage3', servers[1].url]].filter(([name]) => !process.env.TARGETS || process.env.TARGETS.split(',').includes(name));
  const all = {};
  try {
    for (const world of (await worlds(dir)).filter(w => !process.env.ONLY || w.name.includes(process.env.ONLY))) {
      all[world.name] = {};
      for (let r = 0; r < +runs; r++) for (const [name, url] of targets) {
        let one;
        try { one = await once(url, world); } catch (e) { one = { failed: String(e.message) }; }
        (all[world.name][name] ||= []).push(one);
        console.log(world.name, name, r + 1, one.failed || `useful ${one.useful | 0} ms, full ${one.full | 0} ms, gpuLive ${(one.loaded.gpuLive / 1e6).toFixed(1)} MB / overview ${(one.overview.gpuLive / 1e6).toFixed(1)} MB, p95 in ${one.zoomedIn.p95.toFixed(1)} ms`, one.errors?.length ? one.errors[0] : '');
      }
    }
  } finally {
    servers.forEach(s => s.close());
    fs.rmSync(dir, { recursive: true, force: true });
  }
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  fs.writeFileSync(outFile, JSON.stringify(all, null, 1));
})().catch(e => { console.error(e); process.exitCode = 1; });
