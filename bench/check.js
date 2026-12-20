// Opens the real site in Chrome and walks through what the 3D view has to do, on this tree and on another version.
// node bench/check.js path/to/Decrypted-Saves.zip [git ref, default 5378861] [folder for screenshots]
const fs = require('fs'), path = require('path'), assert = require('assert');
const { serve, launch, sleep } = require('./chrome');
const [zip, ref = '5378861', shots] = process.argv.slice(2);

// Counts uploads and workers, so the page can be asked how far it is.
const WATCH = `
  window.seen = { uploads: 0, last: 0, workers: 0, dead: 0 };
  const data = WebGL2RenderingContext.prototype.bufferData;
  WebGL2RenderingContext.prototype.bufferData = function (...a) { seen.uploads++; seen.last = performance.now(); return data.apply(this, a); };
  const W = window.Worker;
  window.Worker = class extends W { constructor(...a) { super(...a); seen.workers++; } terminate() { seen.dead++; super.terminate(); } };
  localStorage.clear(); indexedDB.deleteDatabase('legacy-forge');
`;
const click = text => `(() => { const b = [...document.querySelectorAll('button,a')].find(b => b.textContent.trim() === ${JSON.stringify(text)} && b.offsetParent); b?.click(); return !!b; })()`;
// A small building with glass, a chest and a sign, shown the two other ways the site shows buildings.
const BUILDING = `(() => {
  const N = PSE.nbt, s = { w: 5, h: 3, l: 5, blocks: new Uint16Array(75), data: new Uint8Array(75), tiles: [] };
  for (let i = 0; i < 25; i++) s.blocks[i] = i % 2 ? 95 : 5;
  s.blocks[25 + 6] = 54; s.blocks[25 + 8] = 63; s.blocks[25 + 16] = 20; s.blocks[50 + 12] = 41;
  s.tiles = [N.C({ id: N.Str('minecraft:sign'), x: N.I(3), y: N.I(1), z: N.I(1), Text1: N.Str('stage two'), Text2: N.Str('signs') })];
  return s;
})()`;
const quiet = `seen.uploads > 0 && performance.now() - seen.last > 2500`;
// A small picture of what the 3D view shows, as raw pixels.
const PIXELS = `new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => {
  const cv = [...document.querySelectorAll('canvas.w3-canvas')].find(x => x.offsetParent), c = document.createElement('canvas');
  c.width = cv.width; c.height = cv.height;
  const g = c.getContext('2d'); g.drawImage(cv, 0, 0);
  done({ w: c.width, h: c.height, data: Array.from(g.getImageData(0, 0, c.width, c.height).data.filter((v, i) => i % 4 !== 3)) });
})))`;
const differing = (a, b) => { assert.deepStrictEqual([a.w, a.h], [b.w, b.h]); let n = 0; for (let i = 0; i < a.data.length; i += 3) if (Math.abs(a.data[i] - b.data[i]) + Math.abs(a.data[i + 1] - b.data[i + 1]) + Math.abs(a.data[i + 2] - b.data[i + 2]) > 6) n++; return n / (a.w * a.h); };

