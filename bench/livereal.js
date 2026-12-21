// Edit, undo, redo, context loss and restore, and Before/After on a real save, comparing exact canvas pixels. URL=<site> or the working tree (REF=<commit>).
const { serve, launch, sleep } = require('./chrome');
(async () => {
  const server = process.env.URL ? { url: process.env.URL, close() {} } : await serve(process.env.REF), chrome = await launch();
  const ok = (name, pass, detail = '') => console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail ? '  ' + detail : ''));
  try {
    const page = await chrome.open(server.url, `localStorage.clear();`);
    await page.until(`document.querySelector('input[type=file]')`); await page.pick(process.env.SAVE); await sleep(2500);
    await page.run(`location.hash = '#map'`); await sleep(800);
    await page.run(`[...document.querySelectorAll('button')].find(b => b.textContent === '3D view')?.click()`);
    await page.until(`document.querySelector('canvas.w3-canvas')?.width > 0`, 60000); await sleep(14000);
    const hash = () => page.run(`(() => { const u = document.querySelector('canvas.w3-canvas').toDataURL('image/png'); let h = 0; for (let i = 0; i < u.length; i++) h = (h * 31 + u.charCodeAt(i)) | 0; return h + ':' + u.length; })()`);
    const st = () => page.run(`(() => { const s = PSE.ui.stats3d(), v = Object.values(s.views)[0] || {}; return { resident: v.resident, levels: v.levels, lost: v.lost, ledger: s.ledger.total }; })()`);
    const edit = () => page.run(`(() => { const w = PSE.ui.state.blocks.world; w.fill(0, [-6, 14, -56], [6, 40, -44], 57, 0); PSE.ui.render(); })()`);
    // Look at the spot first: the camera starts at spawn, so move there with the plain controls is not needed; the edit is within reach of the start view.
    const h0 = await hash(); await edit(); await sleep(3500); const h1 = await hash();
    ok('edit: the picture changes', h1 !== h0);
    await page.run(`document.getElementById('undo').click()`); await sleep(3500); const h2 = await hash();
    ok('undo: the picture is exactly the one before the edit', h2 === h0);
    await edit(); await sleep(3500); const h3 = await hash();
    ok('edit again: exactly the first edit', h3 === h1);
    const before = await st();
    await page.run(`window.__x = document.querySelector('canvas.w3-canvas').getContext('webgl2').getExtension('WEBGL_lose_context'); __x.loseContext()`); await sleep(800);
    const lost = await st(); ok('context loss: the view lets go of everything', lost.lost === true && lost.resident === 0 && lost.ledger === 0, JSON.stringify(lost));
    await page.run(`__x.restoreContext()`); await sleep(8000);
    const after = await st(), h4 = await hash();
    ok('context restore: the view is back, same meshes', after.lost === false && after.resident === before.resident, `${before.resident} -> ${after.resident}`);
    ok('context restore: exactly the same picture, edit included', h4 === h3);
    // Before / After on the real world, at the edit.
    await page.run(`(() => { const w = PSE.ui.state.blocks.world, host = document.createElement('div'); host.id = 'bahost'; host.style.cssText = 'position:fixed;left:0;top:0;width:900px;height:560px;z-index:9;background:#fff'; document.body.append(host); host.append(PSE.ui.beforeAfter('real', w, { dim: 0, center: [0, 20, -50], key: 'k1', paste: null })); })()`);
    await sleep(8000);
    const bah = side => page.run(`(() => { const cv = [...document.querySelectorAll('.ba canvas')].find(c => c.clientWidth > 0); const u = cv.toDataURL('image/png'); let h = 0; for (let i = 0; i < u.length; i++) h = (h * 31 + u.charCodeAt(i)) | 0; return h; })()`);
    const click = name => page.run(`[...document.querySelectorAll('.ba-tabs button')].find(x => x.textContent === '${name}')?.click()`);
    const sides = () => page.run(`Object.entries(PSE.ui.stats3d().views).filter(([k]) => k.startsWith('real')).map(([k, v]) => [k.slice(5), v.resident, v.overviewTiles, v.hidden])`);
    const a1 = await bah(), s1 = await sides(); await click('Before'); await sleep(3500); const b1 = await bah(), s2 = await sides(); await click('After'); await sleep(+process.env.BAWAIT || 3500); const a2 = await bah(); const s3 = await sides();
    ok('before/after: the two sides differ (the edit is only in After)', a1 !== b1, JSON.stringify(s1) + ' | ' + JSON.stringify(s2));
    ok('before/after: switching back shows exactly the same After', a2 === a1, JSON.stringify(s3));
    console.log('GL/page errors', JSON.stringify(page.errors.slice(0, 3)));
  } finally { await chrome.close(); server.close?.(); }
})().catch(e => { console.error(e); process.exit(1); });
