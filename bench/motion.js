// Takes the same camera tour of a real save in one build, for comparing builds side by side. Windows open on monitor 2.
// REF=<git ref> picks the build (default: working tree), LABEL names the output folder, SAVE is the save zip, SHOTS limits to names.
const { serve, launch, sleep } = require('./chrome'), fs = require('fs'), path = require('path');
const save = process.env.SAVE, label = process.env.LABEL || 'work', out = path.join(__dirname, '..', 'out', 'motion', label);
fs.mkdirSync(out, { recursive: true });
(async () => {
  const server = process.env.URL ? { url: process.env.URL, close() {} } : await serve(process.env.REF), chrome = await launch();
  try {
    const page = await chrome.open(server.url, `localStorage.clear(); (() => { const p = WebGL2RenderingContext.prototype, cl = p.clear, um = p.uniformMatrix4fv; window.__first = false; window.__m = null; window.__seq = []; window.__last = []; const names = new WeakMap(), gu = p.getUniformLocation, u1 = p.uniform1i, da = p.drawArrays, de = p.drawElements; p.getUniformLocation = function (pr, n) { const l = gu.call(this, pr, n); if (l) names.set(l, n); return l; }; p.uniform1i = function (l, v) { if (names.get(l) === 'useMask') window.__seq.push({ m: v, d: 0 }); return u1.call(this, l, v); }; p.drawArrays = function (...a) { const q = window.__seq[window.__seq.length - 1]; if (q) q.d++; return da.apply(this, a); }; p.drawElements = function (...a) { const q = window.__seq[window.__seq.length - 1]; if (q) q.d++; return de.apply(this, a); }; p.clear = function (...a) { window.__first = true; window.__last = window.__seq; window.__seq = []; return cl.apply(this, a); }; p.uniformMatrix4fv = function (l, t, v, ...r) { if (window.__first && v && v.length === 16) { window.__m = Array.from(v); window.__first = false; } return um.call(this, l, t, v, ...r); }; })();`);
    await page.until(`document.querySelector('input[type=file]')`);
    if (process.env.BUDGET) await page.run(`PSE.stream.config.budget = ${+process.env.BUDGET}`);
    await page.pick(save);
    await sleep(2500);
    await page.run(`location.hash = '#map'`);
    await sleep(800);
    await page.run(`[...document.querySelectorAll('button')].find(b => b.textContent === '3D view')?.click()`);
    await page.until(`document.querySelector('canvas.w3-canvas')?.width > 0`, 60000);
    const rect = async () => page.run(`(() => { const c = document.querySelector('canvas.w3-canvas'); c.scrollIntoView({ block: 'start' }); window.scrollBy(0, -8); const r = c.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; })()`);
    const settle = async (ms = 7000) => { await sleep(ms); };
    const meta = {};
    // The canvas pixels themselves (the drawing buffer is kept), so the crop is the same in every build whatever the page layout does.
    const shot = async name => {
      if (process.env.SHOTS && !process.env.SHOTS.split(',').includes(name)) return;
      const r = await page.run(`(() => { const c = document.querySelector('canvas.w3-canvas'), b = c.getBoundingClientRect(); return { url: c.toDataURL('image/png'), w: c.width, h: c.height, css: [b.x, b.y, b.width, b.height], dpr: devicePixelRatio, win: [innerWidth, innerHeight], m: window.__m, st: PSE.ui.stats3d ? (() => { const v = Object.values(PSE.ui.stats3d().views)[0]; return v && { levels: v.levels, queued: v.chunks.queued, inFlight: v.chunks.inFlight, hidden: v.hidden, lost: v.lost, mb: +(v.residentBytes / 1e6).toFixed(1), mask: v.mask, bounds: v.bounds }; })() : null, vis: document.visibilityState, seq: window.__last }; })()`);
      fs.writeFileSync(path.join(out, name + '.png'), Buffer.from(r.url.split(',')[1], 'base64'));
      meta[name] = { seq: r.seq, st: r.st, vis: r.vis, w: r.w, h: r.h, css: r.css, dpr: r.dpr, win: r.win, m: r.m };
      console.log(label, name, r.w + 'x' + r.h, 'css', r.css.map(Math.round).join(','), 'dpr', r.dpr, JSON.stringify(r.st), r.vis, JSON.stringify(r.seq));
    };
    const center = async () => { const r = await rect(); return { x: r.x + r.width / 2, y: r.y + Math.min(r.height, 700) / 2 }; };
    const wheel = async ticks => { const c = await center(); for (let i = 0; i < Math.abs(ticks); i++) { await page.call('Input.dispatchMouseEvent', { type: 'mouseWheel', x: c.x, y: c.y, deltaX: 0, deltaY: ticks < 0 ? -100 : 100 }); await sleep(40); } };
    const key = async (code, k, n = 1) => { for (let i = 0; i < n; i++) { await page.call('Input.dispatchKeyEvent', { type: 'keyDown', code, key: k, windowsVirtualKeyCode: { ArrowRight: 39, ArrowLeft: 37, ArrowUp: 38, ArrowDown: 40 }[k] }); await page.call('Input.dispatchKeyEvent', { type: 'keyUp', code, key: k }); await sleep(40); } };
    const drag = async (dx, dy, button = 'left') => {
      const c = await center();
      await page.call('Input.dispatchMouseEvent', { type: 'mousePressed', x: c.x, y: c.y, button, buttons: button === 'left' ? 1 : 2, clickCount: 1 });
      for (let i = 1; i <= 10; i++) { await page.call('Input.dispatchMouseEvent', { type: 'mouseMoved', x: c.x + dx * i / 10, y: c.y + dy * i / 10, button, buttons: button === 'left' ? 1 : 2 }); await sleep(20); }
      await page.call('Input.dispatchMouseEvent', { type: 'mouseReleased', x: c.x + dx, y: c.y + dy, button, buttons: 0, clickCount: 1 });
    };
    const btn = async text => page.run(`[...document.querySelectorAll('button')].find(b => b.textContent === '${text}')?.click()`);
    const focus = () => page.run(`document.querySelector('canvas.w3-canvas').focus()`);

    await settle(14000);
    // The recorder runs in the page, once a frame: a 96x64 copy of the canvas, the share of sky, how much the picture changed since the last frame,
    // the camera, and (Stage 3 only) how many chunks are drawn at each level.
    await page.run(`(() => {
      const cv = document.querySelector('canvas.w3-canvas'), tiny = document.createElement('canvas'); tiny.width = 96; tiny.height = 64;
      const ctx = tiny.getContext('2d', { willReadFrequently: true }); let prev = null; const rec = window.__rec = { on: false, frames: [] };
      const loop = t => { if (rec.on) {
        ctx.drawImage(cv, 0, 0, 96, 64); const d = ctx.getImageData(0, 0, 96, 64).data; let sky = 0, diff = 0;
        for (let i = 0; i < d.length; i += 4) { if (d[i + 2] > 200 && d[i] < 175 && d[i + 1] > 150 && d[i + 2] > d[i] + 40) sky++; if (prev) diff += Math.abs(d[i] - prev[i]) + Math.abs(d[i + 1] - prev[i + 1]) + Math.abs(d[i + 2] - prev[i + 2]); }
        prev = d.slice(); const v = PSE.ui.stats3d ? Object.values(PSE.ui.stats3d().views)[0] : null;
        rec.frames.push({ t, sky: sky / 6144, diff: diff / 6144 / 3, m: window.__m && window.__m.slice(0, 16), lv: v && v.levels, q: v && v.chunks && (v.chunks.queued + v.chunks.inFlight), ov: v && v.overviewTiles }); }
        requestAnimationFrame(loop); }; requestAnimationFrame(loop); })()`);
    const record = async (name, action) => {
      await page.run(`window.__rec.frames = []; window.__rec.on = true`);
      await action();
      await page.run(`window.__rec.on = false`);
      const fr = await page.run(`window.__rec.frames`);
      fs.writeFileSync(path.join(out, name + '.json'), JSON.stringify(fr));
      const dt = fr.slice(1).map((f, i) => f.t - fr[i].t), sky = fr.map(f => f.sky);
      const camMove = fr.slice(1).map((f, i) => f.m && fr[i].m ? Math.max(...f.m.map((v, j) => Math.abs(v - fr[i].m[j]))) : 0);
      // A hole or a pop is a jump in the sky share or in the picture that the camera movement does not explain: compare it to the median step.
      const skyJump = sky.slice(1).map((v, i) => Math.abs(v - sky[i])), med = a => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)] || 0;
      const lvChanges = fr.slice(1).filter((f, i) => f.lv && fr[i].lv && (f.lv[0] !== fr[i].lv[0] || f.lv[1] !== fr[i].lv[1])).length;
      const diffs = fr.map(f => f.diff).slice(1);
      console.log(label, name.padEnd(10), 'frames', fr.length, '| frame ms med', med(dt).toFixed(1), 'max', Math.max(...dt).toFixed(1), '| sky jump max', Math.max(...skyJump).toFixed(4), 'p99', [...skyJump].sort((x, y) => x - y)[Math.floor(skyJump.length * .99)].toFixed(4), '| picture change med', med(diffs).toFixed(2), 'max', Math.max(...diffs).toFixed(2), 'max/med', (Math.max(...diffs) / (med(diffs) || 1)).toFixed(1), '| level changes', lvChanges, '| queue max', Math.max(...fr.map(f => f.q || 0)));
    };
    // Held key: the first key down, then auto-repeat every 16 ms, as a keyboard sends it.
    const hold = async (code, k, ms) => { const vk = { ArrowRight: 39, ArrowLeft: 37, ArrowUp: 38, ArrowDown: 40 }[k]; for (const end = Date.now() + ms, first = true; Date.now() < end; await sleep(16)) await page.call('Input.dispatchKeyEvent', { type: 'keyDown', code, key: k, windowsVirtualKeyCode: vk, autoRepeat: Date.now() > end - ms + 20 }); await page.call('Input.dispatchKeyEvent', { type: 'keyUp', code, key: k, windowsVirtualKeyCode: vk }); };
    await focus();
    await record('fly-east', async () => { await hold('ArrowRight', 'ArrowRight', 5000); });
    await record('fly-back', async () => { await hold('ArrowLeft', 'ArrowLeft', 5000); });
    await record('orbit', async () => { const c = await center(); await page.call('Input.dispatchMouseEvent', { type: 'mousePressed', x: c.x - 200, y: c.y, button: 'left', buttons: 1, clickCount: 1 }); for (let i = 1; i <= 120; i++) { await page.call('Input.dispatchMouseEvent', { type: 'mouseMoved', x: c.x - 200 + i * 3.3, y: c.y + Math.sin(i / 12) * 40, button: 'left', buttons: 1 }); await sleep(25); } await page.call('Input.dispatchMouseEvent', { type: 'mouseReleased', x: c.x + 200, y: c.y, button: 'left', buttons: 0, clickCount: 1 }); });
    await record('zoom-out', async () => { await wheel(12); await sleep(2500); });
    await record('zoom-in', async () => { await wheel(-12); await sleep(2500); });
    await btn('See the whole map'); await settle(8000);
    await record('whole-pan', async () => { await hold('ArrowRight', 'ArrowRight', 4000); });
    await btn('Back to spawn'); await settle(4000);
    await wheel(10); await settle(4000);
    await record('far-fly', async () => { await hold('ArrowUp', 'ArrowUp', 5000); });
    fs.writeFileSync(path.join(out, 'meta.json'), JSON.stringify(meta));
    console.log('errors', JSON.stringify(page.errors.slice(0, 3)));
  } finally { await chrome.close(); server.close?.(); }
})().catch(e => { console.error(e); process.exit(1); });
