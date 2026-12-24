// Full screen pages for the moments that need more than a toast: loading, done, failed and offline.
(() => {
  const PSE = (globalThis.PSE ||= {});
  // What an error event is worth telling someone about, or nothing.
  function real(e, origin) {
    const err = e.error || e.reason;
    // A DOMException is the browser refusing something, such as the mouse lock, and the site carries on.
    if (!(err instanceof Error) || (typeof DOMException === 'function' && err instanceof DOMException)) return null;
    if (e.filename && !e.filename.startsWith(origin)) return null;
    return err.message || null;
  }
  PSE.screens = { real };
  if (!globalThis.document) return;

  const UI = PSE.ui, { h } = UI;
  const ICONS = { loading: 'grass', success: 'emerald', error: 'tnt', offline: 'compass' };
  const el = h('dialog', { id: 'screen' });
  document.body.append(el);
  let kind = null;
  // Escape closes any of them but a loading screen, and does nothing else.
  el.addEventListener('cancel', e => { e.preventDefault(); if (kind !== 'loading') close(); });
  function close(only) {
    if (only && only !== kind) return;
    kind = null;
    el.close();
  }
  function show(what, title, { text, actions = [] } = {}) {
    // A loading screen is drawn again at every step: whoever was on its button stays there.
    const onButton = el.open && document.activeElement !== el && el.contains(document.activeElement);
    kind = what;
    el.className = what;
    el.setAttribute('aria-label', title);
    const head = h('h2', { role: what === 'loading' ? 'status' : 'alert' }, title);
    el.replaceChildren(h('div', { className: 'scr' }, UI.icon(ICONS[what]), head,
      text ? h('p', {}, text) : '',
      what === 'loading' ? h('div', { className: 'bar', 'aria-hidden': 'true' }, h('i', {})) : '',
      actions.length ? h('div', { className: 'row' }, actions.map(([label, fn], i) =>
        h('button', { type: 'button', className: i ? '' : 'primary', onclick: () => { close(); fn?.(); } }, label))) : ''));
    if (!el.open) el.showModal();
    UI.toast.stay();
    if (what !== 'loading' || onButton) el.querySelector('button')?.focus();
  }
  // Two frames, so the screen is painted before slow work takes over the page.
  const painted = () => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
  UI.screen = Object.assign(show, { close, painted, kind: () => kind });

  const broke = e => {
    const text = UI.said(real(e, location.origin) || '');
    if (text) show('error', UI.t('screens.something_went_wrong'), { text, actions: [[UI.t('screens.reload'), () => location.reload()], [UI.t('screens.keep_going')]] });
  };
  addEventListener('error', broke);
  addEventListener('unhandledrejection', broke);
  // Editing happens on this computer, so losing the internet stops nothing.
  addEventListener('offline', () => { if (kind !== 'loading') show('offline', UI.t('screens.connection_lost'), { actions: [[UI.t('screens.keep_editing')]] }); });
  addEventListener('online', () => { if (kind === 'offline') { close(); UI.toast(UI.t('screens.back_online'), 'ok'); } });
})();
