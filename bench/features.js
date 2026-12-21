// Takes the same camera tour of a real save in one build, for comparing builds side by side. Windows open on monitor 2.
// REF=<git ref> picks the build (default: working tree), LABEL names the output folder, SAVE is the save zip, SHOTS limits to names.
const { serve, launch, sleep } = require('./chrome'), fs = require('fs'), path = require('path');
const save = process.env.SAVE, label = process.env.LABEL || 'work', out = path.join(__dirname, '..', 'out', 'final', label);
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
    const meta = {}; const rect = async () => page.run(`(() => { const c = document.querySelector('canvas.w3-canvas'); c.scrollIntoView({ block: 'start' }); window.scrollBy(0, -8); const r = c.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; })()`);
    const settle = async (ms = 7000) => { await sleep(ms); };
    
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

    await settle(12000);
    const featFile = path.join(__dirname, '..', 'out', 'final', 'features.json');
    let feats;
    // EDIT=1: this save has no water and no caves, so a pool and a cave with a shaft are built in memory (nothing is saved) and looked at instead.
    if (process.env.EDIT) {
      await page.run(`(() => { const w = PSE.ui.state.blocks.world; w.fill(0, [-60, 12, 10], [-36, 13, 34], 9, 0); w.fill(0, [40, 4, 10], [52, 10, 22], 0, 0); w.fill(0, [44, 10, 14], [46, 13, 16], 0, 0); PSE.ui.render(); })()`);
      feats = { water: [[-48, 13, 22]], cave: [[46, 8, 16]], cave2: [[45, 12, 15]] };
    } else if (fs.existsSync(featFile)) feats = JSON.parse(fs.readFileSync(featFile, 'utf8'));
    else {
      feats = await page.run(`(() => {
        const w = PSE.ui.state.blocks.world, want = { glass: [20, 95, 102, 160], water: [8, 9], plant: [31, 37, 38, 175], fence: [85, 113, 188, 189, 190, 191, 192, 107] }, found = { glass: [], water: [], plant: [], fence: [], cave: [], overhang: [], statue: [], edge: [] };
        const idOf = id => { for (const k in want) if (want[k].includes(id)) return k; return null; };
        const chunks = [...w.surfaces(0)].sort((p, q) => p.x * p.x + p.z * p.z - q.x * q.x - q.z * q.z);
        const ground = [2, 3, 12, 24, 82, 172, 159, 1, 13];
        const top = (x, z, hi) => { for (let y = hi; y > 0; y--) { const id = w.get(0, x, y, z).id; if (id) return [id, y]; } return [0, 0]; };
        for (const c of chunks) {
          let hi = 0; for (const t of c.tops) if (t > hi) hi = t;
          if (found.statue.length < 3 && hi > 70 && !found.statue.some(f => Math.hypot(f[0] - c.x * 16, f[2] - c.z * 16) < 120)) found.statue.push([c.x * 16 + 8, hi - 10, c.z * 16 + 8]);
          if (Object.values(found).every((l, i) => i === 7 || l.length >= 2) && found.edge.length >= 2) break;
          for (let lx = 0; lx < 16; lx += 3) for (let lz = 0; lz < 16; lz += 3) {
            const x = c.x * 16 + lx, z = c.z * 16 + lz;
            let prev = 0, run = 0;
            for (let y = 1; y <= hi + 1; y++) {
              const id = w.get(0, x, y, z).id, k = idOf(id);
              if (k && found[k].length < 2 && !found[k].some(f => Math.hypot(f[0] - x, f[2] - z) < 40)) found[k].push([x, y, z]);
              if (!id && prev && run >= 0 && y < hi - 6 && y > 4 && found.cave.length < 2 && w.get(0, x, y + 1, z).id && w.get(0, x, y - 1, z).id === 0 && !found.cave.some(f => Math.hypot(f[0] - x, f[2] - z) < 40)) found.cave.push([x, y, z]);
              if (id && !prev && y > 64 && !k && found.overhang.length < 2 && w.get(0, x, y - 2, z).id === 0 && w.get(0, x, y - 3, z).id === 0 && w.get(0, x, y - 4, z).id && !found.overhang.some(f => Math.hypot(f[0] - x, f[2] - z) < 40)) found.overhang.push([x, y, z]);
              prev = id; run++;
            }
            if (found.edge.length < 2 && lx === 0 && lz === 0) { const a = top(x, z, hi), b = top(x + 6, z, hi); if (a[0] !== b[0] && ground.includes(a[0]) && ground.includes(b[0]) && !found.edge.some(f => Math.hypot(f[0] - x, f[2] - z) < 80)) found.edge.push([x + 3, Math.max(a[1], b[1]), z]); }
          }
        }
        return found;
      })()`);
      fs.writeFileSync(featFile, JSON.stringify(feats));
    }
    console.log(label, 'features', JSON.stringify(Object.fromEntries(Object.entries(feats).map(([k, v]) => [k, v.length]))));
    const close = async (name, x, y, z, dist, pitch, yaw) => {
      await page.run(`(() => { const UI = PSE.ui; UI.drop3d(); document.getElementById('probe')?.remove(); const box = document.createElement('div'); box.id = 'probe'; box.style.cssText = 'position:fixed;left:0;top:0;width:900px;z-index:99999;background:#000'; document.body.append(box);
        box.append(UI.world3d(UI.state.blocks.world, 0, [${x}, ${y}, ${z}], { slot: 'probe-${name}', cam: { x: ${x}, y: ${y}, z: ${z}, yaw: ${yaw}, pitch: ${pitch}, dist: ${dist} }, dist: ${dist} })); })()`);
      await sleep(9000);
      const r = await page.run(`(() => { const c = document.querySelector('#probe canvas'); return { url: c.toDataURL('image/png'), w: c.width, h: c.height, m: window.__m, st: PSE.ui.stats3d ? (() => { const v = Object.values(PSE.ui.stats3d().views)[0]; return v && { levels: v.levels, queued: v.chunks.queued }; })() : null }; })()`);
      fs.writeFileSync(path.join(out, name + '.png'), Buffer.from(r.url.split(',')[1], 'base64'));
      meta[name] = { w: r.w, h: r.h, m: r.m, st: r.st };
      console.log(label, name, r.w + 'x' + r.h, JSON.stringify(r.st));
    };
    const only = (process.env.ONLY || '').split(',').filter(Boolean);
    for (const [kind, list] of Object.entries(feats)) {
      if (only.length && !only.includes(kind)) continue;
      for (let i = 0; i < list.length; i++) {
        const [x, y, z] = list[i], near = kind.startsWith('cave') ? 14 : kind === 'statue' ? 70 : 30;
        await close(`${kind}-${i + 1}-a`, x, y, z, near, .45, .7);
        await close(`${kind}-${i + 1}-b`, x, y, z, near, .25, 3.9);
      }
    }
    fs.writeFileSync(path.join(out, 'meta.json'), JSON.stringify(meta));
    console.log('errors', JSON.stringify(page.errors.slice(0, 3)));
  } finally { await chrome.close(); server.close?.(); }
})().catch(e => { console.error(e); process.exit(1); });
