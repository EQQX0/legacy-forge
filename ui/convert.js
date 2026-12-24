// Converts a world between PS4 and Java. With a save open, that save can be either end too.
(() => {
  const PSE = globalThis.PSE, UI = PSE.ui, { h } = UI, W = PSE.world;
  const S = UI.state;
  const A = PSE.anyworld;
  const KINDS = [{ id: 'ps4', name: 'PS4' }, { id: 'java', name: 'Java Edition' }];
  // Bedrock, PS3, Wii U and Switch convert too (src/anyworld.js), but stay hidden until tried in the real games. Add them to KINDS to show them.
  // Which PS4 game the new save is for. A game the site has no keystone for needs one of its saves.
  const GAMES = [{ id: 'CUSA00265', name: 'Europe, Asia' }, { id: 'CUSA00744', name: 'Americas' }, { id: 'other', name: 'Other' }];
  const THIS = { id: 'save', name: 'This save' };
  // Java is one choice under To, with its version beside it. picked.to holds the version's own id.
  const JAVA = [['java', '1.12 and newer'], ['java11', '1.11'], ['java10', '1.10'], ['java9', '1.9'], ['java8', '1.8'], ['java7', '1.7']].map(([id, name]) => ({ id, name }));
  // What was picked and read while the page is open. src is from PSE.anyworld.open.
  const picked = { src: null, shell: null, game: 'CUSA00265', guide: false, note: '', from: 'java', to: null, unknown: null };
  let busy = false;

  // The world says itself which version it is, so From follows it.
  function base(src) {
    if (!src.shell) throw new Error('That save has no sce_sys files. Decrypt both parts again with include_sce_sys set to True.');
    picked.shell = src.shell; picked.game = 'other';
  }
  // Between two PS4 saves there is nothing to convert.
  const turn = () => { if (picked.from === 'ps4' && picked.to === 'ps4') Object.assign(picked, { to: 'java', auto: false }); };
  // part: it was picked as the PS4 save to build on.
  async function read(get, part = false) {
    try {
      const src = await get(), was = picked.src;
      if (!KINDS.some(k => k.id === src.kind)) throw new Error('Only PS4 and Java worlds work for now.');
      // Beside a Java world, with the choice of a save to build on in view, a PS4 save is that one, also when it was dropped.
      if (src.kind === 'ps4' && (part || (was && was.kind !== 'ps4' && picked.to === 'ps4' && picked.game === 'other'))) { base(src); return UI.render(); }
      if (part) throw new Error('That is not a decrypted PS4 save.');
      if (src.kind !== 'ps4' && was?.shell && picked.to === 'ps4') base(was);
      picked.src = src;
      picked.from = src.kind;
      turn();
      picked.unknown = null;
      picked.note = `${src.name || 'Unnamed world'}: ${src.kind === 'java' && src.version ? 'Java ' + src.version : A.NAMES[src.kind]}`;
      UI.toast('World opened', 'ok');
    } catch (e) { if (!part && !picked.src) picked.note = ''; UI.toast(e.message || 'That could not be read.', 'bad'); }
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
    const file = data.files[0], entry = data.items[0]?.webkitGetAsEntry?.();
    if (busy || document.querySelector('dialog[open]') || !file) return;
    if (data.files.length > 1) return UI.toast('Drop one world at a time.', 'bad');
    return entry?.isDirectory ? read(async () => A.openFiles(PSE.javaworld.fromFiles(await filesIn(entry)))) : read(() => A.open(file));
  }
  const mine = () => A.openSession(S.session.archive, S.blocks.world);
  // Someone who plays alone has no name, and a Java server knows people by a long id.
  const label = p => (/^[0-9a-f]{8}-?[0-9a-f]{4}/.test(p.name) ? 'Player ' + p.name.slice(0, 8) : p.name);
  const called = p => (p.name === 'Player' ? 'The player’s' : label(p) + '’s');
  async function run() {
    const { from, to } = picked, arch = S.session?.archive;
    if (to === 'save' && !await UI.confirm('Replace this world?', 'Every block, mob and item frame in this save is replaced. Players keep their items and move to the new spawn, where items brought along wait in chests. Keep a copy of your save first.', 'Convert')) return;
    let stop = false;
    const show = text => UI.screen('loading', 'Converting', { text, actions: [['Cancel', () => { stop = true; }]] });
    const opts = { cancelled: () => stop, onProgress: (n, total, t) => show(`${n} / ${total} files${t ? ', ' + t : ''}`), onWrite: (n, total) => show(`Writing ${n} / ${total}`) };
    const names = m => { const l = [...m.keys()].map(n => n.replace(/_/g, ' ')); return l.slice(0, 8).join(', ') + (l.length > 8 ? ` and ${l.length - 8} more` : ''); };
    const outside = o => (o?.below || o?.above ? ` Land ${[o.below && 'under Y 0', o.above && 'over Y 255'].filter(Boolean).join(' and ')} was left out${o.boxes ? `, with ${o.boxes} chest${o.boxes === 1 ? ' or barrel' : 's or barrels'} in it` : ''}.` : '');
    let src = null;
    const broken = () => { const n = src?.world?.damaged?.size || src?.damaged; return n ? ` ${n} chunk${n === 1 ? '' : 's'} could not be read and ${n === 1 ? 'was' : 'were'} left out.` : ''; };
    const bare = () => (src?.bare ? ` The chests and signs of ${src.bare} chunk${src.bare === 1 ? '' : 's'} could not be read.` : '');
    const summary = r => `${r.chunks} chunk${r.chunks === 1 ? '' : 's'}.${broken()}${bare()}${r.maps ? ` ${r.maps} map picture${r.maps === 1 ? '' : 's'}.` : ''}${r.mobs ? ` ${r.mobs} mob${r.mobs === 1 ? '' : 's'}.` : ''}${r.crowded ? ` ${r.crowded} item frame${r.crowded === 1 ? '' : 's'} had no room.` : ''}${r.left ? ' Land too far from the spawn was left out.' : ''}${outside(r.outside)}${r.unknown.size ? ` ${r.unknown.size} kind${r.unknown.size === 1 ? '' : 's'} of block had no match and became stone or nothing.` : ''}${r.lost?.size ? ` Items left out: ${names(r.lost)}.` : ''}${r.strays?.size ? ` Mobs left out: ${names(r.strays)}.` : ''}`;
    const carried = r => `${r.carried ? r.carried.chests ? ` ${called(r.carried)} items are in chests at the spawn.` : ` ${called(r.carried)} items came along.` : ''}${r.others ? ` ${r.others} other player${r.others === 1 ? '’s' : 's’'} items were left out.` : ''}`;
    busy = true;
    try {
      show('Reading the world');
      await UI.screen.painted();
      if (from === 'save' && !S.blocks) throw new Error('This save has no map to convert.');
      src = from === 'save' ? mine() : picked.src;
      let r;
      if (to === 'save') {
        const L = W.readLevel(arch.get('level.dat'));
        r = await A.into(src, { size: L.XZSize || 54, hell: L.HellScale || 3 }, { ...opts, archive: arch });
        show('Building the map');
        await UI.screen.painted();
        const top = await PSE.layers.over(S.blocks, r.files);
        // Always a step of its own, also when the settings come out the same: undoing it brings the old blocks back.
        const loot = UI.loot().get();
        S.session.edit(PSE.layers.LABEL, a => A.arrive(a, r), null, () => false);
        UI.loot().put(loot);
        UI.showBlocks(top);
        await UI.keepNow();
        UI.screen('success', 'World converted', { text: summary(r) + carried(r), actions: [['OK']] });
      } else {
        r = await A.convert(src, to, { ...opts, shell: to !== 'ps4' || src.kind === 'ps4' ? null : picked.game === 'other' ? picked.shell : PSE.ps4save.blank(picked.game) });
        UI.download(r.bytes, r.name);
        UI.screen('success', `${r.title} world ready`, to === 'ps4'
          ? { text: `${r.name}. ${summary(r)}${carried(r)} ${r.saves ? 'Steps.txt in the zip says what to send the HTOS bot. The .1 files are too many for Discord, so send those as a Google Drive link.' : 'Encrypt it over one of your PS4 saves with the HTOS bot.'}`, actions: [['OK'], ['HTOS Discord', () => open('https://discord.com/invite/htos', '_blank', 'noopener,noreferrer')]] }
          : { text: `${r.name}. ${summary(r)}${carried(r)}`, actions: [['OK']] });
      }
      picked.unknown = [...r.unknown].sort((a, b) => b[1] - a[1]); picked.lost = [...r.lost].sort((a, b) => b[1] - a[1]);
    } catch (e) {
      if (e.cancelled) UI.screen.close(); else UI.screen('error', 'The conversion did not work', { text: e.message, actions: [['OK']] });
    }
    busy = false;
    UI.render();
  }
  // From a Java world on a PC to a save on the PS4, all the way.
  function guide(other) {
    const code = t => h('code', {}, t), folder = n => ['the ', code(n), ' folder'];
    const part = (title, start, steps) => [h('h3', {}, title), h('ol', { start }, steps.map(s => h('li', {}, s)))];
    const box = h('details', { className: 'guide tojava', open: picked.guide }, h('summary', {}, 'How to put a Java world on your PS4'),
      h('p', {}, 'You need a PC, a USB stick (exFAT or FAT32), Discord, Google Drive and Minecraft: PlayStation 4 Edition.'),
      part('Convert the world', 1, [
        ['Press Windows + R, type ', code('%appdata%\\.minecraft\\saves'), ' and press Enter.'],
        'Close the world in Minecraft, then drop its folder here.',
        other ? 'Add one decrypted save from your own PS4 game. Decrypt its .0 and .1 with the HTOS bot, with include_sce_sys set to True.' : 'Pick the PS4 game you own. The wrong one will not show up on your PS4.',
        'Press Convert and unzip what you get.',
      ]),
      part('Make the .0 save', 5, [
        ['Open the ', h('a', { href: 'https://discord.com/invite/htos', target: '_blank', rel: 'noopener noreferrer' }, 'HTOS Discord'), ' and start a thread with the bot.'],
        ['Run ', code('/createsave'), '. Copy the savename and savesize_mb from ', code('Steps.txt'), ', and add your PSN name.'],
        ['Reply with the files in ', ...folder('sce_sys'), ' in the folder that starts with 1.'],
        ['Reply with the files in ', ...folder('files'), ' in the folder that starts with 1.'],
      ]),
      part('Make the .1 save', 9, [
        ['Run ', code('/createsave'), ' again with the second savename and size.'],
        ['Reply with the files in ', ...folder('sce_sys'), ' in the folder that starts with 2.'],
        ['Upload ', ...folder('files'), ' in the folder that starts with 2 to Google Drive, share it with anyone who has the link, and reply with the link.'],
      ]),
      part('Copy it to your PS4', 12, [
        'Unzip both saves from the bot onto the USB stick, so they share one PS4 folder.',
        'On the PS4, open Settings > Application Saved Data Management > Saved Data on USB Storage Device.',
        'Choose Copy to System Storage, then Minecraft. Copy both saves.',
      ]),
      h('p', {}, 'Save names start with the code of your game: ', code('CUSA00265'), ' in Europe and Asia, ', code('CUSA00744'), ' in the Americas. Use the names in ', code('Steps.txt'), ' as they are.'));
    box.ontoggle = () => { picked.guide = box.open; };
    return box;
  }
  function page() {
    const file = h('input', { type: 'file', hidden: true, onchange: () => { if (file.files[0]) read(() => A.open(file.files[0])); } });
    const part = h('input', { type: 'file', hidden: true, onchange: () => { if (part.files[0]) read(() => A.open(part.files[0]), true); } });
    // The world of the tour is thrown away afterwards, so nothing is put into it.
    const alone = !S.session || S.practice, kinds = alone ? KINDS : [THIS, ...KINDS];
    if (alone && picked.from === 'save') picked.from = 'java';
    if (alone && picked.to === 'save') picked.to = null;
    // Until something else is chosen it follows whether a save is open, which after a refresh comes a moment later.
    if (!picked.to || picked.auto) Object.assign(picked, { auto: true, to: alone ? 'ps4' : 'save' });
    const java = !!A.JAVA[picked.to];
    const from = UI.select(kinds, picked.from), to = UI.select(kinds, java ? 'java' : picked.to);
    const version = java && UI.select(JAVA, picked.to);
    from.onchange = () => { Object.assign(picked, { from: from.value, note: '', src: null, unknown: null }); turn(); UI.render(); };
    to.onchange = () => { picked.auto = false; picked.to = to.value; UI.render(); };
    if (version) version.onchange = () => { picked.to = version.value; UI.render(); };
    // Java to Java changes the version. Any other version to itself would change nothing.
    const own = picked.from === 'save', ready = own ? S.blocks : picked.src, same = !java && picked.from === picked.to;
    const fresh = picked.to === 'ps4' && !own && picked.from !== 'ps4';
    const game = fresh && UI.select(GAMES, picked.game), other = fresh && picked.game === 'other';
    if (game) game.onchange = () => { picked.game = game.value; UI.render(); };
    const listed = (title, list) => (list?.length ? h('details', {}, h('summary', {}, `${title} (${list.length})`), h('ul', {}, list.slice(0, 60).map(([n, c]) => h('li', {}, `${n.replace(/_/g, ' ')}: ${c.toLocaleString('en')}`)))) : '');
    const odd = picked.unknown && [listed('Blocks with no match', picked.unknown), listed('Items left out', picked.lost)];
    const hasFiles = e => [...(e.dataTransfer?.types || [])].includes('Files');
    const drop = {
      ondragover: e => { if (hasFiles(e)) { e.preventDefault(); e.currentTarget.classList.add('over'); } },
      ondragleave: e => { if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.classList.remove('over'); },
      ondrop: e => { if (hasFiles(e)) { e.preventDefault(); e.currentTarget.classList.remove('over'); take(e.dataTransfer); } },
    };
    return h('div', drop, alone ? h('a', { className: 'btn back', href: '#start' }, 'Back') : '', h('h1', {}, 'Convert a world'),
      h('div', { className: 'card convert' },
        h('div', { className: 'row' }, UI.field('From', from), UI.field('To', to), version ? UI.field('Version', version) : '', game ? UI.field('PS4 game', game) : ''),
        own ? '' : h('div', { className: 'row' }, h('button', { type: 'button', disabled: busy, onclick: () => file.click() }, 'Choose or drop world'),
          other ? h('button', { type: 'button', disabled: busy, onclick: () => part.click() }, 'Choose or drop PS4 save') : ''),
        !own && ready ? h('p', {}, picked.note) : '',
        other && picked.shell ? h('p', {}, `PS4 save: ${picked.shell.name} (${picked.shell.title})`) : '',
        h('div', { className: 'row' }, h('button', { type: 'button', className: 'primary', disabled: busy || !ready || same || (other && !picked.shell), onclick: run }, 'Convert')),
        odd || '', file, part), fresh ? guide(other) : '');
  }
  const { export: exporting, ...rest } = UI.pages;
  UI.pages = { ...rest, convert: [null, page], export: exporting };
})();
