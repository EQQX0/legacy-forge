// Converts a world between versions and consoles: from a Java world, a console save or the open save, to the open save or a file for another console.
(() => {
  const PSE = globalThis.PSE, UI = PSE.ui, { h } = UI, W = PSE.world;
  const S = UI.state;
  const FROM = [{ id: 'java', name: 'Java Edition (any version)' }, { id: 'bedrock', name: 'Bedrock (.mcworld)' }, { id: 'console', name: 'Console save: PS3, Wii U, Switch, PS4' }, { id: 'ps4', name: 'PS4 (this save)' }];
  const TO = [{ id: 'ps4', name: 'PS4 (this save)' }, { id: 'java', name: 'Java Edition 1.12 and newer (zip)' }, { id: 'java11', name: 'Java Edition 1.11 (zip)' }, { id: 'java10', name: 'Java Edition 1.10 (zip)' }, { id: 'java9', name: 'Java Edition 1.9 (zip)' }, { id: 'java8', name: 'Java Edition 1.8 (zip)' }, { id: 'java7', name: 'Java Edition 1.7 (zip)' }, { id: 'bedrock', name: 'Bedrock (.mcworld)' }, ...Object.entries(PSE.consolewrite.TARGETS).map(([id, t]) => ({ id, name: t.name + ' (file)' }))];
  // What was picked and read while the page is open.
  const picked = { world: null, note: '', from: 'java', to: 'ps4', console: null, unknown: null };
  let busy = false;

  async function read(source) {
    try {
      picked.world = await (picked.from === 'bedrock' ? PSE.bedrockworld.open(source) : PSE.javaworld.open(source));
      const w = picked.world;
      picked.note = `${w.name || 'Unnamed world'}: ${w.version ? (w.format === 'bedrock' ? w.version : 'Java ' + w.version) : w.dataVersion ? 'data version ' + w.dataVersion : w.format}, ${[...w.dims.keys()].length} dimension${w.dims.size === 1 ? '' : 's'}`;
    } catch (e) { picked.world = null; picked.note = ''; UI.toast(e.message); }
    UI.render();
  }
  async function readConsole(file) {
    try {
      picked.console = await PSE.consolesave.open(new Uint8Array(await file.arrayBuffer()));
      picked.note = `${picked.console.platform} save, ${[...picked.console.files.keys()].filter(n => /\.mcr$/.test(n)).length} region files`;
    } catch (e) { picked.console = null; picked.note = ''; UI.toast(e.message); }
    UI.render();
  }
  const group = list => ({ 0: list.filter(c => c.dim === 0), '-1': list.filter(c => c.dim === -1), 1: list.filter(c => c.dim === 1) });
  async function run() {
    // With no save open there is no level file to read: the size and the spawn come from the converted world.
    const arch = S.session?.archive, L = arch ? W.readLevel(arch.get('level.dat')) : { LevelName: picked.world?.name }, { from, to } = picked, toSave = to === 'ps4';
    if (toSave && !await UI.confirm('Replace this world?', 'Every block in this save is replaced. Players and settings stay. Keep a copy of your save first.', 'Convert')) return;
    let stop = false;
    const show = text => UI.screen('loading', 'Converting', { text, actions: [['Cancel', () => { stop = true; }]] });
    const opts = { size: L.XZSize || 54, hellScale: L.HellScale || 3, cancelled: () => stop, keepRaw: !toSave, onProgress: (n, total, t) => show(`${n} / ${total} files${t ? ', ' + t : ''}`) };
    busy = true;
    try {
      show('Reading the world');
      await UI.screen.painted();
      let r = null, chunks, files;
      if (from === 'java' || from === 'bedrock') r = await PSE.javaconvert.convert(picked.world, opts);
      else if (from === 'console') r = await PSE.consolesave.convert(picked.console, opts);
      if (r && !r.chunks) { UI.screen.close(); busy = false; return UI.toast('That world had no chunks inside this save’s size'); }
      if (toSave) {
        show('Building the map');
        await UI.screen.painted();
        const world = await PSE.terrain.open(r.files.map(f => ({ name: f.name, bytes: f.bytes })), { replace: true, blank: S.blocks?.world.names() });
        UI.drop3d();
        S.blocks = { world, pictures: {} };
        Object.assign(S.map, { dim: 0, sel: null, view: null, box: null });
        S.session.edit('Converted a world', a => a.set('level.dat', r.spawn ? W.setLevel(a.get('level.dat'), { SpawnX: r.spawn[0], SpawnY: r.spawn[1], SpawnZ: r.spawn[2] }) : a.get('level.dat')));
        const odd = [...r.unknown].sort((a, b) => b[1] - a[1]);
        picked.unknown = odd;
        UI.screen('success', 'World converted', { text: `${r.chunks} chunks.${odd.length ? ` ${odd.length} kinds of block have no match and became stone.` : ''}`, actions: [['OK']] });
      } else {
        if (from === 'ps4') {
          if (!S.blocks) throw new Error('This save has no map to convert.');
          chunks = group(S.blocks.world.rawChunks());
          files = new Map(arch.names().map(n => [n, arch.get(n)]));
        } else {
          chunks = r.raws;
          files = from === 'console' ? picked.console.files : new Map(arch ? arch.names().map(n => [n, arch.get(n)]) : []);
        }
        const at = () => (arch ? [L.SpawnX | 0, L.SpawnY | 0, L.SpawnZ | 0] : r?.spawn || [0, 64, 0]);
        show('Writing the save');
        await UI.screen.painted();
        const progress = (n, total) => show(`${n} / ${total} region files`);
        if (to === 'bedrock') {
          const spawn = at(), list = await PSE.bedrockwrite.build({ chunks, spawn, name: L.LevelName || 'World', onProgress: (n, total) => show(`${n} / ${total} chunks`) });
          UI.download(PSE.zip.make(list), 'My-bedrock-world.mcworld');
          UI.screen('success', 'Bedrock world ready', { text: 'My-bedrock-world.mcworld', actions: [['OK']] });
        } else if (to === 'java' || to === 'java11' || to === 'java10' || to === 'java9' || to === 'java8' || to === 'java7') {
          const version = { java: '1.12', java11: '1.11', java10: '1.10', java9: '1.9', java8: '1.8', java7: '1.7' }[to], file = version === '1.12' ? 'My-java-world.zip' : `My-java-${version}-world.zip`;
          const spawn = at(), list = await PSE.javawrite.build({ chunks, spawn, name: L.LevelName || 'World', version, onProgress: progress });
          UI.download(PSE.zip.make(list), file);
          UI.screen('success', 'Java world ready', { text: file, actions: [['OK']] });
        } else {
          const out = await PSE.consolewrite.build(to, { chunks, files, onProgress: progress });
          UI.download(out.bytes, out.name);
          UI.screen('success', `${out.platform} save ready`, { text: out.name, actions: [['OK']] });
        }
      }
    } catch (e) {
      if (e.cancelled) UI.screen.close(); else UI.screen('error', 'The conversion did not work', { text: e.message, actions: [['OK']] });
    }
    busy = false;
    UI.render();
  }
  function page() {
    const folder = h('input', { type: 'file', hidden: true, webkitdirectory: true, onchange: () => read(PSE.javaworld.fromFiles(folder.files)) });
    const zip = h('input', { type: 'file', hidden: true, accept: '.zip,.mcworld,application/zip', onchange: async () => { try { await read(await PSE.javaworld.fromZip(zip.files[0])); } catch (e) { UI.toast(e.message); } } });
    const file = h('input', { type: 'file', hidden: true, onchange: () => readConsole(file.files[0]) });
    // Without an open save there is no PS4 world to read or replace, and a console file needs a console save to start from.
    const alone = !S.session, froms = alone ? FROM.filter(f => f.id !== 'ps4') : FROM;
    if (alone && picked.from === 'ps4') picked.from = 'java';
    const tos = alone ? TO.filter(t => t.id !== 'ps4' && (picked.from === 'console' || !PSE.consolewrite.TARGETS[t.id])) : TO;
    if (alone && !tos.some(t => t.id === picked.to)) picked.to = 'java11';
    const from = UI.select(froms, picked.from), to = UI.select(tos, picked.to);
    from.onchange = () => { picked.from = from.value; picked.note = ''; picked.world = null; UI.render(); };
    to.onchange = () => { picked.to = to.value; UI.render(); };
    const ready = picked.from === 'console' ? picked.console : picked.from === 'ps4' ? S.blocks : picked.world, same = picked.from === picked.to && picked.from !== 'console';
    const odd = picked.unknown?.length && h('details', {}, h('summary', {}, `Blocks with no match (${picked.unknown.length})`),
      h('ul', {}, picked.unknown.slice(0, 60).map(([n, c]) => h('li', {}, `${n} (${c})`))));
    return h('div', {}, alone ? h('a', { className: 'btn back', href: '#start' }, 'Back') : '', h('h1', {}, 'Convert a world'),
      h('div', { className: 'card convert' },
        h('div', { className: 'row' }, UI.field('From', from), UI.field('To', to)),
        picked.from === 'java' || picked.from === 'bedrock' ? h('div', { className: 'row pair' },
          h('button', { type: 'button', disabled: busy, onclick: () => folder.click() }, 'Choose world folder'),
          h('button', { type: 'button', disabled: busy, onclick: () => zip.click() }, picked.from === 'bedrock' ? 'Choose .mcworld' : 'Choose world .zip'))
          : picked.from === 'console' ? h('div', { className: 'row' }, h('button', { type: 'button', disabled: busy, onclick: () => file.click() }, 'Choose save file')) : '',
        picked.from !== 'ps4' && ready && h('p', {}, picked.note),
        h('div', { className: 'row' }, h('button', { type: 'button', className: 'primary', disabled: busy || !ready || same, onclick: run }, 'Convert')),
        odd || '', folder, zip, file));
  }
  const { export: exporting, ...rest } = UI.pages;
  UI.pages = { ...rest, convert: [null, page], export: exporting };
})();
