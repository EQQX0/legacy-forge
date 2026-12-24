// The Loadouts page: change the kits and make new ones. They are handed out from the item picker and the villager trades.
(() => {
  const PSE = globalThis.PSE, UI = PSE.ui, { h } = UI, K = PSE.villagerkits;
  // The kit that is open, kept while the page is drawn again.
  let open = null;

  function page() {
    const kits = K.list(), kit = kits.find(k => k.id === open) || kits[0];
    const keep = (changes, label) => {
      if (K.save(kit.id, { ...kit, ...changes })) UI.toast(label, 'ok'); else UI.toast('Your browser would not save it', 'bad');
      UI.render();
    };

    const list = h('div', { className: 'list' }, kits.map(k => h('button', { type: 'button', ...(k === kit ? { 'aria-current': 'true' } : {}), onclick: () => { open = k.id; UI.render(); } },
      h('span', { className: 'who' }, k.name), UI.icon(k.icon.id, k.icon.damage))));
    const add = () => {
      const id = K.add('New kit');
      if (!id) return UI.toast('Your browser would not save it', 'bad');
      open = id;
      UI.render();
      const name = document.querySelector('.lo-name');
      name?.focus(); name?.select();
      UI.toast('Kit added', 'ok');
    };
    const name = h('input', { value: kit.name, maxLength: 40, className: 'lo-name' });
    name.onchange = () => setTimeout(() => { if (name.value.trim()) return keep({ name: name.value.trim() }, 'Name saved'); name.value = kit.name; UI.toast('Type a name first', 'bad'); });
    const drop = async () => {
      const [title, text, yes] = kit.ready ? [`Put back ${kit.id}?`, 'Your changes to this kit are lost.', 'Put it back'] : [`Delete ${kit.name}?`, 'This cannot be undone. Chests and trades already in the save stay.', 'Delete kit'];
      if (!await UI.confirm(title, text, yes)) return;
      if (!K.remove(kit.id)) return UI.toast('Your browser would not save it', 'bad');
      UI.toast(kit.ready ? `${kit.id} is back` : `Deleted ${kit.name}`, 'ok');
      UI.render();
    };

    return h('div', {},
      h('h1', {}, 'Loadouts'),
      h('div', { className: 'split' },
        h('div', {}, list, h('button', { type: 'button', onclick: add }, 'New kit')),
        h('div', { className: 'card lo' },
          UI.field('Name', name),
          UI.inventory(kit.items, (items, label) => keep({ items }, label), { slots: 27 }),
          !kit.ready || kit.changed ? h('div', { className: 'row' }, h('button', { type: 'button', className: 'danger', onclick: drop }, kit.ready ? 'Put back the ready kit' : 'Delete kit')) : null)));
  }
  const { players, loot, ...rest } = UI.pages;
  UI.pages = { players, loot, loadouts: ['Loadouts', page], ...rest };
})();
