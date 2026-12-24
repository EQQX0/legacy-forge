// Goes through the site in headless Chrome in every language. Run: node bench/lang.js [code ...] [width=1280,1920]
// "marks" is not a language: every text is put in ⟦⟧, so whatever still has letters outside of them is written in the code instead of the language files.
// In the real languages it looks for text that does not fit, and leaves pictures in out/lang/.
const { serve, launch, sleep } = require('./chrome.js'), fs = require('node:fs'), path = require('node:path');
const OUT = path.join(__dirname, '..', 'out', 'lang');
// These are the same in every language.
const NAMES = /PS4|HTOS|Discord|Legacy Forge|EQQX2|eqqx2|minecraft-schematics\.com|Minecraft|Java|Ctrl|Esc|Tab|XP|minecraft:\w+|\bid\b/g;
const LEFT = `(() => { const out = [], NAMES = ${NAMES};
  const bad = s => { let r = s; for (let i = 0; i < 6; i++) r = r.replace(/⟦[^⟦⟧]*⟧/g, ' '); return /[A-Za-z]{2,}/.test(r.replace(NAMES, ' ')); };
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (w.nextNode()) { const n = w.currentNode, p = n.parentElement; if (!p || p.closest('script,style,code,.languages')) continue; const s = n.data.trim(); if (s && bad(s) && bad(p.textContent)) out.push(p.localName + '.' + (p.className?.split?.(' ')[0] || '') + ': ' + s.slice(0, 90)); }
  for (const e of document.querySelectorAll('[aria-label],[title],[placeholder],[alt]')) for (const a of ['aria-label', 'title', 'placeholder', 'alt']) { const s = e.getAttribute(a); if (s && !e.closest('.languages') && bad(s)) out.push(e.localName + '[' + a + ']: ' + s.slice(0, 90)); }
  return [...new Set(out)]; })()`;
const FITS = `(() => { const out = [], de = document.documentElement;
  if (de.scrollWidth > de.clientWidth + 1) out.push('the page is ' + (de.scrollWidth - de.clientWidth) + 'px too wide');
  for (const e of document.querySelectorAll('button,a,label,h1,h2,h3,p,th,td,li,small,span,select,summary')) {
    if (!e.checkVisibility?.() || !e.textContent.trim() || e.closest('.slot,.hearts,.wm-edge,[aria-hidden=true]')) continue;
    const r = e.getBoundingClientRect(), box = e.closest('dialog,main,header,footer,body').getBoundingClientRect(), s = getComputedStyle(e);
    if (!r.width) continue;
    if (e.scrollWidth > e.clientWidth + 2 && s.display !== 'inline' && !/auto|scroll/.test(s.overflowX) && e.localName !== 'select') out.push(e.localName + '.' + (e.className?.split?.(' ')[0] || '') + ' cut or over its edge by ' + (e.scrollWidth - e.clientWidth) + ': ' + e.textContent.trim().slice(0, 60));
    else if ((r.right > box.right + 2 || r.left < box.left - 2) && !e.closest('.w3-stage,.wm-map')) out.push(e.localName + ' outside its box: ' + e.textContent.trim().slice(0, 60));
  }
  return [...new Set(out)]; })()`;
