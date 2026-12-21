// Counts what the page really holds on the graphics card (buffers, bytes, textures, vertex arrays) while a world is opened, another one opened in its
// place, and the editor closed. URL=<site> tests a deployed site; otherwise the working tree (REF picks a commit). SAVE is the real save.
const { serve, launch, sleep } = require('./chrome'), gen = require('./gen'), load = require('./load'), fs = require('fs'), os = require('os'), path = require('path');
(async () => {
  const P = load(), files = await gen.files(P, 'mixed', 16);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lf-clean-')), small = path.join(dir, 'w.zip');
  const main = (await P.zip.openSave(new Uint8Array(fs.readFileSync(path.join(__dirname, '..', 'test', 'fixtures', 'decrypted.zip'))))).main.bytes;
  fs.writeFileSync(small, P.zip.make([{ name: 'send with .0/GAMEDATA', bytes: main }, ...files.map(f => ({ name: 'send with .1/' + f.name, bytes: f.bytes }))]));
  const server = process.env.URL ? { url: process.env.URL, close() {} } : await serve(process.env.REF), chrome = await launch();
  const HOOK = `localStorage.clear(); window.__ctx = []; window.__gpu = { buffers: 0, bytes: 0, textures: 0, vaos: 0, peakBytes: 0, errors: [] }; (() => { const gc = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (...a) { const c = gc.apply(this, a); if (c && a[0] === 'webgl2' && !window.__ctx.includes(c)) window.__ctx.push(c); return c; }; const p = WebGL2RenderingContext.prototype, g = window.__gpu, sizes = new WeakMap(), bound = new WeakMap(), live = new Set();
    const wrap = (n, f) => { const o = p[n]; p[n] = function (...a) { return f.call(this, o, a); }; };
    wrap('createBuffer', function (o, a) { const b = o.apply(this, a); g.buffers++; return b; });
    wrap('deleteBuffer', function (o, a) { if (a[0]) { g.buffers--; g.bytes -= sizes.get(a[0]) || 0; sizes.delete(a[0]); } return o.apply(this, a); });
    wrap('bindBuffer', function (o, a) { if (a[0] === this.ARRAY_BUFFER) bound.set(this, a[1]); return o.apply(this, a); });
    wrap('bufferData', function (o, a) { const b = a[0] === this.ARRAY_BUFFER ? bound.get(this) : null, n = typeof a[1] === 'number' ? a[1] : a[1].byteLength; if (b) { g.bytes += n - (sizes.get(b) || 0); sizes.set(b, n); g.peakBytes = Math.max(g.peakBytes, g.bytes); } return o.apply(this, a); });
    wrap('createTexture', function (o, a) { g.textures++; return o.apply(this, a); }); wrap('deleteTexture', function (o, a) { if (a[0]) g.textures--; return o.apply(this, a); });
    wrap('createVertexArray', function (o, a) { g.vaos++; return o.apply(this, a); }); wrap('deleteVertexArray', function (o, a) { if (a[0]) g.vaos--; return o.apply(this, a); });
    for (const n of ['texImage2D', 'texSubImage2D', 'texImage3D', 'texSubImage3D', 'bufferData']) wrap(n, function (o, a) { const r = o.apply(this, a), e = this.getError(); if (e) g.errors.push(n + ' ' + e); return r; });
  })();`;
  try {
    const page = await chrome.open(server.url, HOOK);
    const gpu = async what => { const g = await page.run(`({ ...window.__gpu, errors: window.__gpu.errors.length, ledger: PSE.ui.stats3d ? PSE.ui.stats3d().ledger.total : null, ctx: window.__ctx.filter(c => !c.isContextLost()).length, views: PSE.ui.stats3d ? Object.keys(PSE.ui.stats3d().views).length : null })`); console.log(what.padEnd(34), `buffers ${String(g.buffers).padStart(6)}  vertex MB ${(g.bytes / 1e6).toFixed(1).padStart(6)}  (peak ${(g.peakBytes / 1e6).toFixed(1)})  textures ${g.textures}  vaos ${g.vaos}  GL errors ${g.errors}  ledger ${g.ledger}  views ${g.views}  live GL contexts ${g.ctx}`); return g; };
    const open3d = async () => { await sleep(2500); await page.run(`location.hash = '#map'`); await sleep(800); await page.run(`[...document.querySelectorAll('button')].find(b => b.textContent === '3D view')?.click()`); await page.until(`document.querySelector('canvas.w3-canvas')?.width > 0`, 60000); await sleep(+process.env.SETTLE || 14000); };
    await page.until(`document.querySelector('input[type=file]')`);
    await gpu('page loaded');
    await page.pick(process.env.SAVE); await open3d(); const a = await gpu('real save open, 3D view');
    await page.run(`PSE.ui.drop3d()`); await sleep(800); await gpu('3D view dropped (still open)');
    await page.run(`document.getElementById('close').click()`); await sleep(1500);
    if (await page.run(`!!document.querySelector('dialog[open] button.primary, .modal button.primary')`)) await page.run(`document.querySelector('dialog[open] button.primary, .modal button.primary').click()`);
    await sleep(1500); await gpu('editor closed');
    await page.until(`document.querySelector('input[type=file]')`); await page.pick(small); await open3d(); await gpu('second world open, 3D view');
    // Another save in its place: the app lets go of the first world's views when the next one opens, so open the real save again while the second is open.
    await page.run(`document.getElementById('close').click()`); await sleep(1500);
    if (await page.run(`!!document.querySelector('dialog[open] button.primary, .modal button.primary')`)) await page.run(`document.querySelector('dialog[open] button.primary, .modal button.primary').click()`);
    await sleep(2500); await gpu('editor closed again');
    console.log('page errors', JSON.stringify(page.errors.slice(0, 3)));
  } finally { await chrome.close(); server.close?.(); }
})().catch(e => { console.error(e); process.exit(1); });
