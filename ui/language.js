// The languages: the button in the header, its window, and drawing the page again in another one.
(() => {
  const PSE = globalThis.PSE, UI = PSE.ui, { h } = UI, lang = PSE.lang;
  const button = document.getElementById('language'), d = h('dialog', { className: 'languages' });
  document.body.append(d);
  function draw() {
    d.replaceChildren(h('div', { className: 'dlg' }, h('h2', {}, UI.t('page.language')),
      h('div', { className: 'list', role: 'group', 'aria-label': UI.t('page.language') }, lang.list.map(l =>
        h('button', { type: 'button', lang: l.tag, 'aria-pressed': String(l === lang.now), onclick: () => pick(l.code) }, h('bdi', {}, `${l.name} (${l.region})`)))),
      h('div', { className: 'foot' }, h('button', { type: 'button', className: 'primary', onclick: () => d.close() }, UI.t('gui.done')))));
  }
  const chosen = () => d.querySelector('[aria-pressed=true]');
  async function pick(code) {
    if (code === lang.now.code) return;
    try { await lang.set(code); } catch { return UI.toast(UI.t('gui.language_not_loaded'), 'bad'); }
    draw(); chosen().focus();
  }
  button.onclick = () => { draw(); d.showModal(); chosen().focus(); };
  addEventListener('language', () => UI.render());
  lang.apply();
})();
