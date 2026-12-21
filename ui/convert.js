// Converts a world from another version into the save that is open.
(() => {
  const PSE = globalThis.PSE, UI = PSE.ui, { h } = UI, W = PSE.world;
  const S = UI.state;
  // What was picked and read: { world, source } while the page is open.
  const picked = { world: null, note: '', kind: 'java', console: null };
  let busy = false;

  async function read(source) {
    try {
      picked.world = await PSE.javaworld.open(source);
      const w = picked.world;
      picked.note = `${w.name || 'Unnamed world'}: ${w.version ? 'Java ' + w.version : w.dataVersion ? 'data version ' + w.dataVersion : w.format}, ${[...w.dims.keys()].length} dimension${w.dims.size === 1 ? '' : 's'}`;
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
  async function run() {
    const L = W.readLevel(S.session.archive.get('level.dat')), w = picked.world, cs = picked.console, java = picked.kind === 'java';
    if (!await UI.confirm('Replace this world?', 'Every block in this save is replaced by the Java world. Players and settings stay. Keep a copy of your save first.', 'Convert')) return;
    let stop = false;
    const show = text => UI.screen('loading', 'Converting', { text, actions: [['Cancel', () => { stop = true; }]] });
    busy = true;
    try {
      show('Reading the world');
      await UI.screen.painted();
      const r = await (java ? PSE.javaconvert.convert(w, {
        size: L.XZSize || 54, hellScale: L.HellScale || 3, cancelled: () => stop,
        onProgress: (n, total, t) => show(`${n} / ${total} files, ${t}`),
      }) : PSE.consolesave.convert(cs, {
        size: L.XZSize || 54, hellScale: L.HellScale || 3, cancelled: () => stop,
        onProgress: (n, total, t) => show(`${n} / ${total} files, ${t}`),
      }));
      if (!r.chunks) { UI.screen.close(); return UI.toast('That world had no chunks inside this save’s size'); }
      show('Building the map');
      await UI.screen.painted();
      const world = await PSE.terrain.open(r.files.map(f => ({ name: f.name, bytes: f.bytes })), { replace: true, blank: S.blocks?.world.names() });
      UI.drop3d();
      S.blocks = { world, pictures: {} };
      Object.assign(S.map, { dim: 0, sel: null, view: null, box: null });
      S.session.edit(java ? 'Converted a Java world' : 'Converted a console world', a => { if (r.spawn) a.set('level.dat', W.setLevel(a.get('level.dat'), { SpawnX: r.spawn[0], SpawnY: r.spawn[1], SpawnZ: r.spawn[2] })); else a.set('level.dat', a.get('level.dat')); });
      const odd = [...r.unknown].sort((a, b) => b[1] - a[1]);
      UI.screen('success', 'World converted', { text: `${r.chunks} chunks.${odd.length ? ` ${odd.length} kinds of block have no match and became air.` : ''}`, actions: [['OK']] });
      picked.unknown = odd;
    } catch (e) {
      if (e.cancelled) UI.screen.close(); else UI.screen('error', 'The conversion did not work', { text: e.message, actions: [['OK']] });
    }
    busy = false;
    UI.render();
  }
  function page() {
    const folder = h('input', { type: 'file', hidden: true, webkitdirectory: true, onchange: () => read(PSE.javaworld.fromFiles(folder.files)) });
    const zip = h('input', { type: 'file', hidden: true, accept: '.zip,application/zip', onchange: async () => { try { await read(await PSE.javaworld.fromZip(zip.files[0])); } catch (e) { UI.toast(e.message); } } });
    const from = UI.select([{ id: 'java', name: 'Java Edition (any version)' }, { id: 'console', name: 'Console save: PS3, Wii U, Switch, PS4' }], picked.kind);
    from.onchange = () => { picked.kind = from.value; picked.note = ''; UI.render(); };
    const file = h('input', { type: 'file', hidden: true, onchange: () => readConsole(file.files[0]) });
    const java = picked.kind === 'java', ready = java ? picked.world : picked.console;
    const to = UI.select([{ id: 'ps4', name: 'PS4 Legacy (this save)' }], 'ps4');
    const odd = picked.unknown?.length && h('details', {}, h('summary', {}, `Blocks with no match (${picked.unknown.length})`),
      h('ul', {}, picked.unknown.slice(0, 60).map(([n, c]) => h('li', {}, `${n} (${c})`))));
    return h('div', {}, h('h1', {}, 'Convert a world'),
      h('div', { className: 'card' },
        h('div', { className: 'row' }, UI.field('From', from), UI.field('To', to)),
        java ? h('div', { className: 'row' },
          h('button', { type: 'button', disabled: busy, onclick: () => folder.click() }, 'Choose world folder'),
          h('button', { type: 'button', disabled: busy, onclick: () => zip.click() }, 'Choose world .zip'))
          : h('div', { className: 'row' }, h('button', { type: 'button', disabled: busy, onclick: () => file.click() }, 'Choose save file')),
        ready && h('p', {}, picked.note),
        h('div', { className: 'row' }, h('button', { type: 'button', className: 'primary', disabled: busy || !ready, onclick: run }, 'Convert')),
        odd || '', folder, zip, file));
  }
  const { export: exporting, ...rest } = UI.pages;
  UI.pages = { ...rest, convert: [null, page], export: exporting };
})();
