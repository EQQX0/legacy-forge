// The folders the site put in someone's Google Drive: their links, and the time until they are deleted.
// Google only lets the site in for about an hour after the sign-in, and only while the page is open. A folder whose time is up without that waits for a click.
(() => {
  const PSE = globalThis.PSE, D = PSE.drive, UI = PSE.ui, { h } = UI;
  let store;
  try { store = localStorage; } catch { store = { getItem: () => null, setItem() {} }; }
  const folders = D.list(store), TIMES = [15, 30, 45], CHOICE = 'driveMinutes';
  let minutes = 30, session = null;
  try { const m = store.getItem(CHOICE); if (m === '0' || TIMES.includes(+m)) minutes = +m; } catch { /* the usual time */ }
  // Which sign-in made a folder, so that one Google cannot find is known to be gone and not in another account.
  const madeBy = new Map(), boxes = new Map();
  // deleting: at it now. gone: folders went since this page was opened. later: when to try again after it did not work.
  // elsewhere: those the account that signed in does not have. They wait for the button.
  const elsewhere = new Set();
  let deleting = false, gone = false, later = 0;
  const good = s => s && s.until > Date.now(), keyTo = id => (good(madeBy.get(id)) ? madeBy.get(id) : good(session) ? session : null);
  const until = () => (minutes ? Date.now() + minutes * 60000 : null);
  // Those whose time is not up, which all have the same time.
  const running = () => folders.all().filter(f => f.until == null || f.until > Date.now());

  async function signIn() { return (session = await D.signIn()).token; }
  // What an upload gave goes on the list, with its time.
  function add(links) { for (const l of links) madeBy.set(l.id, session); folders.add(links.map(l => ({ ...l, until: until() }))); later = 0; redraw(); }

  // asked: someone pressed the button, so the sign-in may open.
  async function remove(list, asked) {
    if (deleting || !list.length) return;
    deleting = true; redraw();
    const lost = [];
    let done = 0;
    const off = f => { folders.drop(f.id); madeBy.delete(f.id); };
    try {
      for (const f of list) {
        let key = keyTo(f.id);
        if (!key) { if (!asked) continue; await signIn(); key = session; }
        const found = await D.remove(key.token, f);
        if (!found && madeBy.get(f.id) !== key) lost.push(f); else { off(f); done++; }
      }
      if (lost.length) {
        for (const f of lost) elsewhere.add(f.id);
        // The next press asks for an account again.
        session = null;
        if (asked && await UI.confirm(UI.t('drive.not_found'), UI.t('drive.other_account'), UI.t('drive.take_off_list'))) lost.forEach(off);
      }
      if (done) { gone = true; UI.toast(UI.t('drive.in_the_trash'), 'ok'); }
    } catch (e) {
      // A sign-in Google no longer takes is of no use. Anything else is tried again in a minute.
      if (/sign-in ran out/.test(e.message)) { madeBy.clear(); session = null; }
      if (asked || !later) UI.toast(UI.said(e), 'bad');
      later = Date.now() + 60000;
    } finally { deleting = false; redraw(); }
  }

  const left = () => { const [f] = running(); return !f ? UI.t('drive.time_is_up') : f.until == null ? '' : UI.t('drive.deletes_in', D.clock(f.until - Date.now())); };
  function fill(box) {
    const all = folders.all();
    box.hidden = !all.length;
    if (!all.length) return box.replaceChildren();
    const time = UI.select([...TIMES.map(n => ({ id: n, name: UI.t('drive.minutes', n) })), { id: 0, name: UI.t('drive.never') }], minutes);
    time.onchange = () => {
      minutes = +time.value;
      try { store.setItem(CHOICE, String(minutes)); } catch { /* not kept */ }
      folders.time(until()); redraw();
      UI.toast(minutes ? UI.t('drive.deletes_in', D.clock(minutes * 60000)) : UI.t('drive.stay'), 'ok');
    };
    box.replaceChildren(h('h2', {}, UI.t('drive.folders')), ...all.map(f => h('div', { className: 'row' },
      UI.field(`${f.name} (${f.count})`, h('input', { readOnly: true, value: f.link, onfocus: e => e.target.select() })),
      h('button', { type: 'button', onclick: () => navigator.clipboard.writeText(f.link).then(() => UI.toast(UI.t('pages.link_copied'), 'ok'), () => UI.toast(UI.t('pages.copy_it_by_hand'), 'bad')) }, UI.t('villager.copy')))),
      h('div', { className: 'row drive-foot' }, UI.field(UI.t('drive.delete_after'), time), h('span', { className: 'drive-time', role: 'timer' }, left()),
        h('button', { type: 'button', className: 'danger', disabled: deleting, 'aria-label': UI.t('gui.delete', UI.t('drive.folders')), onclick: () => remove(folders.all(), true) }, UI.t('gui.delete_2'))));
  }
  function redraw() { for (const [b, follow] of boxes) if (b.isConnected) { fill(b); follow?.(); } else boxes.delete(b); }
  // The list for a page. It follows by itself and is hidden while there is nothing on it. follow() is called when something about it changes.
  function box(follow) { const b = h('section', { className: 'drive' }); fill(b); boxes.set(b, follow); return b; }

  setInterval(() => {
    const text = left();
    for (const [b, follow] of boxes) { const s = b.querySelector('.drive-time'); if (s && s.textContent !== text) { s.textContent = text; follow?.(); } }
    if (Date.now() > later) remove(folders.due(Date.now()).filter(f => keyTo(f.id) && !elsewhere.has(f.id)), false);
  }, 1000);
  // Another tab changed the list.
  addEventListener('storage', e => { if (e.key === folders.KEY) redraw(); });
  // up: whether folders are there whose time is not up. again: whether there were any before.
  UI.drive = { signIn, add, box, up: () => deleting || running().length > 0, again: () => gone || folders.all().length > 0 };
})();
