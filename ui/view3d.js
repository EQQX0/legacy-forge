// A small 3D view of a building on a 2D canvas: only faces that touch air are drawn, far to near.
(() => {
  const UI = globalThis.PSE.ui, { h } = UI;
  const FACES = [
    { n: [0, 1, 0], c: [[0, 1, 0], [1, 1, 0], [1, 1, 1], [0, 1, 1]], light: 1.12 },
    { n: [0, -1, 0], c: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], light: .5 },
    { n: [1, 0, 0], c: [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]], light: .82 },
    { n: [-1, 0, 0], c: [[0, 0, 0], [0, 1, 0], [0, 1, 1], [0, 0, 1]], light: .82 },
    { n: [0, 0, 1], c: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], light: .66 },
    { n: [0, 0, -1], c: [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0]], light: .66 },
  ];
  const MAX = 90000;
  const rgb = {};
  const color = (id, data) => (rgb[id + ':' + data] ||= (() => {
    const B = globalThis.PSE.blockInfo;
    const hex = (B.colorOf ? B.colorOf(id, data) : B.colors[id]) || '#9a8f7f';
    return hex.replace(/^#(.)(.)(.)$/, '#$1$1$2$2$3$3').match(/[0-9a-f]{2}/gi).map(x => parseInt(x, 16));
  })());
  UI.view3d = () => {
    const cv = h('canvas', { className: 'b3-canvas', width: 720, height: 460, tabIndex: 0, role: 'img', 'aria-label': '3D view of the building. Drag or use the arrow keys to turn it.' });
    const note = h('p', { className: 'dim' });
    const layer = h('input', { type: 'range', min: 1, max: 1, value: 1 }), layerText = h('span', {});
    let s = null, faces = [], yaw = .7, pitch = .55, zoom = 1, queued = false;
    function build() {
      faces = [];
      const top = +layer.value;
      layerText.textContent = s ? `Layers shown: ${top} of ${s.h}` : '';
      if (!s) return;
      const solid = (x, y, z) => x >= 0 && y >= 0 && z >= 0 && x < s.w && y < top && z < s.l && s.blocks[(y * s.l + z) * s.w + x] > 0;
      for (let y = 0; y < top && faces.length <= MAX; y++) for (let z = 0; z < s.l; z++) for (let x = 0; x < s.w; x++) {
        if (!solid(x, y, z)) continue;
        const o = (y * s.l + z) * s.w + x;
        for (const f of FACES) if (!solid(x + f.n[0], y + f.n[1], z + f.n[2])) faces.push({ x, y, z, f, rgb: color(s.blocks[o], s.data[o]), d: 0 });
      }
      note.textContent = faces.length > MAX ? 'This build is too big to draw all at once. Lower the layers to see inside it.' : 'Drag to turn. Scroll to zoom.';
      if (faces.length > MAX) faces.length = MAX;
    }
    function draw() {
      queued = false;
      const g = cv.getContext('2d');
      g.clearRect(0, 0, cv.width, cv.height);
      if (!s) return;
      const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
      const k = zoom * .8 * Math.min(cv.width, cv.height) / Math.hypot(s.w, s.h, s.l);
      const mid = [s.w / 2, s.h / 2, s.l / 2];
      const eye = [-sy * cp, sp, cy * cp];
      const seen = faces.filter(q => q.f.n[0] * eye[0] + q.f.n[1] * eye[1] + q.f.n[2] * eye[2] > .001);
      for (const q of seen) q.d = (q.x + .5 + q.f.n[0] / 2) * eye[0] + (q.y + .5 + q.f.n[1] / 2) * eye[1] + (q.z + .5 + q.f.n[2] / 2) * eye[2];
      seen.sort((a, b) => a.d - b.d);
      for (const q of seen) {
        g.beginPath();
        for (const c of q.f.c) {
          const x = q.x + c[0] - mid[0], y = q.y + c[1] - mid[1], z = q.z + c[2] - mid[2];
          const rx = x * cy + z * sy, rz = -x * sy + z * cy;
          g.lineTo(cv.width / 2 + rx * k, cv.height / 2 - (y * cp - rz * sp) * k);
        }
        g.closePath();
        const [r, gg, b] = q.rgb, m = q.f.light;
        g.fillStyle = g.strokeStyle = `rgb(${r * m | 0},${gg * m | 0},${b * m | 0})`;
        g.fill(); g.stroke();
      }
    }
    const paint = () => { if (!queued) { queued = true; requestAnimationFrame(draw); } };
    let drag = null;
    cv.onpointerdown = e => { cv.setPointerCapture(e.pointerId); drag = [e.clientX, e.clientY]; };
    cv.onpointermove = e => {
      if (!drag) return;
      yaw += (e.clientX - drag[0]) * .01; pitch = Math.max(-1.5, Math.min(1.5, pitch + (e.clientY - drag[1]) * .01));
      drag = [e.clientX, e.clientY]; paint();
    };
    cv.onpointerup = cv.onpointercancel = () => { drag = null; };
    cv.onkeydown = e => {
      const step = { ArrowLeft: [-.2, 0], ArrowRight: [.2, 0], ArrowUp: [0, -.15], ArrowDown: [0, .15] }[e.key];
      if (!step) return;
      e.preventDefault(); yaw += step[0]; pitch = Math.max(-1.5, Math.min(1.5, pitch + step[1])); paint();
    };
    cv.addEventListener('wheel', e => { e.preventDefault(); zoom = Math.max(.3, Math.min(6, zoom * (e.deltaY < 0 ? 1.15 : 1 / 1.15))); paint(); }, { passive: false });
    layer.oninput = () => { build(); paint(); };
    const el = h('div', { className: 'b3' }, cv, h('label', { className: 'b3-layer' }, layerText, layer), note);
    return { el, set(model) { s = model; if (s) { layer.max = s.h; layer.value = s.h; } el.hidden = !s; build(); paint(); } };
  };
})();
