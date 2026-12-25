// The Loadouts page: change the kits and make new ones. They are handed out from the item picker and the villager trades.
(() => {
  const PSE = globalThis.PSE, UI = PSE.ui, { h } = UI, K = PSE.villagerkits;
  // The kit that is open, kept while the page is drawn again.
  let open = null;

  function page() {
    const kits = K.list(), kit = kits.find(k => k.id === open) || kits[0];
    const keep = (changes, label) => {
      if (K.save(kit.id, { ...kit, ...changes })) UI.toast(label, 'ok'); else UI.toast(UI.t('gui.your_browser_would_not_save_it'), 'bad');
      UI.render();
    };

    const list = h('div', { className: 'list' }, kits.map(k => h('button', { type: 'button', ...(k === kit ? { 'aria-current': 'true' } : {}), onclick: () => { open = k.id; UI.render(); } },
      h('span', { className: 'who' }, UI.kitName(k)), UI.icon(k.icon.id, k.icon.damage))));
    const add = () => {
      const id = K.add(UI.t('loadouts.new_kit'));
      if (!id) return UI.toast(UI.t('gui.your_browser_would_not_save_it'), 'bad');
      open = id;
      UI.render();
      const name = document.querySelector('.lo-name');
      name?.focus(); name?.select();
      UI.toast(UI.t('loadouts.kit_added'), 'ok');
    };
    const name = h('input', { value: UI.kitName(kit), maxLength: 40, className: 'lo-name' });
    name.onchange = () => setTimeout(() => { if (name.value.trim()) return keep({ name: name.value.trim() }, UI.t('loadouts.name_saved')); name.value = UI.kitName(kit); UI.toast(UI.t('pages.type_a_name_first'), 'bad'); });
    // Off is a chest.
    const box = h('input', { type: 'checkbox', role: 'switch', checked: kit.box, disabled: !kit.canBox });
    // The page is drawn again, so the focus goes back to where it was.
    const comes = (kept, focus) => {
      if (kept) UI.toast(UI.t('loadouts.comes_in', UI.kitName(kit), UI.itemName(K.container(K.list().find(k => k.id === kit.id)))), 'ok'); else UI.toast(UI.t('gui.your_browser_would_not_save_it'), 'bad');
      UI.render();
      document.querySelector(focus)?.focus();
    };
    box.onchange = () => comes(K.setBox(kit.id, box.checked), '.lo .check input');
    const boxName = c => UI.itemName(`minecraft:${c}_shulker_box`);
    const color = c => {
      const pick = h('input', { type: 'radio', name: 'lo-color', checked: c === kit.color, 'aria-label': boxName(c), onchange: () => comes(K.setColor(kit.id, c), '.lo-colors input:checked') });
      const el = h('label', {}, pick, UI.icon(`minecraft:${c}_shulker_box`));
      UI.nameTip(el, boxName(c));
      return el;
    };
    const colors = kit.box ? h('div', { className: 'lo-colors', role: 'radiogroup', 'aria-label': UI.nm('Shulker box') }, K.COLORS.map(color)) : null;
    const drop = async () => {
      const [title, text, yes] = kit.ready ? [UI.t('loadouts.put_back_question', PSE.lang.own(kit.id)), UI.t('loadouts.your_changes_to_this_kit_are'), UI.t('loadouts.put_it_back')] : [UI.t('gui.delete_question', UI.kitName(kit)), UI.t('loadouts.this_cannot_be_undone_chests_and'), UI.t('loadouts.delete_kit')];
      if (!await UI.confirm(title, text, yes)) return;
      if (!K.remove(kit.id)) return UI.toast(UI.t('gui.your_browser_would_not_save_it'), 'bad');
      UI.toast(kit.ready ? UI.t('loadouts.is_back', PSE.lang.own(kit.id)) : UI.t('gui.deleted', UI.kitName(kit)), 'ok');
      UI.render();
    };

    return h('div', {},
      h('h1', {}, UI.t('nav.loadouts')),
      h('div', { className: 'split' },
        h('div', {}, list, h('button', { type: 'button', onclick: add }, UI.t('loadouts.new_kit'))),
        h('div', { className: 'card lo' },
          UI.field(UI.t('gui.name'), name),
          h('label', { className: 'check' }, box, UI.icon('minecraft:' + K.container(kit)), UI.nm('Shulker box')),
          colors,
          UI.inventory(kit.items, (items, label) => keep({ items }, label), { slots: 27 }),
          !kit.ready || kit.changed ? h('div', { className: 'row' }, h('button', { type: 'button', className: 'danger', onclick: drop }, kit.ready ? UI.t('loadouts.put_back_the_ready_kit') : UI.t('loadouts.delete_kit'))) : null)));
  }
  const { players, loot, ...rest } = UI.pages;
  UI.pages = { players, loot, loadouts: ['nav.loadouts', page], ...rest };
})();
