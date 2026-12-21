// Checks the 3D view end to end in Chrome (opened on monitor 2): rendering, an edit, undo, export and reopen, whole map, context loss and restore,
// Before/After, and that closing the world leaves nothing on the card. Usage: node bench/verify.js
const { serve, launch, sleep } = require('./chrome'), gen = require('./gen'), load = require('./load'), fs = require('fs'), os = require('os'), path = require('path');
const results = [];
const check = (name, ok, detail = '') => { results.push([name, ok, detail]); console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail ? '  ' + detail : '')); };
(async () => {
  const P = load(), files = await gen.files(P, 'mixed', 16);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lf-verify-')), zipPath = path.join(dir, 'w.zip');
  const main = (await P.zip.openSave(new Uint8Array(fs.readFileSync(path.join(__dirname, '..', 'test', 'fixtures', 'decrypted.zip'))))).main.bytes;
  fs.writeFileSync(zipPath, P.zip.make([{ name: 'send with .0/GAMEDATA', bytes: main }, ...files.map(f => ({ name: 'send with .1/' + f.name, bytes: f.bytes }))]));
  const server = process.env.URL ? { url: process.env.URL, close() {} } : await serve(process.env.REF), chrome = await launch();
  try {
    const page = await chrome.open(server.url, `localStorage.clear(); window.__glErrors = []; (() => { const p = WebGL2RenderingContext.prototype; for (const n of ['texImage2D', 'texSubImage2D', 'texImage3D', 'texSubImage3D', 'bufferData', 'bufferSubData']) { const f = p[n]; p[n] = function (...a) { const r = f.apply(this, a), e = this.getError(); if (e) window.__glErrors.push(n + ' ' + e); return r; }; } })();`);
    await page.until(`document.querySelector('input[type=file]')`);
    await page.pick(zipPath);
    await sleep(1500);
    await page.run(`location.hash = '#map'`);
    await sleep(500);
    await page.run(`[...document.querySelectorAll('button')].find(b => b.textContent === '3D view')?.click()`);
    await page.until(`document.querySelector('canvas.w3-canvas') && Object.values(PSE.ui.stats3d().views)[0]?.resident > 0`, 60000);
    await sleep(2500);
    // A fingerprint of what the canvas shows: a grid of colours, rounded.
    const SIG = `(() => { const cv = document.querySelector('canvas.w3-canvas'), g = cv.getContext('webgl2'), px = new Uint8Array(4); let s = '', sky = 0; for (let i = 1; i < 30; i++) for (let j = 1; j < 18; j++) { g.readPixels(Math.floor(cv.width * i / 30), Math.floor(cv.height * j / 18), 1, 1, g.RGBA, g.UNSIGNED_BYTE, px); s += [px[0], px[1], px[2]].map(v => (v >> 3).toString(36)).join('') + ','; if (Math.abs(px[0] - 135) + Math.abs(px[1] - 184) + Math.abs(px[2] - 235) < 24) sky++; } return { s, sky, w: cv.width, h: cv.height }; })()`;
    const sig = async () => page.run(SIG);
    const stats = async () => page.run(`(() => { const s = PSE.ui.stats3d(), v = Object.values(s.views)[0] || {}; return { resident: v.resident, levels: v.levels, lost: v.lost, tiles: v.overviewTiles, ledger: s.ledger.total, pieces: s.ledger.pieces }; })()`);
    const shot = async name => { const r = await page.call('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(__dirname, '..', 'out', 'v-' + name + '.png'), Buffer.from(r.data, 'base64')); };
    fs.mkdirSync(path.join(__dirname, '..', 'out'), { recursive: true });

    const a = await sig(); await shot('1-start');
    const st = await stats();
    check('rendering: terrain is drawn at start', a.sky < 29 * 17 * .8 && st.resident > 0, `${st.resident} meshes, levels ${st.levels}, tiles ${st.tiles}`);

    // An edit: a block of diamond near the camera target.
    const centre = await page.run(`(() => { const v = Object.values(PSE.ui.stats3d().views)[0]; const w = PSE.ui.state.blocks.world; const c = [...w.surfaces(0)].sort((p, q) => p.x * p.x + p.z * p.z - q.x * q.x - q.z * q.z)[3]; return [c.x * 16, c.z * 16]; })()`);
    await page.run(`(() => { const w = PSE.ui.state.blocks.world; w.fill(0, [${centre[0]}, 40, ${centre[1]}], [${centre[0] + 24}, 120, ${centre[1] + 24}], 57, 0); PSE.ui.render(); })()`);
    await sleep(2500);
    const b = await sig(); await shot('2-edited');
    check('edit: the picture changes and the new blocks appear', b.s !== a.s);
    await page.run(`document.getElementById('undo').click()`);
    await sleep(2500);
    const c = await sig(); await shot('3-undone');
    check('undo: the picture is back to what it was', c.s === a.s, c.s === a.s ? '' : 'different pixels');
    await page.run(`(() => { const w = PSE.ui.state.blocks.world; w.fill(0, [${centre[0]}, 40, ${centre[1]}], [${centre[0] + 24}, 120, ${centre[1] + 24}], 57, 0); PSE.ui.render(); })()`);
    await sleep(2500);
    const d = await sig();
    check('edit again after undo shows the same as the first edit', d.s === b.s);

    // Export and reopen in Node, from the bytes the page produced.
    const out = await page.run(`(async () => { const w = PSE.ui.state.blocks.world, files = await w.export(); return files.map(f => ({ name: f.name, b64: btoa(String.fromCharCode(...f.bytes.subarray(0, 0)) ) , n: f.bytes.length })); })()`);
    check('export: the edit produces changed block files', out.length > 0, out.map(f => f.name + ' ' + f.n + ' bytes').join(', '));
    const chunks = await page.run(`(async () => { const files = await PSE.ui.state.blocks.world.export(); let s = ''; return files.map(f => { let bin = ''; for (let i = 0; i < f.bytes.length; i += 8192) bin += String.fromCharCode(...f.bytes.subarray(i, i + 8192)); return { name: f.name, b64: btoa(bin) }; }); })()`);
    const exported = chunks.map(f => ({ name: f.name, bytes: new Uint8Array(Buffer.from(f.b64, 'base64')) }));
    const again = await P.terrain.open(files.map(f => exported.find(o => o.name === f.name) || f));
    const orig = await P.terrain.open(files);
    check('reopen: the exported world has the edit', again.get(0, centre[0] + 5, 60, centre[1] + 5).id === 57 || again.get(0, centre[0] + 5, 100, centre[1] + 5).id === 57, JSON.stringify(again.get(0, centre[0] + 5, 60, centre[1] + 5)));
    check('reopen: blocks outside the edit are unchanged', JSON.stringify(again.get(0, centre[0] + 60, 60, centre[1] + 60)) === JSON.stringify(orig.get(0, centre[0] + 60, 60, centre[1] + 60)));

    // Context loss with the edit on screen.
    const before = await sig(), sBefore = await stats();
    await page.run(`window.__x = document.querySelector('canvas.w3-canvas').getContext('webgl2').getExtension('WEBGL_lose_context'); __x.loseContext()`);
    await sleep(700);
    const lost = await stats();
    check('context loss: the view notices and lets go', lost.lost === true && lost.resident === 0 && lost.ledger === 0, JSON.stringify(lost));
    await page.run(`__x.restoreContext()`);
    await sleep(4000);
    const after = await sig(), sAfter = await stats(); await shot('4-restored');
    check('context restore: the view is back and not lost', sAfter.lost === false && sAfter.resident > 0, `${sAfter.resident} meshes`);
    check('context restore: the same picture, edit included', after.s === before.s);

    // The whole map from the overview, then back.
    await page.run(`[...document.querySelectorAll('button')].find(b => b.textContent === 'See the whole map')?.click()`);
    await sleep(3500);
    const whole = await sig(), sw = await stats(); await shot('5-whole');
    check('whole map: the map is drawn and the view stays inside its budget', whole.sky < 29 * 17 * .98 && whole.s !== before.s && sw.tiles > 0 && sw.ledger <= 128e6, `resident ${sw.resident}, tiles ${sw.tiles}, sky ${whole.sky}/${29 * 17}`);
    await page.run(`[...document.querySelectorAll('button')].find(b => b.textContent === 'Back to spawn')?.click()`);
    await sleep(3500);
    const back = await sig(); await shot('6-back');
    check('back to spawn: the same picture as before zooming out', back.s === before.s);

    // Before / after, the way the tools use it.
    await page.run(`(() => {
      const w = PSE.ui.state.blocks.world, host = document.createElement('div'); host.style.cssText = 'position:fixed;left:0;top:0;width:700px;height:520px;z-index:9;background:#fff'; document.body.append(host);
      host.append(PSE.ui.beforeAfter('verify', w, { dim: 0, center: [${centre[0]}, 60, ${centre[1]}], key: 'k1', paste: null }));
    })()`);
    const sides = () => page.run(`Object.entries(PSE.ui.stats3d().views).filter(([k]) => k.startsWith('verify')).map(([k, v]) => [k.slice(7), v.resident, v.overviewTiles, v.hidden])`);
    // The visible canvas of the pair: is anything but sky drawn on it?
    const drawn = () => page.run(`(() => { const cv = [...document.querySelectorAll('.ba canvas')].find(c => c.clientWidth > 0); if (!cv) return -1; const g = cv.getContext('webgl2'), px = new Uint8Array(4); let solid = 0, n = 0; for (let i = 1; i < 20; i++) for (let j = 1; j < 12; j++) { g.readPixels(Math.floor(cv.width * i / 20), Math.floor(cv.height * j / 12), 1, 1, g.RGBA, g.UNSIGNED_BYTE, px); n++; if (px[3] === 255 && Math.abs(px[0] - 135) + Math.abs(px[1] - 184) + Math.abs(px[2] - 235) > 24) solid++; } return solid / n; })()`);
    await sleep(3500);
    const ba = await sides(), d1 = await drawn();
    check('before/after: the side shown draws the map (zoomed out, so from the overview)', ba.find(([k]) => k === 'after')[2] > 0 && d1 > .05, JSON.stringify(ba) + ' drawn ' + d1.toFixed(2));
    const click = name => page.run(`[...document.querySelectorAll('.ba-tabs button')].find(x => x.textContent === '${name}')?.click()`);
    await click('Before'); await sleep(3000);
    const sb = await sides(), d2 = await drawn();
    check('before/after: switching to Before draws Before and hides After', sb.find(([k]) => k === 'before')[3] === false && sb.find(([k]) => k === 'after')[3] === true && d2 > .05, JSON.stringify(sb) + ' drawn ' + d2.toFixed(2));
    await click('After'); await sleep(3000);
    const sa = await sides(), d3 = await drawn();
    check('before/after: switching back draws After again', sa.find(([k]) => k === 'after')[3] === false && d3 > .05, JSON.stringify(sa) + ' drawn ' + d3.toFixed(2));
    // Close up, with detail: the camera comes down to the spot and the chunks stream in on each side.
    await page.run(`[...document.querySelectorAll('.ba .w3-bar')].find(bar => bar.closest('.w3').hidden === false)?.querySelectorAll('button')[1]?.click()`);
    await sleep(3500);
    const near = await sides();
    check('before/after: close up, the visible side streams its detail', near.some(([k, r, , hid]) => !hid && r > 0), JSON.stringify(near));
    await shot('7-beforeafter');

    // Closing the world leaves nothing on the card.
    await page.run(`PSE.ui.drop3d()`);
    await sleep(500);
    const end = await page.run(`(() => { const s = PSE.ui.stats3d(); return { views: Object.keys(s.views).length, total: s.ledger.total, pieces: s.ledger.pieces, overview: s.overview.total }; })()`);
    check('closing: every view dropped and no buffer left on the books', end.views === 0 && end.total === 0 && end.pieces === 0 && end.overview === 0, JSON.stringify(end));
    const glErr = await page.run('window.__glErrors');
    check('no WebGL errors on any upload', glErr.length === 0, JSON.stringify(glErr.slice(0, 4)));
    check('no page errors', page.errors.length === 0, JSON.stringify(page.errors.slice(0, 3)));
  } finally { await chrome.close(); server.close?.(); }
  const bad = results.filter(r => !r[1]);
  console.log(`\n${results.length - bad.length}/${results.length} passed`);
  process.exit(bad.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
