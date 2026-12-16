// A building in 3D for the Buildings page: the same textured renderer as the map, with a slider that takes layers off the top to see inside.
(() => {
  const PSE = globalThis.PSE, UI = PSE.ui, { h } = UI;
  UI.view3d = () => {
    const holder = h('div', {}), label = h('span', {});
    const layer = h('input', { type: 'range', min: 1, max: 1, value: 1 });
    let s = null, timer = 0;
    function draw() {
      const n = +layer.value;
      label.textContent = `Layers shown: ${n} of ${s.h}`;
      holder.replaceChildren(UI.world3d(PSE.schematic.asWorld(s, n), 0, [s.w / 2, 1 + s.h / 3, s.l / 2],
        { slot: 'building', owner: s, key: n, dist: Math.max(30, Math.max(s.w, s.h, s.l) * 1.9) }));
    }
    layer.oninput = () => {
      label.textContent = `Layers shown: ${layer.value} of ${s.h}`;
      clearTimeout(timer); timer = setTimeout(draw, 200);
    };
    const el = h('div', { className: 'b3' }, holder, h('label', { className: 'b3-layer' }, label, layer), h('p', { className: 'dim' }, 'Lower the layers to see inside.'));
    return { el, set(model) {
      clearTimeout(timer);
      s = model; el.hidden = !s;
      if (!s) return holder.replaceChildren();
      layer.max = s.h; layer.value = s.h; draw();
    } };
  };
})();
