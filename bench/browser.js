// What a person sees while a world loads into the 3D view, in a real Chrome: load time, long stalls, frame times, CPU and memory.
// The camera is moved the whole time it loads. The memory figure reads Chrome's renderer processes through PowerShell, so it is Windows only.
// node bench/browser.js path/to/Decrypted-Saves.zip [runs] [out.json]
// To narrow it: WORKERS=2 tells the page it has one core more than that, ONLY=save keeps one world, TARGETS=stage2 one version.
const fs = require('fs'), os = require('os'), path = require('path');
const { spawn } = require('child_process');
const { serve, launch, sleep } = require('./chrome');
const gen = require('./gen'), load = require('./load');
const [save, runs = 5, outFile = 'out/browser.json'] = process.argv.slice(2);
const STAGE1 = '5378861', DEPLOYED = 'https://legacy-forge-gamma.vercel.app/';

// Made-up worlds of 64, 256 and 1,024 chunks, inside a save the site will open.
async function worlds(dir) {
  const P = load(), zip = async p => P.zip.openSave(new Uint8Array(fs.readFileSync(p)));
  const main = (await zip(path.join(__dirname, '..', 'test', 'fixtures', 'decrypted.zip'))).main.bytes;
  const out = [];
  for (const side of [8, 16, 32]) {
    const files = await gen.files(P, 'mixed', side), file = path.join(dir, `mixed-${side}.zip`);
    fs.writeFileSync(file, P.zip.make([{ name: 'send with .0/GAMEDATA', bytes: main }, ...files.map(f => ({ name: 'send with .1/' + f.name, bytes: f.bytes }))]));
    out.push({ name: `${(side * side).toLocaleString('en')} chunks`, file });
  }
  out.push({ name: 'your save (2,846)', file: save });
  return out;
}

const WATCH = `
  window.seen = { t0: 0, first: 0, last: 0, uploads: 0, bytes: 0, long: [], frames: [], workerMs: 0, workers: 0, heap: 0, keys: 0 };
  const data = WebGL2RenderingContext.prototype.bufferData;
  WebGL2RenderingContext.prototype.bufferData = function (...a) {
    // The wire cube is not a chunk. A chunk can be smaller than it, so it is told apart by its kind.
    if (!(a[1] instanceof Float32Array) && seen.t0) { seen.uploads++; seen.bytes += a[1].byteLength; seen.last = performance.now(); seen.first ||= seen.last; }
    return data.apply(this, a);
  };
  const W = window.Worker;
  window.Worker = class extends W { constructor(...a) { super(...a); seen.workers++; this.addEventListener('message', e => { seen.workerMs += e.data.ms || 0; }); } };
  new PerformanceObserver(list => { for (const e of list.getEntries()) seen.long.push([e.startTime, e.duration]); }).observe({ type: 'longtask', buffered: true });
  requestAnimationFrame(function tick(t) { seen.frames.push(t); seen.heap = Math.max(seen.heap, performance.memory.usedJSHeapSize); requestAnimationFrame(tick); });
  document.addEventListener('change', e => { if (e.target.type === 'file') seen.t0 = performance.now(); }, true);
  // Go to the 3D view as soon as the save is open, then keep the camera moving: ten steps one way, ten back.
  let there = false;
  setInterval(() => {
    const cv = document.querySelector('canvas.w3-canvas');
    if (cv) { cv.dispatchEvent(new KeyboardEvent('keydown', { key: Math.floor(seen.keys++ / 10) % 2 ? 'ArrowLeft' : 'ArrowRight', bubbles: true })); return; }
    if (there || !seen.t0 || document.querySelector('#nav')?.hidden !== false) return;
    if (location.hash !== '#map') location.hash = '#map';
    const b = [...document.querySelectorAll('button')].find(b => b.textContent === '3D view');
    if (b) { there = true; b.click(); }
  }, 50);
  localStorage.clear();
  ${process.env.WORKERS ? `Object.defineProperty(Navigator.prototype, 'hardwareConcurrency', { get: () => ${+process.env.WORKERS + 1} });` : ''}
`;

// Private memory of the renderer processes, which holds the page and its workers, a few times a second.
function memory(pids) {
  const ps = spawn('powershell', ['-NoProfile', '-Command', `while($true){ $s=0; Get-Process -Id ${pids.join(',')} -ErrorAction SilentlyContinue | % { $s += $_.PrivateMemorySize64 }; [Console]::Out.WriteLine($s); Start-Sleep -Milliseconds 150 }`]);
  const got = { peak: 0, now: 0 };
  let rest = '';
  ps.stdout.on('data', d => {
    const lines = (rest + d).split('\n');
    rest = lines.pop();
    for (const l of lines) if (+l) { got.now = +l; got.peak = Math.max(got.peak, got.now); }
  });
  got.stop = () => ps.kill();
  return got;
}
const sorted = a => [...a].sort((x, y) => x - y);
const at = (a, q) => sorted(a)[Math.min(a.length - 1, Math.floor(a.length * q))] ?? 0;
const blocking = (long, from, to) => {
  const d = long.filter(([start]) => start >= from && start < to).map(([, d]) => d);
  return { count: d.length, total: d.reduce((s, v) => s + v - 50, 0), max: Math.max(0, ...d) };
};

