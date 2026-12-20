// Opens the working tree in Chrome (on monitor 2), loads a generated world, and prints what the 3D view reports.
const { serve, launch, sleep } = require('./chrome'), gen = require('./gen'), load = require('./load'), fs = require('fs'), os = require('os'), path = require('path');
(async () => {
  const P = load(), files = await gen.files(P, 'mixed', +(process.env.SIDE || 8));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lf-dbg-'));
  const zipPath = path.join(dir, 'w.zip'), main = (await P.zip.openSave(new Uint8Array(fs.readFileSync(path.join(__dirname, '..', 'test', 'fixtures', 'decrypted.zip'))))).main.bytes;
  fs.writeFileSync(zipPath, P.zip.make([{ name: 'send with .0/GAMEDATA', bytes: main }, ...files.map(f => ({ name: 'send with .1/' + f.name, bytes: f.bytes }))]));
  const server = await serve(process.env.REF), chrome = await launch();
  try {
    const page = await chrome.open(server.url, `localStorage.clear();`);
    await page.until(`document.querySelector('input[type=file]')`);
    await page.pick(zipPath);
    await sleep(1500);
    await page.run(`location.hash = '#map'`);
    await sleep(500);
    console.log(await page.run(`[...document.querySelectorAll('button')].map(b => b.textContent).join('|')`));
    await page.run(`[...document.querySelectorAll('button')].find(b => b.textContent === '3D view')?.click()`);
    for (let i = 0; i < 3; i++) { await sleep(1500); console.log(JSON.stringify(await page.run(`PSE.ui.stats3d ? PSE.ui.stats3d() : 'no stats'`))); }
    console.log('pixels', JSON.stringify(await page.run(`(() => { const cv = document.querySelector('canvas.w3-canvas'); const g = cv.getContext('webgl2'), px = new Uint8Array(4); const out = []; for (let i = 1; i < 10; i++) { let row = ''; for (let j = 1; j < 10; j++) { g.readPixels(Math.floor(cv.width * i / 10), Math.floor(cv.height * j / 10), 1, 1, g.RGBA, g.UNSIGNED_BYTE, px); row += (Math.abs(px[0] - 135) + Math.abs(px[1] - 184) + Math.abs(px[2] - 235) > 24) ? '#' : '.'; } out.push(row); } return [cv.width, cv.height, out]; })()`)));
    const shot = await page.call('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(__dirname, '..', 'out', process.env.SHOT || (process.env.REF ? 's2' : 's3') + '.png'), Buffer.from(shot.data, 'base64'));
    console.log('errors', JSON.stringify(page.errors), JSON.stringify((page.logs || []).slice(-8)));
  } finally { await chrome.close(); server.close?.(); }
})().catch(e => { console.error(e); process.exit(1); });
