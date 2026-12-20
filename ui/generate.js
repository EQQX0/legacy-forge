// The World page's "Generate All Chunks": a picture of which chunks exist, and a window that shows them being made.
(() => {
  const PSE = globalThis.PSE, UI = PSE.ui, { h } = UI, S = UI.state;
  const COLORS = { there: '#888888', made: '#22C55E', missing: '#333333' };
  // About what one new flat chunk adds to the save's files.
  const BYTES = 270;
  const num = v => v.toLocaleString('en-US');

  // One square per chunk of a world "width" chunks across. paint() colors a chunk in.
  function chunkMap(world, width) {
    const k = Math.max(2, Math.floor(640 / width)), lo = -Math.floor(width / 2);
    const cv = h('canvas', { className: 'gen-map', width: width * k, height: width * k, role: 'img', 'aria-label': 'Which chunks the world has, seen from above' });
    const g = cv.getContext('2d');
    const paint = (x, z, color) => { g.fillStyle = color; g.fillRect((x - lo) * k, (z - lo) * k, k > 4 ? k - 1 : k, k > 4 ? k - 1 : k); };
    const centre = () => {
      const c = (.5 - lo) * k, r = Math.max(6, k);
      for (const [color, line] of [['#000', 4], ['#fff', 2]]) {
        g.strokeStyle = color; g.lineWidth = line; g.beginPath(); g.moveTo(c - r, c); g.lineTo(c + r, c); g.moveTo(c, c - r); g.lineTo(c, c + r); g.stroke();
      }
    };
    g.fillStyle = COLORS.missing; g.fillRect(0, 0, cv.width, cv.height);
    if (k > 4) for (let x = 0; x < width; x++) for (let z = 0; z < width; z++) { g.strokeStyle = '#888888'; g.lineWidth = .5; g.strokeRect(x * k + .25, z * k + .25, k - 1.5, k - 1.5); }
    for (const [x, z, made] of world.places(0)) paint(x, z, made ? COLORS.made : COLORS.there);
    centre();
    return { el: cv, paint, centre };
  }
  const legend = () => h('ul', { className: 'gen-key' }, [['there', 'Existing'], ['made', 'Generated'], ['missing', 'Missing']].map(([key, name]) =>
    h('li', {}, h('i', { style: `background:${COLORS[key]}` }), name)));

  async function run(world, list, width) {
    let stop = false;
    const map = chunkMap(world, width), bar = h('progress', { max: list.length, value: 0, 'aria-label': 'Chunks generated' });
    const said = h('p', { role: 'status' });
    const tell = (n, state) => { bar.value = n; said.textContent = `${state}: ${num(n)} / ${num(list.length)} (${Math.floor(n / list.length * 100)}%)`; };
    const cancel = h('button', { type: 'button', onclick: () => { stop = true; cancel.disabled = true; } }, 'Cancel');
    const d = h('dialog', {}, h('div', { className: 'dlg' }, h('h2', {}, 'Generating chunks'), map.el, legend(), bar, said, h('div', { className: 'foot' }, cancel)));
    d.oncancel = e => { e.preventDefault(); stop = true; };
    document.body.append(d);
    d.showModal();
    tell(0, 'Generating chunks');
    let done = 0;
    try {
      done = await world.generate(list, {
        cancelled: () => stop,
        onBatch: async (made, total) => {
          for (const k of made) map.paint(k.x, k.z, COLORS.made);
          map.centre();
          tell(total, 'Generating chunks');
          await new Promise(r => setTimeout(r));
        },
      });
      UI.toast(stop ? `Stopped. ${num(done)} chunks were generated and kept.` : `Generated ${num(done)} chunks`);
    } catch (e) { UI.toast('That did not work: ' + e.message); }
    d.close(); d.remove();
    S.blocks.pictures = {};
    UI.render();
  }

  // L is the save's level.dat. Gives nothing when the zip has no blocks to look at.
  UI.chunkCard = L => {
    const world = S.blocks?.world;
    if (!world?.count(0)) return null;
    const sizes = L.XZSize ? PSE.world.sizes.filter(s => s.chunks <= L.XZSize) : [];
    const area = sizes.length ? UI.select(sizes.map(s => ({ id: s.chunks, name: `${s.name} (${s.chunks * 16} × ${s.chunks * 16})` })), UI.genArea && UI.genArea <= L.XZSize ? UI.genArea : L.XZSize) : null;
    if (area) area.onchange = () => { UI.genArea = Number(area.value); UI.render(); };
    const width = area ? Number(area.value) : 0;
    const start = async () => {
      if (L.generatorName !== 'flat') return UI.toast('Only Superflat worlds can be generated, and this one is not.');
      if (!width) return UI.toast('This save does not say how big its world is.');
      if (!world.superflat()) return UI.toast('I cannot tell from this save what its ground is made of, so I will not guess.');
      const list = world.missing(width);
      if (!list.length) return UI.toast('There are no missing chunks in that area');
      const mb = Math.max(1, Math.round(list.length * BYTES / 1e6));
      if (await UI.confirm(`Generate ${num(list.length)} chunks?`, `This adds about ${mb} MB to your save. It has not been tried on a PS4, so keep a copy of your old save.`, 'Generate')) await run(world, list, L.XZSize);
    };
    const map = L.XZSize ? chunkMap(world, L.XZSize) : null;
    return h('div', { className: 'card gen-card' }, h('h2', {}, 'Chunks'), area ? UI.field('Area', area) : null,
      h('button', { type: 'button', className: 'primary', onclick: start }, 'Generate All Chunks'), map?.el, map ? legend() : null);
  };
})();
