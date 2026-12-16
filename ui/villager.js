(() => {
  const PSE = globalThis.PSE, UI = PSE.ui, { h } = UI, E = PSE.entities, S = UI.state;
  const { edit } = UI.kit2;
  const I = (id, count = 1, ench = []) => ({ id: 'minecraft:' + id, count, damage: 0, name: '', lore: [], unbreakable: false, potion: [], ench: ench.map(([id, lvl]) => ({ id, lvl })) });
  const T = (buy, sell, buy2 = null) => ({ buy, buy2, sell });
  const em = n => I('emerald', n);
  const ready = {
    'Free stuff': [T(I('dirt'), I('diamond', 64)), T(I('dirt'), I('golden_apple', 64)), T(I('dirt'), I('emerald', 64)), T(I('dirt'), I('ender_pearl', 16))],
    'PvP shop': [T(em(10), I('diamond_sword', 1, [[16, 5], [34, 3]])), T(em(8), I('diamond_helmet', 1, [[0, 4]])), T(em(12), I('diamond_chestplate', 1, [[0, 4]])), T(em(10), I('diamond_leggings', 1, [[0, 4]])), T(em(8), I('diamond_boots', 1, [[0, 4]])), T(em(8), I('bow', 1, [[48, 5], [51, 1]]))],
    'Food shop': [T(em(1), I('cooked_beef', 32)), T(em(1), I('bread', 32)), T(em(5), I('golden_apple', 8)), T(em(1), I('cake'))],
    'Builder shop': [T(em(1), I('stone', 64)), T(em(1), I('planks', 64)), T(em(2), I('glass', 64)), T(em(3), I('quartz_block', 64)), T(em(2), I('glowstone', 64))],
    'Modded OP': [T(I('dirt'), I('diamond_sword', 1, [[16, 1000]])), T(I('dirt'), I('diamond_pickaxe', 1, [[32, 100], [35, 100]])), T(I('dirt'), I('bow', 1, [[48, 1000], [51, 1]])), T(I('dirt'), I('diamond_chestplate', 1, [[0, 100], [34, 100]]))],
  };
  const jobs = ['Farmer', 'Librarian', 'Priest', 'Blacksmith', 'Butcher', 'Nitwit'].map((name, id) => ({ id, name }));
  const KEY = 'legacy-forge-villager-loadouts';
  const load = () => { try { const v = JSON.parse(localStorage.getItem(KEY), (_, x) => (x && typeof x.$big === 'string' ? BigInt(x.$big) : x)); return v && typeof v === 'object' ? v : {}; } catch { return {}; } };
  const store = v => { try { localStorage.setItem(KEY, JSON.stringify(v, (_, x) => (typeof x === 'bigint' ? { $big: String(x) } : x))); return true; } catch { return false; } };
  // Trades taken from a loadout are new recipes, so they must not carry another villager's saved recipe.
  const fresh = trades => structuredClone(trades).map(({ raw, ...t }) => t);
  const isVillager = id => /^minecraft:villager(_v2)?$/.test(id);
  function loadouts() {
    const mine = load();
    return [...Object.entries(ready).map(([n, t]) => ({ id: 'r:' + n, name: n, trades: t })), ...Object.entries(mine).map(([n, t]) => ({ id: 'm:' + n, name: n + ' (yours)', trades: t }))];
  }
  let draft = null;
  function editor(d, t) {
    const sig = [d.file, t.key, S.session.changes().length].join('|');
    if (draft?.sig !== sig) draft = { sig, ...structuredClone(t.villager) };
    const box = h('section', { className: 'card vl' });
    const draw = () => {
      const list = loadouts();
      const pick = UI.select([{ id: '', name: 'Choose a loadout...' }, ...list], '');
      pick.onchange = () => { const l = list.find(x => x.id === pick.value); if (l) { draft.trades = fresh(l.trades); draw(); UI.toast(`"${l.name}" loaded. Press Save villager to keep it.`); } };
      const job = UI.select(jobs, draft.profession);
      job.onchange = () => { draft.profession = +job.value; };
      const slot = (tr, k, text) => {
        const it = tr[k];
        return h('button', { type: 'button', className: 'vl-item', onclick: async () => {
          const r = await UI.itemDialog(it, 0);
          if (!r) return;
          if (r.remove) { if (k === 'buy2') tr.buy2 = null; else return UI.toast('A trade needs this item. Remove the whole trade instead.'); } else tr[k] = r;
          draw();
        } }, it ? UI.icon(it.id, it.damage) : null, h('span', {}, h('small', {}, text), it ? `${it.count} × ${UI.plain(it.name || '') || UI.short(it.id)}` : 'Nothing'));
      };
      const name = h('input', { placeholder: 'My shop' });
      const saveLoadout = () => {
        const n = name.value.trim();
        if (!n) return UI.toast('Give the loadout a name first');
        if (!draft.trades.length) return UI.toast('Add at least one trade first');
        if (!store({ ...load(), [n]: fresh(draft.trades) })) return UI.toast('Your browser would not save it');
        UI.toast(`Saved "${n}"`); draw();
      };
      const value = () => ({ profession: draft.profession, trades: structuredClone(draft.trades) });
      const save = () => edit(`Saved ${t.title}`, a => {
        const c = E.read(a.get(d.file));
        E.setVillager(E.list(c)[t.index].ref, value());
        a.set(d.file, E.write(c));
      });
      const all = async () => {
        if (!draft.trades.length) return UI.toast('Add at least one trade first');
        const n = E.list(E.read(S.session.archive.get(d.file))).filter(m => isVillager(m.id)).length;
        if (!await UI.confirm(`Give these trades to all ${n}?`, `Every villager in the ${d.name} will sell exactly this. You can undo it.`, 'Give to all')) return;
        edit(`Gave these trades to ${n} villagers`, a => {
          const c = E.read(a.get(d.file));
          for (const m of E.list(c)) if (isVillager(m.id)) E.setVillager(m.ref, { profession: E.villager(m.ref).profession, trades: fresh(draft.trades) });
          a.set(d.file, E.write(c));
        });
      };
      box.replaceChildren(
        h('h2', {}, `Trades for ${t.title}`),
        h('p', { className: 'note' }, h('span', { className: 'badge' }, 'Not tested on a PS4 yet. '), 'Try one villager first and keep your original files.'),
        h('div', { className: 'row' }, UI.field('Loadout', pick), UI.field('Job', job)),
        h('div', { className: 'vl-trades' }, draft.trades.length ? draft.trades.map(tr => h('div', { className: 'vl-trade' },
          slot(tr, 'buy', 'They pay'), slot(tr, 'buy2', 'And (optional)'), slot(tr, 'sell', 'They get'),
          h('button', { type: 'button', className: 'danger', onclick: () => { draft.trades.splice(draft.trades.indexOf(tr), 1); draw(); } }, 'Remove')))
          : h('p', { className: 'dim' }, 'No trades yet. Choose a loadout or press Add trade.')),
        h('div', { className: 'row' },
          h('button', { type: 'button', onclick: () => { draft.trades.push(T(em(1), I('diamond'))); draw(); } }, 'Add trade'),
          h('button', { type: 'button', className: 'primary', onclick: save }, 'Save villager'),
          h('button', { type: 'button', onclick: all }, 'Give these trades to all villagers')),
        h('div', { className: 'row vl-save' }, UI.field('Keep these trades as your own loadout', name),
          h('button', { type: 'button', onclick: saveLoadout }, 'Save loadout')));
    };
    draw();
    return box;
  }
  UI.villagers = { editor, loadouts, fresh, isVillager };
})();
