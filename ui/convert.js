// Converts a world between versions and consoles: from a Java world, a console save or the open save, to the open save or a file for another console.
(() => {
  const PSE = globalThis.PSE, UI = PSE.ui, { h } = UI, W = PSE.world;
  const S = UI.state;
  const FROM = [{ id: 'java', name: 'Java Edition' }, { id: 'bedrock', name: 'Bedrock (.mcworld)' }, { id: 'console', name: 'Console save: PS3, Wii U, Switch, PS4' }, { id: 'ps4', name: 'PS4 (this save)' }];
  // Java is one choice under To, with its version beside it. picked.to holds the version's own id.
  const JAVA = [['java', '1.12 and newer'], ['java11', '1.11'], ['java10', '1.10'], ['java9', '1.9'], ['java8', '1.8'], ['java7', '1.7']].map(([id, name]) => ({ id, name }));
  const TO = [{ id: 'ps4', name: 'PS4 (this save)' }, { id: 'java', name: 'Java Edition' }, { id: 'bedrock', name: 'Bedrock (.mcworld)' }, ...Object.entries(PSE.consolewrite.TARGETS).map(([id, t]) => ({ id, name: t.name + ' (file)' }))];
  // What was picked and read while the page is open.
  const picked = { world: null, note: '', from: 'java', to: null, console: null, unknown: null };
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
  async function readZip(file) {
    try { await read(await PSE.javaworld.fromZip(file)); } catch (e) { UI.toast(e.message); }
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
    const folder = !!entry?.isDirectory;
    if (picked.from === 'console') return folder ? UI.toast('A console save is one file, not a folder.') : readConsole(file);
    if (/\.mcworld$/i.test(file.name)) picked.from = 'bedrock';
    else if (picked.from === 'ps4') picked.from = 'java';
    if (!folder) return readZip(file);
    try { await read(PSE.javaworld.fromFiles(await filesIn(entry))); } catch (e) { UI.toast(e.message || 'That folder could not be read.'); }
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
    const zip = h('input', { type: 'file', hidden: true, accept: '.zip,.mcworld,application/zip', onchange: () => readZip(zip.files[0]) });
    const file = h('input', { type: 'file', hidden: true, onchange: () => readConsole(file.files[0]) });
    // Without an open save there is no PS4 world to read or replace, and a console file needs a console save to start from.
    const alone = !S.session, froms = alone ? FROM.filter(f => f.id !== 'ps4') : FROM;
    if (alone && picked.from === 'ps4') picked.from = 'java';
    const tos = alone ? TO.filter(t => picked.from === 'console' || !PSE.consolewrite.TARGETS[t.id]).map(t => (t.id === 'ps4' ? { id: 'ps4', name: 'PS4 (your save)' } : t)) : TO;
    // Going to PS4 writes into a save, so with none open the button asks for one. The world already picked stays picked.
    const needsSave = alone && picked.to === 'ps4';
    const save = h('input', { type: 'file', hidden: true, accept: '.zip,application/zip', onchange: () => UI.load(save.files) });
    picked.to ||= alone ? 'java' : 'ps4';
    const java = JAVA.some(v => v.id === picked.to), shown = java ? 'java' : picked.to;
    if (!tos.some(t => t.id === shown)) picked.to = 'java';
    const from = UI.select(froms, picked.from), to = UI.select(tos, java ? 'java' : picked.to);
    const version = java && UI.select(JAVA, picked.to);
    from.onchange = () => { picked.from = from.value; picked.note = ''; picked.world = null; UI.render(); };
    to.onchange = () => { picked.to = to.value; UI.render(); };
    if (version) version.onchange = () => { picked.to = version.value; UI.render(); };
    const ready = picked.from === 'console' ? picked.console : picked.from === 'ps4' ? S.blocks : picked.world, same = picked.from === picked.to && (picked.from === 'ps4' || picked.from === 'bedrock');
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
        picked.from === 'java' || picked.from === 'bedrock' ? h('div', { className: 'row' },
          h('button', { type: 'button', disabled: busy, onclick: () => zip.click() }, 'Choose or drop world'))
          : picked.from === 'console' ? h('div', { className: 'row' }, h('button', { type: 'button', disabled: busy, onclick: () => file.click() }, 'Choose save file')) : '',
        picked.from !== 'ps4' && ready && h('p', {}, picked.note),
        h('div', { className: 'row' }, needsSave ? h('button', { type: 'button', className: 'primary', disabled: busy, onclick: () => save.click() }, 'Open my PS4 save')
          : h('button', { type: 'button', className: 'primary', disabled: busy || !ready || same, onclick: run }, 'Convert')),
        odd || '', zip, file, save));
  }
  const { export: exporting, ...rest } = UI.pages;
  UI.pages = { ...rest, convert: [null, page], export: exporting };
})();
