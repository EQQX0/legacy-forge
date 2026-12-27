// Converts a world from any version to any other. With a save open, that save can be either end too.
(() => {
  const PSE = globalThis.PSE, UI = PSE.ui, { h } = UI, W = PSE.world;
  const S = UI.state;
  const A = PSE.anyworld;
  const KINDS = () => [{ id: 'ps4', name: 'PS4' }, { id: 'java', name: UI.t('convert.java_edition') }, ...['bedrock', 'ps3', 'wiiu', 'switch', 'vita'].map(id => ({ id, name: A.NAMES[id] }))];
  // Which PS4 game the new save is for. A game the site has no keystone for needs one of its saves.
  const GAMES = () => [{ id: 'CUSA00265', name: UI.t('convert.europe_asia') }, { id: 'CUSA00744', name: UI.t('convert.americas') }, { id: 'other', name: UI.t('gui.other') }];
  const THIS = () => ({ id: 'save', name: UI.t('convert.this_save') });
  // Java is one choice under To, with its version beside it. picked.to holds the version's own id.
  const JAVA = () => [['java', UI.t('convert.1_12_and_newer')], ['java11', '1.11'], ['java10', '1.10'], ['java9', '1.9'], ['java8', '1.8'], ['java7', '1.7']].map(([id, name]) => ({ id, name }));
  // What was picked and read while the page is open. src is from PSE.anyworld.open.
  const picked = { src: null, shell: null, game: 'CUSA00265', guide: false, note: '', from: 'java', to: null, unknown: null };
  let busy = false;

  // The world says itself which version it is, so From follows it.
  function base(src) {
    if (!src.shell) throw new Error('That save has no sce_sys files. Decrypt both parts again with include_sce_sys set to True.');
    picked.shell = src.shell; picked.game = 'other';
  }
  // Between two worlds of the same console there is nothing to convert.
  const turn = () => { if (picked.from === picked.to && picked.from !== 'java') Object.assign(picked, { to: picked.from === 'ps4' ? 'java' : 'ps4', auto: false }); };
  // part: it was picked as the PS4 save to build on.
  async function read(get, part = false) {
    try {
      const src = await get(), was = picked.src;
      // Beside a Java world, with the choice of a save to build on in view, a PS4 save is that one, also when it was dropped.
      if (src.kind === 'ps4' && (part || (was && was.kind !== 'ps4' && picked.to === 'ps4' && picked.game === 'other'))) { base(src); return UI.render(); }
      if (part) throw new Error('That is not a decrypted PS4 save.');
      if (src.kind !== 'ps4' && was?.shell && picked.to === 'ps4') base(was);
      picked.src = src;
      picked.from = src.kind;
      turn();
      picked.unknown = null;
      picked.note = src;
      UI.toast(UI.t('gui.world_opened'), 'ok');
    } catch (e) { if (!part && !picked.src) picked.note = ''; UI.toast(UI.said(e) || UI.t('convert.that_could_not_be_read'), 'bad'); }
    UI.render();
  }
  // Every file under a dropped folder, each with its path, as the folder picker would have listed them.
  async function filesIn(entry, out = []) {
    if (entry.isFile) {
      const f = await new Promise((ok, no) => entry.file(ok, no));
      f.relativePath = entry.fullPath.slice(1);
      out.push(f);
    } else {
      const reader = entry.createReader();
      // A reader hands a folder over in batches, and an empty one ends it.
      for (;;) {
        const batch = await new Promise((ok, no) => reader.readEntries(ok, no));
        if (!batch.length) break;
        for (const child of batch) await filesIn(child, out);
      }
    }
    return out;
  }
  UI.filesIn = filesIn;
  // The file window cannot offer folders and files at once, so a folder comes in by being dropped.
  async function take(data) {
    // Both have to be read before the first await: the browser empties the drop after that.
    const file = data.files[0], entries = [...data.items].map(i => i.webkitGetAsEntry?.()).filter(Boolean), entry = entries[0];
    if (busy || document.querySelector('dialog[open]') || !file) return;
    // A Wii U and a Switch keep one world in more than one file.
    if (data.files.length > 1 && entries.length === data.files.length && entries.some(e => /^\d{12}/.test(e.name))) return read(async () => { const all = []; for (const e of entries) await filesIn(e, all); return A.openFiles(PSE.javaworld.fromFiles(all)); });
    if (data.files.length > 1) return UI.toast(UI.t('gui.drop_one_world_at_a_time'), 'bad');
    return entry?.isDirectory ? read(async () => A.openFiles(PSE.javaworld.fromFiles(await filesIn(entry)))) : read(() => A.open(file));
  }
  const mine = () => A.openSession(S.session.archive, S.blocks.world);
  // Someone who plays alone has no name, and a Java server knows people by a long id.
  const label = p => (/^[0-9a-f]{8}-?[0-9a-f]{4}/.test(p.name) ? UI.t('convert.player_n', p.name.slice(0, 8)) : p.name);
  const carriedText = (p, kind) => (p.name === 'Player' ? UI.t(`convert.player_${kind}`) : UI.t(`convert.named_${kind}`, label(p)));
  async function run() {
    const { from, to } = picked, arch = S.session?.archive;
    if (to === 'save' && !await UI.confirm(UI.t('convert.replace_this_world'), UI.t('convert.every_block_mob_and_item_frame'), UI.t('convert.convert'))) return;
    let stop = false;
    const show = text => UI.screen('loading', UI.t('convert.converting'), { text, actions: [[UI.t('gui.cancel'), () => { stop = true; }]] });
    const opts = { cancelled: () => stop, onProgress: (n, total, t) => show(UI.tn('gui.n_files', total, n) + (t ? UI.t('gui.comma') + UI.said(t) : '')), onWrite: (n, total) => show(UI.t('convert.writing', n, total)) };
    const names = m => UI.list([...m.keys()].map(UI.thing), 8);
    const count = (key, n) => n && UI.tn('convert.' + key, n);
    const outside = o => (o?.below || o?.above) && UI.t(o.below && o.above ? 'convert.land_below_above' : o.below ? 'convert.land_below' : 'convert.land_above') + (o.boxes ? ' ' + UI.tn('convert.land_chests', o.boxes) : '');
    let src = null;
    // One sentence for each thing there is to say.
    const summary = r => [count('sum_chunks', r.chunks) || UI.tn('convert.sum_chunks', 0), count('sum_damaged', src?.world?.damaged?.size || src?.damaged), count('sum_bare', src?.bare), count('sum_maps', r.maps), count('sum_mobs', r.mobs), count('sum_frames', r.crowded),
      r.left && UI.t('convert.land_too_far'), outside(r.outside), count('sum_unknown', r.unknown.size), r.lost?.size && UI.t('convert.items_left', names(r.lost)), r.strays?.size && UI.t('convert.mobs_left', names(r.strays)),
      r.carried && carriedText(r.carried, r.carried.chests ? 'in_chests' : 'came_along'), count('sum_others', r.others)].filter(Boolean).join(' ');
    busy = true;
    try {
      show(UI.t('convert.reading_the_world'));
      await UI.screen.painted();
      if (from === 'save' && !S.blocks) throw new Error('This save has no map to convert.');
      src = from === 'save' ? mine() : picked.src;
      let r;
      if (to === 'save') {
        const L = W.readLevel(arch.get('level.dat'));
        r = await A.into(src, { size: L.XZSize || 54, hell: L.HellScale || 3 }, { ...opts, archive: arch });
        show(UI.t('convert.building_the_map'));
        await UI.screen.painted();
        const top = await PSE.layers.over(S.blocks, r.files);
        // Always a step of its own, also when the settings come out the same: undoing it brings the old blocks back.
        const loot = UI.loot().get();
        S.session.edit(PSE.layers.LABEL, a => A.arrive(a, r), null, () => false);
        UI.loot().put(loot);
        UI.showBlocks(top);
        await UI.keepNow();
        UI.screen('success', UI.t('convert.world_converted'), { text: summary(r), actions: [[UI.t('gui.ok')]] });
      } else {
        r = await A.convert(src, to, { ...opts, shell: to !== 'ps4' || src.kind === 'ps4' ? null : picked.game === 'other' ? picked.shell : PSE.ps4save.blank(picked.game) });
        UI.download(r.bytes, r.name);
        UI.screen('success', UI.t('convert.world_ready', r.title), to === 'ps4'
          ? { text: `${PSE.lang.file(r.name)}. ${summary(r)} ${r.saves ? UI.t('convert.steps_txt_in_the_zip_says') : UI.t('convert.encrypt_it_over_one_of_your')}`, actions: [[UI.t('gui.ok')], ['HTOS Discord', () => open('https://discord.com/invite/htos', '_blank', 'noopener,noreferrer')]] }
          : { text: `${PSE.lang.file(r.name)}. ${summary(r)}`, actions: [[UI.t('gui.ok')]] });
      }
      picked.unknown = [...r.unknown].sort((a, b) => b[1] - a[1]); picked.lost = [...r.lost].sort((a, b) => b[1] - a[1]);
    } catch (e) {
      if (e.cancelled) UI.screen.close(); else UI.screen('error', UI.t('convert.the_conversion_did_not_work'), { text: UI.said(e), actions: [[UI.t('gui.ok')]] });
    }
    busy = false;
    UI.render();
  }
  // From a Java world on a PC to a save on the PS4, all the way.
  function guide(other) {
    const code = t => h('code', {}, t);
    const part = (title, start, steps) => [h('h3', {}, title), h('ol', { start }, steps.map(s => h('li', {}, s)))];
    const box = h('details', { className: 'guide tojava', open: picked.guide }, h('summary', {}, UI.t('convert.how_to_put_a_java_world')),
      h('p', {}, UI.t('convert.you_need_a_pc_a_usb')),
      part(UI.t('convert.convert_the_world'), 1, [
        UI.parts('convert.guide_open_saves', code('%appdata%\\.minecraft\\saves')),
        UI.t('convert.close_the_world_in_minecraft_then'),
        other ? UI.t('convert.add_one_decrypted_save_from_your') : UI.t('convert.pick_the_ps4_game_you_own'),
        UI.t('convert.press_convert_and_unzip_what_you'),
      ]),
      part(UI.t('convert.make_the_0_save'), 5, [
        UI.parts('gui.guide_start_thread', h('a', { href: 'https://discord.com/invite/htos', target: '_blank', rel: 'noopener noreferrer' }, 'HTOS Discord')),
        UI.parts('convert.guide_createsave', code('/createsave'), code('Steps.txt')),
        UI.parts('convert.guide_reply_files', code('sce_sys'), 1),
        UI.parts('convert.guide_reply_files', code('files'), 1),
      ]),
      part(UI.t('convert.make_the_1_save'), 9, [
        UI.parts('convert.guide_createsave_again', code('/createsave')),
        UI.parts('convert.guide_reply_files', code('sce_sys'), 2),
        UI.parts('convert.guide_upload', code('files')),
      ]),
      part(UI.t('convert.copy_it_to_your_ps4'), 12, [
        UI.t('convert.unzip_both_saves_from_the_bot'),
        UI.t('convert.on_the_ps4_open_settings_application'),
        UI.t('convert.choose_copy_to_system_storage_then'),
      ]),
      h('p', {}, UI.parts('convert.guide_codes', code('CUSA00265'), code('CUSA00744'), code('Steps.txt'))));
    box.ontoggle = () => { picked.guide = box.open; };
    return box;
  }
  function page() {
    const file = h('input', { type: 'file', hidden: true, onchange: () => { if (file.files[0]) read(() => A.open(file.files[0])); } });
    const part = h('input', { type: 'file', hidden: true, onchange: () => { if (part.files[0]) read(() => A.open(part.files[0]), true); } });
    // The world of the tour is thrown away afterwards, so nothing is put into it.
    const alone = !S.session || S.practice, kinds = alone ? KINDS() : [THIS(), ...KINDS()];
    if (alone && picked.from === 'save') picked.from = 'java';
    if (alone && picked.to === 'save') picked.to = null;
    // Until something else is chosen it follows whether a save is open, which after a refresh comes a moment later.
    if (!picked.to || picked.auto) Object.assign(picked, { auto: true, to: alone ? 'ps4' : 'save' });
    const java = !!A.JAVA[picked.to];
    const from = UI.select(kinds, picked.from), to = UI.select(kinds, java ? 'java' : picked.to);
    const version = java && UI.select(JAVA(), picked.to);
    from.onchange = () => { Object.assign(picked, { from: from.value, note: '', src: null, unknown: null }); turn(); UI.render(); };
    to.onchange = () => { picked.auto = false; picked.to = to.value; UI.render(); };
    if (version) version.onchange = () => { picked.to = version.value; UI.render(); };
    // Java to Java changes the version. Any other version to itself would change nothing.
    const own = picked.from === 'save', ready = own ? S.blocks : picked.src, same = !java && picked.from === picked.to;
    const fresh = picked.to === 'ps4' && !own && picked.from !== 'ps4';
    const game = fresh && UI.select(GAMES(), picked.game), other = fresh && picked.game === 'other';
    if (game) game.onchange = () => { picked.game = game.value; UI.render(); };
    const listed = (title, list) => (list?.length ? h('details', {}, h('summary', {}, `${title} (${list.length})`), h('ul', {}, list.slice(0, 60).map(([n, c]) => h('li', {}, `${UI.thing(n)}: ${UI.num(c)}`)))) : '');
    const odd = picked.unknown && [listed(UI.t('convert.blocks_with_no_match'), picked.unknown), listed(UI.t('convert.items_left_out'), picked.lost)];
    const hasFiles = e => [...(e.dataTransfer?.types || [])].includes('Files');
    const drop = {
      ondragover: e => { if (hasFiles(e)) { e.preventDefault(); e.currentTarget.classList.add('over'); } },
      ondragleave: e => { if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.classList.remove('over'); },
      ondrop: e => { if (hasFiles(e)) { e.preventDefault(); e.currentTarget.classList.remove('over'); take(e.dataTransfer); } },
    };
    return h('div', drop, alone ? h('a', { className: 'btn back', href: '#start' }, UI.t('gui.back')) : '', h('h1', {}, UI.t('gui.convert_a_world')),
      h('div', { className: 'card convert' },
        h('div', { className: 'row' }, UI.field(UI.t('gui.from'), from), UI.field(UI.t('gui.to'), to), version ? UI.field(UI.t('convert.version'), version) : '', game ? UI.field(UI.t('convert.ps4_game'), game) : ''),
        own ? '' : h('div', { className: 'row' }, h('button', { type: 'button', disabled: busy, onclick: () => file.click() }, UI.t('gui.choose_or_drop_world')),
          other ? h('button', { type: 'button', disabled: busy, onclick: () => part.click() }, UI.t('convert.choose_or_drop_ps4_save')) : ''),
        !own && ready ? h('p', {}, picked.note ? `${picked.note.name || UI.t('gui.unnamed_world')}: ${picked.note.kind === 'java' && picked.note.version ? 'Java ' + picked.note.version : A.NAMES[picked.note.kind]}` : '') : '',
        other && picked.shell ? h('p', {}, UI.t('convert.ps4_save', picked.shell.name, picked.shell.title)) : '',
        h('div', { className: 'row' }, h('button', { type: 'button', className: 'primary', disabled: busy || !ready || same || (other && !picked.shell), onclick: run }, UI.t('convert.convert'))),
        odd || '', file, part), fresh && picked.from === 'java' ? guide(other) : '');
  }
  const { export: exporting, ...rest } = UI.pages;
  UI.pages = { ...rest, convert: [null, page], export: exporting };
})();
