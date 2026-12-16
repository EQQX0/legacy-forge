(() => {
  const PSE = globalThis.PSE, UI = PSE.ui, { h } = UI, S = UI.state;
  const view = document.getElementById('view'), nav = document.getElementById('nav');
  const actions = document.getElementById('actions'), undo = document.getElementById('undo'), exp = document.getElementById('exportLink');
  const remember = {
    get() { try { return localStorage.getItem('backupOnOpen') === '1'; } catch { return false; } },
    set(on) { try { localStorage.setItem('backupOnOpen', on ? '1' : '0'); } catch {} },
  };
  let backupOnOpen = remember.get();
  UI.openBlocks = async files => {
    try {
      const world = await PSE.terrain.open(await Promise.all(files.map(async f => ({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) }))));
      S.blocks = { world, pictures: {} };
      S.map.view = null;
      UI.toast(`Loaded ${(world.count(0) + world.count(-1) + world.count(1)).toLocaleString()} chunks of your world`);
      UI.render();
    } catch (e) { UI.toast('Those block files could not be read: ' + e.message); }
  };
  async function load(list) {
    const all = [...list], blocks = all.filter(f => PSE.terrain.dimOf(f.name) !== undefined);
    const file = all.find(f => /^GAMEDATA( ?\(\d+\))?$/i.test(f.name)) || (all.length === 1 && !blocks.length ? all[0] : null);
    if (!file) return UI.toast(all.length ? 'Pick the file called GAMEDATA too. You can select it together with the GAMEDATA_ files.' : 'No file picked');
    try {
      S.session = await PSE.save.open(new Uint8Array(await file.arrayBuffer()));
      S.loot = []; S.file = null; Object.assign(S.map, { dim: 0, sel: null, view: null });
      if (backupOnOpen) UI.download(S.session.original, 'GAMEDATA-original-backup');
      UI.toast(backupOnOpen ? 'Save opened. A backup of the original was downloaded.' : 'Save opened.');
      S.blocks = null;
      UI.render();
      if (blocks.length) await UI.openBlocks(blocks);
    } catch (e) { UI.toast(e.message); }
  }
  function getFileGuide() {
    const code = t => h('code', {}, t);
    const part = (title, start, steps) => [h('h3', {}, title), h('ol', { start }, steps.map(s => h('li', {}, s)))];
    return h('details', { className: 'guide getfile' },
      h('summary', {}, 'How to get your world file (about 10 minutes)'),
      h('p', {}, 'You need your PS4, a USB stick (exFAT or FAT32), a PC and Discord.'),
      part('1. Get the encrypted file off your PS4', 1, [
        'Plug the USB stick into the PS4.',
        'Open Settings > Application Saved Data Management > Saved Data in System Storage.',
        'Choose Copy to USB Storage Device, then Minecraft.',
        'Tick your world and press Copy.',
      ]),
      part('2. Find it on your PC', 5, [
        'Plug the USB stick into your PC.',
        ['Open ', code('PS4'), ' > ', code('SAVEDATA'), ' > the long number > the game code (starts with ', code('CUSA'), ').'],
        ['Your world is the files with the same name ending in ', code('.0'), ', ', code('.0.bin'), ', ', code('.1'), ' and ', code('.1.bin'), '. These are the encrypted files.'],
        'Copy them to a folder called Backup and never edit that folder.',
      ]),
      part('3. Decrypt it', 9, [
        ['Open the ', h('a', { href: 'https://discord.com/invite/htos', target: '_blank', rel: 'noopener noreferrer' }, 'HTOS Discord'), ' and start a thread with the bot.'],
        ['Run ', code('/decrypt'), ' and send it the ', code('.0'), ' file and the ', code('.0.bin'), ' file.'],
        'Download the zip it sends back and unzip it.',
        ['Inside is a file called ', code('GAMEDATA'), '. That is players, items and mobs.'],
        ['For the real map and block editing, decrypt the ', code('.1'), ' and ', code('.1.bin'), ' files the same way. You get files called ', code('GAMEDATA_00000000'), ' and similar.'],
        'Press "Open my save" above and select all of them at once.',
      ]));
  }
  function openPage() {
    const input = h('input', { type: 'file', multiple: true, hidden: true, onchange: () => load(input.files) });
    const title = h('span', {}, 'Legacy Forge');
    UI.pixel(title, matchMedia('(max-width:600px)').matches ? 5 : 10, '#ffffff');
    const shown = 'diamond_sword diamond_pickaxe golden_apple diamond_helmet bow filled_map chest tnt emerald'.split(' ');
    const box = h('div', { className: 'hero' },
      h('h1', {}, title),
      h('p', {}, 'Edit your PS4 Minecraft world: items, players, mobs, villagers and map pictures.'),
      h('div', { className: 'hotbar', 'aria-hidden': 'true' }, shown.map(id => h('span', {}, UI.icon(id)))),
      h('button', { type: 'button', className: 'primary', onclick: () => input.click() }, 'Open my save'),
      h('label', { className: 'check' },
        h('input', { type: 'checkbox', checked: backupOnOpen, onchange: e => remember.set(backupOnOpen = e.target.checked) }),
        'Download a backup when I open it'),
      h('p', {}, 'Pick or drop your decrypted game data: GAMEDATA from the .0 file, plus all the GAMEDATA_ files from the .1 file if you want the real map and block editing. GAMEDATA on its own works too. Everything stays on your device.'),
      getFileGuide(),
      input);
    box.ondragover = e => { e.preventDefault(); box.classList.add('over'); };
    box.ondragleave = () => box.classList.remove('over');
    box.ondrop = e => { e.preventDefault(); box.classList.remove('over'); load(e.dataTransfer.files); };
    return box;
  }
  const tabs = { players: 'mob/player', map: 'compass', loot: 'chest', mobs: 'skull', villagers: 'emerald', maps: 'filled_map', world: 'grass' };
  // Game textures have different amounts of empty space around the art, so crop to the art and scale it to one size.
  const fitted = {};
  function tabIcon(id) {
    const img = UI.icon(id);
    if (fitted[id]) { img.src = fitted[id]; return img; }
    img.addEventListener('load', () => {
      const w = img.naturalWidth, t = document.createElement('canvas');
      t.width = w; t.height = img.naturalHeight;
      const g = t.getContext('2d', { willReadFrequently: true });
      g.drawImage(img, 0, 0);
      const p = g.getImageData(0, 0, t.width, t.height).data;
      let x0 = w, y0 = t.height, x1 = 0, y1 = 0, solid = 0;
      for (let y = 0; y < t.height; y++) for (let x = 0; x < w; x++) if (p[(y * w + x) * 4 + 3] > 8) {
        x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); solid++;
      }
      const aw = x1 - x0 + 1, ah = y1 - y0 + 1;
      if (aw < 1 || ah < 1) return;
      // A full square looks bigger than a shaped icon of the same width, so heads get a little less.
      const k = (solid > aw * ah * .95 ? 82 : 96) / Math.max(aw, ah);
      const out = document.createElement('canvas'); out.width = out.height = 96;
      const o = out.getContext('2d'); o.imageSmoothingEnabled = false;
      o.drawImage(t, x0, y0, aw, ah, Math.round((96 - aw * k) / 2), Math.round((96 - ah * k) / 2), Math.round(aw * k), Math.round(ah * k));
      img.src = fitted[id] = out.toDataURL();
    }, { once: true });
    return img;
  }
  document.documentElement.style.setProperty('--dirt', `url(data:image/png;base64,${PSE.textures.ui.dirt})`);
  const brand = document.querySelector('.brand'), brandText = h('span', {}, 'Legacy Forge');
  brand.append(UI.icon('grass'), brandText);
  UI.pixel(brandText, 2, '#ffffff');
  UI.render = () => {
    const open = !!S.session, key = location.hash.slice(1) in UI.pages ? location.hash.slice(1) : 'players';
    nav.hidden = actions.hidden = !open;
    document.body.classList.toggle('home', !open);
    if (!open) return view.replaceChildren(openPage());
    nav.replaceChildren(...Object.entries(UI.pages).filter(([, p]) => p[0]).map(([k, p]) =>
      h('a', { href: '#' + k, ...(k === key ? { 'aria-current': 'page' } : {}) }, tabIcon(tabs[k]), p[0])));
    const n = S.session.changes().length + (S.blocks?.world.edits() || 0);
    undo.disabled = !n; exp.textContent = n ? `Export (${n})` : 'Export';
    const y = window.scrollY;
    view.replaceChildren(UI.pages[key][1]());
    const title = view.querySelector('h1');
    if (title) UI.pixel(title, 3, '#3f3f3f');
    window.scrollTo(0, y);
  };
  undo.onclick = () => { const l = S.session.undo(); if (l) UI.toast('Undid: ' + l); UI.render(); };
  addEventListener('hashchange', () => { UI.render(); window.scrollTo(0, 0); });
  addEventListener('beforeunload', e => { if (S.session?.changes().length || S.blocks?.world.edits()) e.preventDefault(); });
  UI.render();
})();
