// Converts a world from any version to any other. With a save open, that save can be either end too.
(() => {
  const PSE = globalThis.PSE, UI = PSE.ui, { h } = UI, W = PSE.world;
  const S = UI.state;
  const A = PSE.anyworld;
  const KINDS = [{ id: 'ps4', name: 'PS4' }, { id: 'java', name: 'Java Edition' }, { id: 'bedrock', name: 'Bedrock' }, { id: 'ps3', name: 'PS3' }, { id: 'wiiu', name: 'Wii U' }, { id: 'switch', name: 'Switch' }];
  const THIS = { id: 'save', name: 'This save' };
  // Java is one choice under To, with its version beside it. picked.to holds the version's own id.
  const JAVA = [['java', '1.12 and newer'], ['java11', '1.11'], ['java10', '1.10'], ['java9', '1.9'], ['java8', '1.8'], ['java7', '1.7']].map(([id, name]) => ({ id, name }));
  // What was picked and read while the page is open. src is from PSE.anyworld.open.
  const picked = { src: null, note: '', from: 'java', to: null, unknown: null, who: undefined };
  let busy = false;

  // The world says itself which version it is, so From follows it.
  async function read(get) {
    try {
      const src = picked.src = await get();
      picked.from = src.kind;
      picked.who = undefined;
      picked.unknown = null;
      picked.note = `${src.name || 'Unnamed world'}: ${src.kind === 'java' && src.version ? 'Java ' + src.version : src.kind === 'bedrock' ? src.version : A.NAMES[src.kind]}`;
    } catch (e) { picked.src = null; picked.note = ''; UI.toast(e.message || 'That could not be read.'); }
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
  // The file window cannot offer folders and files at once, so a folder comes in by being dropped.
  async function take(data) {
    // Both have to be read before the first await: the browser empties the drop after that.
    const file = data.files[0], entry = data.items[0]?.webkitGetAsEntry?.();
    if (busy || document.querySelector('dialog[open]') || !file) return;
    if (data.files.length > 1) return UI.toast('Drop one world at a time.');
    return entry?.isDirectory ? read(async () => A.openFiles(PSE.javaworld.fromFiles(await filesIn(entry)))) : read(() => A.open(file));
  }
  const mine = () => {
    let host = null;
    try { host = localStorage.getItem('legacy-forge-host'); } catch { /* no name was kept */ }
    return A.openSession(S.session.archive, S.blocks.world, host);
  };
  // Someone who plays alone has no name, and a Java server knows people by a long id.
  const label = p => (/^[0-9a-f]{8}-?[0-9a-f]{4}/.test(p.name) ? 'Player ' + p.name.slice(0, 8) : p.name);
  const called = p => (p.name === 'Player' ? 'The player’s' : label(p) + '’s');
  async function run() {
    const { from, to } = picked, arch = S.session?.archive;
    if (to === 'save' && !await UI.confirm('Replace this world?', 'Every block in this save is replaced. Players and settings stay, and items brought along go in chests at the spawn. Keep a copy of your save first.', 'Convert')) return;
    let stop = false;
    const show = text => UI.screen('loading', 'Converting', { text, actions: [['Cancel', () => { stop = true; }]] });
    const opts = { who: picked.who, cancelled: () => stop, onProgress: (n, total, t) => show(`${n} / ${total} files${t ? ', ' + t : ''}`), onWrite: (n, total) => show(`Writing ${n} / ${total}`) };
    const summary = r => `${r.chunks} chunk${r.chunks === 1 ? '' : 's'}.${r.maps ? ` ${r.maps} map picture${r.maps === 1 ? '' : 's'}.` : ''}${r.crowded ? ` ${r.crowded} item frame${r.crowded === 1 ? '' : 's'} had no room.` : ''}${r.left ? ' Land too far from the spawn was left out.' : ''}${r.unknown.size ? ` ${r.unknown.size} kinds of block have no match and became stone.` : ''}${r.lost?.size ? ` Items this version does not have were left out: ${[...r.lost.keys()].map(n => n.replace(/_/g, ' ')).join(', ')}.` : ''}`;
    const carried = r => `${r.carried ? r.carried.chests ? ` ${called(r.carried)} items are in chests at the spawn.` : ` ${called(r.carried)} items came along.` : ''}${r.others ? ` ${r.others} other player${r.others === 1 ? '’s' : 's’'} items were left out.` : ''}`;
    busy = true;
    try {
      show('Reading the world');
      await UI.screen.painted();
      if (from === 'save' && !S.blocks) throw new Error('This save has no map to convert.');
      const src = from === 'save' ? mine() : picked.src;
      let r;
      if (to === 'save') {
        const L = W.readLevel(arch.get('level.dat'));
        r = await A.into(src, { size: L.XZSize || 54, hell: L.HellScale || 3 }, opts);
        show('Building the map');
        await UI.screen.painted();
        const world = await PSE.terrain.open(r.files, { replace: true, blank: S.blocks?.world.names() });
        UI.drop3d();
        S.blocks = { world, pictures: {} };
        Object.assign(S.map, { dim: 0, sel: null, view: null, box: null });
        S.session.edit('Converted a world', a => a.set('level.dat', W.setLevel(a.get('level.dat'), { SpawnX: r.spawn[0], SpawnY: r.spawn[1], SpawnZ: r.spawn[2] })));
        UI.screen('success', 'World converted', { text: summary(r) + carried(r), actions: [['OK']] });
      } else {
        r = await A.convert(src, to, opts);
        UI.download(r.bytes, r.name);
        UI.screen('success', `${r.title} world ready`, to === 'ps4'
          ? { text: `${r.name}. ${summary(r)}${carried(r)} Encrypt it over one of your PS4 saves with the HTOS bot.`, actions: [['OK'], ['HTOS Discord', () => open('https://discord.com/invite/htos', '_blank', 'noopener,noreferrer')]] }
          : { text: `${r.name}. ${summary(r)}${carried(r)}`, actions: [['OK']] });
      }
      picked.unknown = [...r.unknown].sort((a, b) => b[1] - a[1]);
    } catch (e) {
      if (e.cancelled) UI.screen.close(); else UI.screen('error', 'The conversion did not work', { text: e.message, actions: [['OK']] });
    }
    busy = false;
    UI.render();
  }
  function page() {
    const file = h('input', { type: 'file', hidden: true, onchange: () => { if (file.files[0]) read(() => A.open(file.files[0])); } });
    const alone = !S.session, kinds = alone ? KINDS : [THIS, ...KINDS];
    if (alone && picked.from === 'save') picked.from = 'java';
    if (alone && picked.to === 'save') picked.to = null;
    picked.to ||= alone ? 'ps4' : 'save';
    const java = !!A.JAVA[picked.to];
    const from = UI.select(kinds, picked.from), to = UI.select(kinds, java ? 'java' : picked.to);
    const version = java && UI.select(JAVA, picked.to);
    from.onchange = () => { Object.assign(picked, { from: from.value, note: '', src: null, unknown: null, who: undefined }); UI.render(); };
    to.onchange = () => { picked.to = to.value; UI.render(); };
    if (version) version.onchange = () => { picked.to = version.value; UI.render(); };
    // Java to Java changes the version. Any other version to itself would change nothing.
    const own = picked.from === 'save', ready = own ? S.blocks : picked.src, same = !java && picked.from === picked.to;
    // Whose items to take. One name in, one name out: a world from elsewhere has no accounts to match the rest to.
    const people = ready && !same ? A.people(own ? mine() : ready) : [], first = people.find(p => p.main);
    const who = people.length && UI.select([...people.map(p => ({ id: p.name, name: label(p) })), { id: '', name: 'No one' }], picked.who === undefined ? first?.name || '' : picked.who || '');
    if (who) who.onchange = () => { picked.who = who.value || null; };
    const odd = picked.unknown?.length && h('details', {}, h('summary', {}, `Blocks with no match (${picked.unknown.length})`),
      h('ul', {}, picked.unknown.slice(0, 60).map(([n, c]) => h('li', {}, `${n} (${c})`))));
    const hasFiles = e => [...(e.dataTransfer?.types || [])].includes('Files');
    const drop = {
      ondragover: e => { if (hasFiles(e)) { e.preventDefault(); e.currentTarget.classList.add('over'); } },
      ondragleave: e => { if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.classList.remove('over'); },
      ondrop: e => { if (hasFiles(e)) { e.preventDefault(); e.currentTarget.classList.remove('over'); take(e.dataTransfer); } },
    };
    return h('div', drop, alone ? h('a', { className: 'btn back', href: '#start' }, 'Back') : '', h('h1', {}, 'Convert a world'),
      h('div', { className: 'card convert' },
        h('div', { className: 'row' }, UI.field('From', from), UI.field('To', to), version ? UI.field('Version', version) : ''),
        own ? '' : h('div', { className: 'row' }, h('button', { type: 'button', disabled: busy, onclick: () => file.click() }, 'Choose or drop world')),
        !own && ready ? h('p', {}, picked.note) : '',
        who ? h('div', { className: 'row' }, UI.field('Player items', who)) : '',
        h('div', { className: 'row' }, h('button', { type: 'button', className: 'primary', disabled: busy || !ready || same, onclick: run }, 'Convert')),
        odd || '', file));
  }
  const { export: exporting, ...rest } = UI.pages;
  UI.pages = { ...rest, convert: [null, page], export: exporting };
})();
