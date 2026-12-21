// Takes the same camera tour of a real save in one build, for comparing builds side by side. Windows open on monitor 2.
// REF=<git ref> picks the build (default: working tree), LABEL names the output folder, SAVE is the save zip, SHOTS limits to names.
const { serve, launch, sleep } = require('./chrome'), fs = require('fs'), path = require('path');
const save = process.env.SAVE, label = process.env.LABEL || 'work', out = path.join(__dirname, '..', 'out', 'review', label);
fs.mkdirSync(out, { recursive: true });
(async () => {
  const server = process.env.URL ? { url: process.env.URL, close() {} } : await serve(process.env.REF), chrome = await launch();
  try {
    const page = await chrome.open(server.url, `localStorage.clear();`);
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
    const shot = async name => {
      if (process.env.SHOTS && !process.env.SHOTS.split(',').includes(name)) return;
      const r = await rect();
      const s = await page.call('Page.captureScreenshot', { format: 'png', clip: { x: r.x, y: r.y, width: r.width, height: Math.min(r.height, 700), scale: 1 } });
      fs.writeFileSync(path.join(out, name + '.png'), Buffer.from(s.data, 'base64'));
      console.log(label, name);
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

    await settle(16000);
    console.log(label, 'stats', JSON.stringify(await page.run(`(() => { const s = PSE.ui.stats3d(), v = Object.values(s.views)[0]; return { ledgerMB: +(s.ledger.total / 1e6).toFixed(1), levels: v.levels, resident: v.resident, wanted: v.wanted, queued: v.chunks.queued, chunks: v.chunks.chunks, tiles: v.overviewTiles, eye: v.eye }; })()`)));
    await shot('01-spawn');
    await wheel(-8); await settle(); await shot('02-close');
    await wheel(-4); await settle(); await shot('03-closer');
    await btn('Back to spawn'); await settle(3000);
    await drag(0, -160); await settle(); await shot('04-horizon');
    await wheel(3); await settle(); await shot('05-horizon-out');
    await btn('Back to spawn'); await settle(3000);
    await wheel(5); await settle(); await shot('06-dist300');
    await wheel(5); await settle(); await shot('07-dist600');
    await btn('See the whole map'); await settle(9000); await shot('08-whole');
    await btn('Back to spawn'); await settle(4000);
    await focus(); await key('ArrowRight', 'ArrowRight', 12); await settle(); await shot('09-pan-east');
    await key('ArrowUp', 'ArrowUp', 12); await settle(); await shot('10-pan-south');
    // Moving: a few frames in the middle of a pan, to catch popping.
    await key('ArrowLeft', 'ArrowLeft', 3); await sleep(150); await shot('11-mid-pan');
    await settle(); await shot('12-after-pan');
    console.log('errors', JSON.stringify(page.errors.slice(0, 3)));
  } finally { await chrome.close(); server.close?.(); }
})().catch(e => { console.error(e); process.exit(1); });
