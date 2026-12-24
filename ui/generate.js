// The World page's picture of which chunks exist, and how far new chunks may be made.
(() => {
  const PSE = globalThis.PSE, UI = PSE.ui, { h } = UI, S = UI.state;
  const COLORS = { there: '#888888', made: '#22C55E', missing: '#333333' };

  // One square per chunk of a world "width" chunks across.
  function chunkMap(world, width) {
    const k = Math.max(2, Math.floor(640 / width)), lo = -Math.floor(width / 2);
    const cv = h('canvas', { className: 'gen-map', width: width * k, height: width * k, role: 'img', 'aria-label': UI.t('generate.which_chunks_the_world_has_seen') });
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
  const legend = () => h('ul', { className: 'gen-key' }, [['there', UI.t('generate.existing')], ['made', UI.t('generate.generated')], ['missing', UI.t('generate.missing')]].map(([key, name]) =>
    h('li', {}, h('i', { style: `background:${COLORS[key]}` }), name)));

  // How many chunks across the world is, when new chunks may be made in it: a Superflat world whose ground is known. Otherwise 0.
  UI.reach = () => {
    const world = S.blocks?.world;
    if (!world?.count(0) || !S.session) return 0;
    const L = PSE.world.readLevel(S.session.archive.get('level.dat'));
    return L.generatorName === 'flat' && L.XZSize && world.superflat() ? L.XZSize : 0;
  };

  // The World page: which chunks the save has, which this site made, and which are still missing.
  UI.chunkCard = L => {
    const world = S.blocks?.world;
    if (!world?.count(0) || !L.XZSize) return null;
    return h('div', { className: 'card gen-card' }, h('h2', {}, UI.t('generate.chunks')), chunkMap(world, L.XZSize).el, legend());
  };
})();