async function walk(c, url, code, width) {
  const marks = code === 'marks', found = [], seen = new Set(), p = await c.open(url);
  await p.until('globalThis.PSE?.ui?.practice && document.querySelector(".primary")');
  await p.call('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false });
  if (marks) await p.run(`(async () => { const L = PSE.lang, t = {}; for (const k in L.texts.en_us) t[k] = '⟦' + L.texts.en_us[k] + '⟧';
    L.texts.fr_fr = t; L.names.fr_fr = new Proxy({}, { get: (_, k) => (typeof k === 'string' ? '⟦' + k + '⟧' : undefined), has: () => true }); await L.set('fr_fr'); })()`);
  else await p.run(`PSE.lang.set('${code}')`);
  let n = 0;
  const look = async (name, clip = true) => {
    for (const x of await p.run(marks ? LEFT : FITS)) if (!seen.has(x)) { seen.add(x); found.push(`${code} ${width} ${name}: ${x}`); }
    if (marks || !clip) return;
    const { data } = await p.call('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(OUT, `${code}-${width}-${String(++n).padStart(2, '0')}-${name}.png`), Buffer.from(data, 'base64'));
  };
  const click = async (what, wait = 350) => { const ok = await p.run(`(() => { const e = ${what}; e?.click(); return !!e; })()`); if (!ok) found.push(`${code}: nothing to click for ${what}`); await sleep(wait); };
  const button = key => `[...document.querySelectorAll('button')].find(b => b.checkVisibility() && b.textContent.trim() === PSE.t('${key}'))`;
  const shut = () => p.run(`document.querySelectorAll('dialog[open]').forEach(d => d.close())`);
  await look('home');
  await click(`document.getElementById('language')`); await look('languages'); await shut();
  await p.run('PSE.ui.practice.open()'); await p.until('PSE.ui.state.session', 30000); await sleep(600);
  for (const page of ['start', 'players', 'loot', 'maps', 'world', 'generators', 'loadouts', 'convert', 'java', 'export']) { await p.run(`location.hash = '#${page}'`); await sleep(400); await look(page); }
  // Every step of the tutorial, on its own page and off it.
  await p.run(`PSE.ui.tour.start()`);
  for (let i = 0, more = true; more && i < 40; i++) { await sleep(260); await look('tour', false); more = await p.run(`(() => { const t = document.querySelector('.tour'); if (t.hidden || !t.querySelector('.tour-count').textContent) return false; t.querySelector('.primary').click(); return true; })()`); }
  await p.run('PSE.ui.tour.stop()');
  await p.run(`location.hash = '#players'`); await sleep(400);
  await click(`document.querySelector('#view .slot[data-empty]')`); await look('items'); await shut();
  await click(`document.querySelector('#view .slot:not([data-empty])')`); await p.run(`document.querySelectorAll('dialog summary').forEach(x => x.click())`); await sleep(200); await look('item'); await shut();
  await p.run(`location.hash = '#loadouts'`); await sleep(400);
  for (let i = 0; i < 6; i++) { await click(`document.querySelectorAll('#view .list button')[${i}]`, 250); await look('kit' + i, i === 5); }
  await p.run(`location.hash = '#map'`); await sleep(700); await look('map');
  for (const tool of ['gui.edit_blocks', 'gui.import_a_build', 'gui.export_a_build', 'gui.image_to_pixel_art']) { await click(button(tool)); await look(tool.slice(4)); }
  await click(button('gui.edit_blocks')); await click(`document.querySelector('.b-pick')`); await look('blocks'); await shut();
  await click(button('gui.3d_view'), 1800); await look('3d');
  if (code === 'ar_sa' || code === 'marks') { await p.run(`document.querySelectorAll('.w3-stage summary').forEach(x => x.click())`); await sleep(200); await look('3dtools'); }
  found.push(...p.errors.map(e => `${code} console: ${e}`));
  return found;
}
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const args = process.argv.slice(2), widths = (args.find(a => a.startsWith('width='))?.slice(6) || '1280').split(',').map(Number), codes = args.filter(a => !a.includes('='));
  const all = codes.length ? codes : ['marks', 'en_us', 'fr_fr', 'es_es', 'de_de', 'ar_sa'], s = await serve();
  // A browser each, a few at a time, because the picked language is remembered.
  const jobs = all.flatMap(code => (code === 'marks' ? [1280] : widths).map(w => [code, w])), found = [];
  const work = async () => { for (let j; (j = jobs.shift());) { const c = await launch(); try { found.push(...await walk(c, s.url, ...j)); } catch (e) { found.push(`${j[0]} stopped: ${e.message}`); } finally { await c.close(); } } };
  await Promise.all([work(), work(), work()]);
  s.close();
  console.log(found.length ? found.join('\n') : 'All of it fits, and nothing is left in English.');
  process.exitCode = found.length ? 1 : 0;
})();
