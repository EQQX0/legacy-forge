(() => {
  const PSE = globalThis.PSE, UI = PSE.ui, { h } = UI, S = UI.state;
  const view = document.getElementById('view'), nav = document.getElementById('nav');
  const actions = document.getElementById('actions'), undo = document.getElementById('undo'), exp = document.getElementById('exportLink');
  const remember = {
    get() { try { return localStorage.getItem('backupOnOpen') === '1'; } catch { return false; } },
    set(on) { try { localStorage.setItem('backupOnOpen', on ? '1' : '0'); } catch {} },
  };
  let backupOnOpen = remember.get();
  async function load(file) {
    if (!file) return;
    try {
      S.session = await PSE.save.open(new Uint8Array(await file.arrayBuffer()));
      S.loot = []; S.file = null; Object.assign(S.map, { dim: 0, sel: null, view: null });
      if (backupOnOpen) UI.download(S.session.original, 'GAMEDATA-original-backup');
      UI.toast(backupOnOpen ? 'Save opened. A backup of the original was downloaded.' : 'Save opened.');
      UI.render();
    } catch (e) { UI.toast(e.message); }
  }
  function openPage() {
    const input = h('input', { type: 'file', hidden: true, onchange: () => load(input.files[0]) });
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
      h('p', {}, 'Choose or drop the decrypted GAMEDATA file from the folder ending in .0. It stays on your device.'),
      input);
    box.ondragover = e => { e.preventDefault(); box.classList.add('over'); };
    box.ondragleave = () => box.classList.remove('over');
    box.ondrop = e => { e.preventDefault(); box.classList.remove('over'); load(e.dataTransfer.files[0]); };
    return box;
  }
  const tabs = { players: 'diamond_helmet', map: 'compass', loot: 'chest', mobs: 'skull', villagers: 'emerald', maps: 'filled_map', world: 'grass' };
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
      h('a', { href: '#' + k, ...(k === key ? { 'aria-current': 'page' } : {}) }, UI.icon(tabs[k]), p[0])));
    const n = S.session.changes().length;
    undo.disabled = !n; exp.textContent = n ? `Export (${n})` : 'Export';
    const y = window.scrollY;
    view.replaceChildren(UI.pages[key][1]());
    const title = view.querySelector('h1');
    if (title) UI.pixel(title, 3, '#3f3f3f');
    window.scrollTo(0, y);
  };
  undo.onclick = () => { const l = S.session.undo(); if (l) UI.toast('Undid: ' + l); UI.render(); };
  addEventListener('hashchange', () => { UI.render(); window.scrollTo(0, 0); });
  addEventListener('beforeunload', e => { if (S.session?.changes().length) e.preventDefault(); });
  UI.render();
})();