async function visit(chrome, url, name) {
  const page = await chrome.open(url, WATCH), out = { pictures: {} };
  const snap = async label => {
    await page.until(quiet);
    await sleep(300);
    out.pictures[label] = await page.run(PIXELS);
    if (shots) fs.writeFileSync(path.join(shots, `${name}-${label}.png`), Buffer.from((await page.call('Page.captureScreenshot')).data, 'base64'));
  };
  const step = async (label, expression) => { await page.run(`seen.uploads = 0; seen.last = performance.now() - 3000`); assert.ok(await page.run(expression), name + ': ' + label); await sleep(600); };
  await page.until(`document.querySelector('input[type=file]')`);
  await page.pick(zip);
  await page.until(`!document.querySelector('#nav').hidden`);
  await page.run(`location.hash = '#map'`);
  await page.until(click('3D view'));
  await snap('spawn');
  await step('whole map', click('See the whole map'));
  out.pictures.whole = await page.run(PIXELS);
  if (shots) fs.writeFileSync(path.join(shots, `${name}-whole.png`), Buffer.from((await page.call('Page.captureScreenshot')).data, 'base64'));
  // A block change from the block tool, seen in 3D, then undone.
  await step('back to spawn', click('Back to spawn'));
  await page.run(`PSE.ui.state.blocks.world.fill(0, [-8, 60, -8], [8, 100, 8], 41, 0); PSE.ui.render(); true`);
  await sleep(500);
  await snap('edited');
  await page.run(`document.getElementById('undo').click(); true`);
  await sleep(500);
  await snap('undone');
  // The Buildings page's own view of a building, then the world before and after it is placed.
  const shot = async (label, make) => {
    await step(label, `(() => { ${make}; return true; })()`);
    await page.until(`performance.now() - seen.last > 2500`);
    out.pictures[label] = await page.run(PIXELS);
    if (shots) fs.writeFileSync(path.join(shots, `${name}-${label}.png`), Buffer.from((await page.call('Page.captureScreenshot')).data, 'base64'));
  };
  await shot('building', `const v = PSE.ui.view3d(); document.getElementById('view').replaceChildren(v.el); v.set(${BUILDING})`);
  const pair = `PSE.ui.beforeAfter('check', PSE.ui.state.blocks.world, { dim: 0, jump: 'Go', key: 'k', dist: 40, center: [2, 71, 2], paste: { origin: [0, 70, 0], s: ${BUILDING}, air: false } })`;
  await shot('paste', `document.getElementById('view').replaceChildren(${pair})`);
  // Back to the map, where the rest of the walk happens.
  await page.run(`PSE.ui.render(); true`);
  // Close the world and open it again while it is still loading, then once more.
  await page.run(click('Close'));
  await page.run(click('Close it'));
  await page.until(`document.querySelector('input[type=file]')`);
  out.afterClose = await page.run(`({ ...seen })`);
  await page.run(`seen.uploads = 0; location.hash = ''`);
  await page.pick(zip);
  await page.until(`!document.querySelector('#nav').hidden`);
  await sleep(700);
  await page.run(click('Close'));
  await page.until(`document.querySelector('input[type=file]')`);
  await sleep(500);
  const stopped = await page.run(`seen.uploads`);
  await sleep(1500);
  out.afterCloseUploads = (await page.run(`seen.uploads`)) - stopped;
  await page.pick(zip);
  await page.until(`!document.querySelector('#nav').hidden`);
  await page.run(`location.hash = '#map'`);
  // The map tool stays on 3D from before, so there may be no button to press.
  await sleep(300);
  await page.run(click('3D view'));
  await page.until(`document.querySelector('canvas.w3-canvas')`);
  await page.run(`seen.last = performance.now()`);
  await snap('reopened');
  out.seen = await page.run(`({ ...seen })`);
  out.errors = page.errors;
  out.logs = page.logs.filter(l => /^(error|warning)/.test(l));
  await page.close();
  return out;
}

(async () => {
  if (shots) fs.mkdirSync(shots, { recursive: true });
  const chrome = await launch(), servers = [await serve(ref), await serve(), await serve(null, ['src/meshworker.js'])];
  try {
    const was = await visit(chrome, servers[0].url, 'before'), now = await visit(chrome, servers[1].url, 'after'), without = await visit(chrome, servers[2].url, 'noworker');
    for (const [name, run] of [['before', was], ['after', now], ['worker missing', without]]) {
      console.log(name.padEnd(15), 'workers made', run.seen.workers, 'ended', run.seen.dead, '| uploads after close', run.afterCloseUploads, '| errors', run.errors.length, run.errors.slice(0, 3), run.logs.slice(0, 3));
      for (const k in run.pictures) if (name !== 'before') console.log('   ', k.padEnd(9), 'pixels unlike before:', (differing(was.pictures[k], run.pictures[k]) * 100).toFixed(3) + '%');
      console.log('    edit changed the picture:', (differing(run.pictures.spawn, run.pictures.edited) * 100).toFixed(1) + '%', '| undo left', (differing(run.pictures.spawn, run.pictures.undone) * 100).toFixed(3) + '% different');
    }
    // And the page opened straight from disk, where browsers refuse to start workers.
    const page = await chrome.open(require('url').pathToFileURL(path.join(__dirname, '..', 'index.html')).href, WATCH);
    await page.until(`document.querySelector('input[type=file]')`);
    await page.pick(zip);
    await page.until(`!document.querySelector('#nav').hidden`);
    await page.until(quiet);
    console.log('from file://', await page.run(`({ ...seen })`), 'errors', page.errors);
  } finally {
    await chrome.close();
    servers.forEach(s => s.close());
  }
})().catch(e => { console.error(e); process.exitCode = 1; });
