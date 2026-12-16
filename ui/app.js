(() => {
  const PSE = globalThis.PSE, UI = PSE.ui, { h } = UI, S = UI.state;
  const view = document.getElementById('view'), nav = document.getElementById('nav');
  const actions = document.getElementById('actions'), undo = document.getElementById('undo'), exp = document.getElementById('exportLink');
  async function load(file) {
    if (!file) return;
    try {
      S.session = await PSE.save.open(new Uint8Array(await file.arrayBuffer()));
      S.loot = []; S.file = null;
      UI.download(S.session.original, 'GAMEDATA-original-backup');
      UI.toast('Save opened. A backup of the original was downloaded.');
      UI.render();
    } catch (e) { UI.toast(e.message); }
  }
  function openPage() {
    const input = h('input', { type: 'file', hidden: true, onchange: () => load(input.files[0]) });
    const box = h('div', { className: 'drop' },
      h('div', {},
        h('h1', {}, 'Drop your GAMEDATA here'),
        h('p', { className: 'dim' }, 'The decrypted one, from the folder ending in .0 in the bot\'s zip. It stays on this PC. A backup downloads by itself when you open it.')),
      h('button', { type: 'button', className: 'primary', onclick: () => input.click() }, 'Choose file'), input);
    box.ondragover = e => { e.preventDefault(); box.classList.add('over'); };
    box.ondragleave = () => box.classList.remove('over');
    box.ondrop = e => { e.preventDefault(); box.classList.remove('over'); load(e.dataTransfer.files[0]); };
    return box;
  }
  UI.render = () => {
    const open = !!S.session, key = location.hash.slice(1) in UI.pages ? location.hash.slice(1) : 'players';
    nav.hidden = actions.hidden = !open;
    if (!open) return view.replaceChildren(openPage());
    nav.replaceChildren(...Object.entries(UI.pages).filter(([, p]) => p[0]).map(([k, p]) =>
      h('a', { href: '#' + k, ...(k === key ? { 'aria-current': 'page' } : {}) }, p[0])));
    const n = S.session.changes().length;
    undo.disabled = !n; exp.textContent = n ? `Export (${n})` : 'Export';
    const y = window.scrollY;
    view.replaceChildren(UI.pages[key][1]());
    window.scrollTo(0, y);
  };
  undo.onclick = () => { const l = S.session.undo(); if (l) UI.toast('Undid: ' + l); UI.render(); };
  addEventListener('hashchange', () => { UI.render(); window.scrollTo(0, 0); });
  addEventListener('beforeunload', e => { if (S.session?.changes().length) e.preventDefault(); });
  UI.render();
})();