async function once(url, world) {
  const chrome = await launch();
  try {
    const page = await chrome.open(url, WATCH);
    await page.until(`document.querySelector('input[type=file]')`);
    await sleep(500);
    const { processInfo } = await chrome.send('SystemInfo.getProcessInfo');
    const mem = memory(processInfo.filter(p => p.type === 'renderer').map(p => p.id));
    await sleep(1000);
    const metrics = async () => Object.fromEntries((await page.call('Performance.getMetrics')).metrics.map(m => [m.name, m.value]));
    const before = await metrics(), empty = mem.now;
    await page.pick(world.file);
    await page.until(`seen.uploads > 0 && performance.now() - seen.last > 2500 && !document.querySelector('.w3 [role=status]')?.textContent`, 180000);
    const after = await metrics(), peak = mem.peak;
    const seen = await page.run(`(() => { const g = document.querySelector('canvas.w3-canvas').getContext('webgl2'), d = g.getExtension('WEBGL_debug_renderer_info'); return { ...seen, gpu: g.getParameter(d.UNMASKED_RENDERER_WEBGL), size: [innerWidth, innerHeight], cores: navigator.hardwareConcurrency }; })()`);
    // Settled: idle workers are gone and garbage is collected.
    await sleep(6000);
    await page.call('HeapProfiler.collectGarbage');
    await sleep(1000);
    const settled = mem.now, heapSettled = (await metrics()).JSHeapUsedSize;
    mem.stop();
    const frames = seen.frames.filter(t => t >= seen.first && t <= seen.last), gaps = frames.slice(1).map((t, i) => t - frames[i]);
    const all = blocking(seen.long, seen.t0, seen.last + 100), meshing = blocking(seen.long, seen.first, seen.last + 100);
    return {
      gpu: seen.gpu, size: seen.size.join('x'), cores: seen.cores, errors: page.errors,
      uploads: seen.uploads, meshMB: seen.bytes / 1e6,
      load: seen.last - seen.t0, first: seen.first - seen.t0, meshing: seen.last - seen.first,
      longCount: all.count, blocking: all.total, longest: all.max, meshLongCount: meshing.count, meshBlocking: meshing.total, meshLongest: meshing.max,
      task: (after.TaskDuration - before.TaskDuration) * 1000, script: (after.ScriptDuration - before.ScriptDuration) * 1000,
      workerMs: seen.workerMs, workers: seen.workers,
      frames: gaps.length, frameMedian: at(gaps, .5), frameP95: at(gaps, .95), frameMax: Math.max(0, ...gaps),
      heapPeakMB: seen.heap / 1e6, heapSettledMB: heapSettled / 1e6,
      memBeforeMB: empty / 1e6, memPeakMB: peak / 1e6, memSettledMB: settled / 1e6,
    };
  } finally { await chrome.close(); }
}

(async () => {
  if (!save) return console.log('Give the path of a Decrypted-Saves zip');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lf-worlds-'));
  const servers = [await serve(STAGE1), await serve()];
  const targets = [['deployed', DEPLOYED], ['stage1', servers[0].url], ['stage2', servers[1].url]].filter(([name]) => !process.env.TARGETS || process.env.TARGETS.split(',').includes(name));
  const out = {};
  try {
    for (const world of (await worlds(dir)).filter(w => !process.env.ONLY || w.name.includes(process.env.ONLY))) {
      out[world.name] = {};
      // Turn about, so whatever else the PC is doing falls on all three alike.
      for (let r = 0; r < +runs; r++) for (const [name, url] of targets) {
        const one = await once(url, world);
        (out[world.name][name] ||= []).push(one);
        console.log(world.name, name, r + 1, `load ${one.load | 0} ms, blocking ${one.blocking | 0} ms, p95 ${one.frameP95.toFixed(1)} ms, chunks ${one.uploads}`, one.errors.length ? one.errors[0] : '');
      }
    }
  } finally {
    servers.forEach(s => s.close());
    fs.rmSync(dir, { recursive: true, force: true });
  }
  // The middle run of each number.
  const table = Object.fromEntries(Object.entries(out).map(([w, t]) => [w, Object.fromEntries(Object.entries(t).map(([k, list]) =>
    [k, Object.fromEntries(Object.keys(list[0]).map(f => [f, typeof list[0][f] === 'number' ? +at(list.map(x => x[f]), .5).toFixed(1) : list[0][f]]))]))]));
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  fs.writeFileSync(outFile, JSON.stringify({ median: table, all: out }, null, 1));
  console.log(JSON.stringify(table));
})().catch(e => { console.error(e); process.exitCode = 1; });
