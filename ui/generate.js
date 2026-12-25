// How far new chunks may be made.
(() => {
  const PSE = globalThis.PSE, UI = PSE.ui, S = UI.state;
  // How many chunks across the world is, when new chunks may be made in it: a Superflat world whose ground is known. Otherwise 0.
  UI.reach = () => {
    const world = S.blocks?.world;
    if (!world?.count(0) || !S.session) return 0;
    const L = PSE.world.readLevel(S.session.archive.get('level.dat'));
    return L.generatorName === 'flat' && L.XZSize && world.superflat() ? L.XZSize : 0;
  };
})();
