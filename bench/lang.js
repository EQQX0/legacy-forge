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
  for (const e of document.querySelectorAll('input[placeholder]')) { if (!e.checkVisibility() || !e.placeholder) continue; const s = getComputedStyle(e), g = document.createElement('canvas').getContext('2d'); g.font = s.fontSize + ' ' + s.fontFamily; const over = g.measureText(e.placeholder).width - (e.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight)); if (over > 1) out.push('placeholder too long by ' + Math.round(over) + ': ' + e.placeholder); }
  for (const e of document.querySelectorAll('.slot .hint')) if (e.checkVisibility() && (e.scrollWidth > e.parentElement.clientWidth + 1 || e.getBoundingClientRect().width > e.parentElement.clientWidth + 1)) out.push('slot hint too wide: ' + e.textContent);
  return [...new Set(out)]; })()`;
async function walk(c, url, code, width) {
  const marks = code === 'marks', found = [], seen = new Set(), p = await c.open(url);
  await p.until('globalThis.PSE?.ui?.practice && document.querySelector(".primary")');
  await p.call('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false });
  if (marks) await p.run(`(async () => { const L = PSE.lang, t = {}; for (const k in L.texts.en_us) t[k] = '⟦' + L.texts.en_us[k] + '⟧';
    await L.set('fr_fr'); const real = L.names.fr_fr; L.texts.fr_fr = t; L.names.fr_fr = new Proxy({}, { get: (_, k) => (k in real ? '⟦' + k + '⟧' : undefined), has: (_, k) => k in real }); await L.set('fr_fr'); })()`);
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
  await p.run('PSE.ui.practice.open()'); await p.until('PSE.ui.state.session', 30000); await p.run('PSE.ui.tour.stop()'); await sleep(600);
  for (const page of ['start', 'players', 'loot', 'maps', 'world', 'generators', 'loadouts', 'convert', 'java', 'export']) { await p.run(`location.hash = '#${page}'`); await sleep(400); await look(page); }
  // Every step of the tutorial, on its own page and off it.
  await p.run(`PSE.ui.tour.start()`);
  for (let i = 0, more = true; more && i < 40; i++) { await sleep(260); await look('tour', false); more = await p.run(`(() => { const t = document.querySelector('.tour'); if (t.hidden || !t.querySelector('.tour-count').textContent) return false; t.querySelector('.primary').click(); return true; })()`); }
  await p.run('PSE.ui.tour.stop()');
  await p.run(`location.hash = '#players'`); await sleep(400);
  await click(`document.querySelector('#view .slot[data-empty]')`); await look('items'); await shut();
  await click(`document.querySelector('#view .slot:not([data-empty]):not(:has(.hint))')`); await p.run(`document.querySelectorAll('dialog summary').forEach(x => x.click())`); await sleep(200); await look('item'); await shut();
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
// The same things done in this language, and what the save looks like after that: a hash of every file in it.
async function edits(c, url, code) {
  const p = await c.open(url);
  await p.until('globalThis.PSE?.ui?.practice && document.querySelector(".primary")');
  await p.run(`PSE.lang.set('${code}')`);
  // The practice player is named in the language of the page. Here it has one name, and the clock and the dice stand still.
  return p.run(`(async () => { const UI = PSE.ui, S = UI.state, wait = n => new Promise(r => setTimeout(r, n)), page = async n => { location.hash = '#' + n; await wait(350); };
    const click = key => { const b = [...document.querySelectorAll('#view button, dialog[open] button')].find(b => b.textContent.trim() === key); if (!b) throw new Error('no button ' + key); b.click(); return wait(250); };
    for (const l of Object.values(PSE.lang.names)) delete l.You;
    let dice = 0; crypto.getRandomValues = a => a.map(() => ++dice % 251); crypto.randomUUID = () => '00000000-0000-4000-8000-' + String(++dice).padStart(12, '0'); Math.random = () => .5; Date.now = () => 1.7e12;
    await UI.practice.open(); await wait(500); UI.tour.stop();
    const kits = PSE.villagerkits || Object.values(PSE).find(v => v?.picks);
    UI.loot().put(kits.picks().slice(0, 20).map((k, i) => ({ id: k.id, damage: k.damage, count: 1, slot: i, name: k.name, inside: structuredClone(k.kit.items), enchants: [], lore: [] })));
    await page('loot'); await click(PSE.tn('pages.give_to_all', 1));
    await page('generators'); await click(PSE.t('gui.give_generator'));
    await page('world'); for (const s of document.querySelectorAll('#view select')) { s.selectedIndex = s.options.length - 1; s.dispatchEvent(new Event('change', { bubbles: true })); await wait(250); if (document.querySelector('dialog[open]')) document.querySelector('dialog[open] .solid')?.click(); await wait(100); }
    await page('maps'); await click(PSE.t('gui.new_map'));
    document.querySelectorAll('dialog[open]').forEach(d => d.close());
    UI.gateTag.swap(0, [], [{ pos: [4, 5, 4], tall: false, name: 'There' }]);
    S.blocks.world.fill(0, [2, 5, 2], [4, 6, 4], 1, 0, { id: null }, null);
    const bytes = [['GAMEDATA', await S.session.export()], ...(await S.blocks.world.export()).map((f, i) => [f.name ?? String(i), f.bytes ?? f])], out = { steps: S.session.changes().length };
    for (const [n, b] of bytes) out[n] = [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].map(x => x.toString(16).padStart(2, '0')).join('').slice(0, 24);
    return out; })()`);
}
// The part of the tutorial in the 3D view: choose a teleport block and a hologram, then place them in full screen.
async function tutorial(c, url, code) {
  const p = await c.open(url), found = [], T = k => `PSE.t('${k}')`, card = () => p.run(`document.querySelector('.tour').hidden ? '' : document.querySelector('.tour p').textContent`);
  await p.until('globalThis.PSE?.ui?.practice && document.querySelector(".primary")');
  await p.run(`PSE.lang.set('${code}')`);
  const press = async e => { const at = await p.run(`(() => { const e = ${e}; if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`); if (!at) throw new Error('nothing at ' + e.slice(0, 120)); for (const type of ['mousePressed', 'mouseReleased']) await p.call('Input.dispatchMouseEvent', { type, x: at[0], y: at[1], button: 'left', clickCount: 1 }); await sleep(400); };
  const named = k => `[...document.querySelectorAll('button')].find(b => b.checkVisibility() && b.textContent.trim() === ${k})`, next = `document.querySelector('.tour .row .primary')`;
  const says = async (what, want) => { const got = await card(); if (got !== await p.run(want)) found.push(`${code} tutorial, ${what}: ${got}`); };
  try {
    await p.run('PSE.ui.practice.open()'); await p.until(`!document.querySelector('.tour').hidden`);
    for (let k = 0; k < 4 && !(await p.run(`document.querySelector('.tour-count').textContent`)).startsWith('2'); k++) { await sleep(400); await press(next); }
    await p.run(`location.hash = '#map'; 1`); await sleep(700);
    await press(named(T('gui.edit_blocks'))); await sleep(1700); await press(named(T('gui.3d_view'))); await sleep(2600);
    await press(next); await says('choosing', T('tour.click_the_block_in_the_last'));
    await press(`document.querySelector('.b-pick')`); await press(`[...document.querySelectorAll('dialog[open] .bp-tabs button')].at(-1)`);
    for (const n of ['Teleport block', 'Hologram']) await press(`[...document.querySelectorAll('dialog[open] .slot')].find(b => b.getAttribute('aria-label') === PSE.lang.name('${n}'))`);
    await press(`document.querySelector('dialog[open] button.primary')`); await sleep(1900);
    if (await p.run(`document.querySelector('.tour').hidden`)) found.push(`${code} tutorial: gone after the blocks are chosen`);
    await press(`document.querySelector('.w3-full')`); await sleep(1200);
    // The help with the keys on the screen, and the menu with all of them.
    const keys = await p.run(`document.querySelector('.w3-stage').textContent`), all = await p.run(T('world3d.tab_all_settings_space_fly_up'));
    if (!keys.includes(all.trim())) found.push(`${code} full screen: the help with the keys is not there`);
    if (/=>|undefined|\[object/.test(keys)) found.push(`${code} full screen: there is code in the text`);
    await says('placing', `PSE.t('tour.press_for_teleport', PSE.ui.hotbar().findIndex(b => b.id === 209) + 1)`);
    // Tab: everything there is to set, over the view.
    for (const type of ['keyDown', 'keyUp']) await p.call('Input.dispatchKeyEvent', { type, key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
    await p.run(`document.querySelectorAll('.w3-stage summary').forEach(x => x.parentNode.open || x.click())`); await sleep(500);
    for (const x of await p.run(FITS.replace("document.querySelectorAll('", "document.querySelector('.w3-stage').querySelectorAll('"))) found.push(`${code} full screen: ${x}`);
    fs.writeFileSync(path.join(OUT, `${code}-full.png`), Buffer.from((await p.call('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
    // Another language, picked with the 3D view up, is on it at once.
    await p.run('document.exitFullscreen()'); await sleep(500);
    const other = code === 'fr_fr' ? 'de_de' : 'fr_fr'; await p.run(`PSE.lang.set('${other}')`); await sleep(900);
    if (!(await p.run(`document.querySelector('#view .w3-full').textContent === PSE.t('world3d.full_screen')`))) found.push(`${code} to ${other}: the 3D view keeps the old language`);
  } catch (e) { found.push(`${code} tutorial stopped: ${e.message.slice(0, 200)}`); }
  return [...found, ...new Set(p.errors.map(e => `${code} tutorial console: ${e.split('\n')[0]}`))];
}
// The three pages beside the site itself, in every language: all of their text is there, in that language.
async function others(c, url) {
  const found = [], english = {};
  for (const code of ['en_us', 'fr_fr', 'es_es', 'de_de', 'ar_sa']) for (const file of ['404.html', 'privacy.html', 'terms.html']) {
    const p = await c.open(url.replace(/\/$/, '') + '/' + file, `localStorage.setItem('language', '${code}')`);
    await p.until('globalThis.PSE?.lang?.now.code === "' + code + '"'); await sleep(300);
    const lines = await p.run(`[document.title, ...[...document.querySelectorAll('h1,p,a')].filter(e => e.checkVisibility()).map(e => e.innerText.trim())]`);
    if (code === 'en_us') english[file] = lines;
    else { if (lines.length !== english[file].length + (file === '404.html' ? 0 : 1)) found.push(`${code} ${file}: ${lines.length} texts`); for (const l of lines) if (/[a-z]{3} /.test(l) && english[file].includes(l)) found.push(`${code} ${file}: ${l}`); }
    if (await p.run('document.documentElement.scrollWidth > innerWidth')) found.push(`${code} ${file}: wider than the window`);
    const { data } = await p.call('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(OUT, `${code}-${file.replace('.html', '')}.png`), Buffer.from(data, 'base64'));
    found.push(...p.errors.map(e => `${code} ${file} console: ${e}`));
  }
  return found;
}
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const args = process.argv.slice(2), widths = (args.find(a => a.startsWith('width='))?.slice(6) || '1280').split(',').map(Number), codes = args.filter(a => !a.includes('='));
  const all = codes.length ? codes : ['marks', 'saves', 'pages', 'en_us', 'fr_fr', 'es_es', 'de_de', 'ar_sa', ...['en_us', 'fr_fr', 'es_es', 'de_de', 'ar_sa'].map(c => 'tutorial:' + c)], s = await serve();
  // A browser each, a few at a time, because the picked language is remembered.
  const jobs = all.flatMap(code => (!/^.._..$/.test(code) ? [1280] : widths).map(w => [code, w])), found = [];
  const work = async () => { for (let j; (j = jobs.shift());) { const c = await launch(); try { if (j[0].startsWith('tutorial:')) found.push(...await tutorial(c, s.url, j[0].slice(9))); else if (j[0] === 'pages') found.push(...await others(c, s.url)); else if (j[0] !== 'saves') found.push(...await walk(c, s.url, ...j));
    else { const a = await edits(c, s.url, 'en_us'), b = await edits(c, s.url, 'ar_sa'); console.log('saves', JSON.stringify(a)); if (JSON.stringify(a) !== JSON.stringify(b)) found.push('the same edits give another save in Arabic: ' + JSON.stringify(b)); } } catch (e) { found.push(`${j[0]} stopped: ${e.message}`); } finally { await c.close(); } } };
  await Promise.all([work(), work(), work(), work(), work()]);
  s.close();
  console.log(found.length ? found.join('\n') : 'All of it fits, and nothing is left in English.');
  process.exitCode = found.length ? 1 : 0;
})();
