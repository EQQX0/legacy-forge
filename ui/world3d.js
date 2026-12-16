// The whole saved world in 3D, drawn with WebGL. Each chunk becomes one mesh of the faces that touch air, built nearest first.
(() => {
  const PSE = globalThis.PSE, UI = PSE.ui, { h } = UI, B = PSE.blockInfo;
  const FACES = [
    { n: [0, 1, 0], c: [[0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]], light: 1 },
    { n: [1, 0, 0], c: [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]], light: .78 },
    { n: [-1, 0, 0], c: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], light: .78 },
    { n: [0, 0, 1], c: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], light: .62 },
    { n: [0, 0, -1], c: [[0, 0, 0], [0, 1, 0], [1, 1, 0], [1, 0, 0]], light: .62 },
    { n: [0, -1, 0], c: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], light: .45 },
  ];
  const rgb = {};
  const color = (id, data) => (rgb[id * 16 + data] ||= (B.colorOf(id, data) || '#9a8f7f').replace(/^#(.)(.)(.)$/, '#$1$1$2$2$3$3').match(/[0-9a-f]{2}/gi).map(x => parseInt(x, 16)));
  function mesh(world, dim, c) {
    let top = 0;
    for (const t of c.tops) if (t > top) top = t;
    const x0 = c.x * 16, z0 = c.z * 16, H = top + 2, s = world.copy(dim, [x0 - 1, 0, z0 - 1], [x0 + 16, H - 1, z0 + 16]);
    const at = (x, y, z) => (y < 0 ? 1 : y >= H ? 0 : s.blocks[(y * 18 + z + 1) * 18 + x + 1]);
    let buf = new ArrayBuffer(12 * 6 * 1024), i16 = new Int16Array(buf), u8 = new Uint8Array(buf), n = 0;
    for (let y = 0; y < H; y++) for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) {
      const id = at(x, y, z);
      if (!id) continue;
      for (const f of FACES) {
        if (at(x + f.n[0], y + f.n[1], z + f.n[2])) continue;
        if ((n + 6) * 12 > buf.byteLength) {
          const bigger = new ArrayBuffer(buf.byteLength * 2);
          new Uint8Array(bigger).set(u8);
          buf = bigger; i16 = new Int16Array(buf); u8 = new Uint8Array(buf);
        }
        const [r, g, b] = color(id, s.data[(y * 18 + z + 1) * 18 + x + 1]);
        for (const k of [0, 1, 2, 0, 2, 3]) {
          const q = f.c[k];
          i16[n * 6] = x0 + x + q[0]; i16[n * 6 + 1] = y + q[1]; i16[n * 6 + 2] = z0 + z + q[2];
          u8[n * 12 + 8] = r * f.light; u8[n * 12 + 9] = g * f.light; u8[n * 12 + 10] = b * f.light; u8[n * 12 + 11] = 255;
          n++;
        }
      }
    }
    return { bytes: u8.subarray(0, n * 12), count: n };
  }
  let live = null;
  UI.world3d = (world, dim, start) => {
    const key = dim + ':' + world.edits();
    if (live && live.world === world && live.key === key) { live.wake(); return live.el; }
    const cam = live && live.world === world && live.dim === dim ? live.cam : { x: start[0], y: start[1], z: start[2], yaw: .7, pitch: .65, dist: 150 };
    live?.drop();
    const cv = h('canvas', { className: 'w3-canvas', tabIndex: 0, role: 'img', 'aria-label': 'Your world in 3D. Drag to turn, right drag or arrow keys to move, scroll to zoom.' });
    const status = h('span', { className: 'dim', role: 'status' });
    const el = h('div', { className: 'w3' }, cv,
      h('div', { className: 'row w3-bar' },
        h('button', { type: 'button', onclick: () => { Object.assign(cam, { x: start[0], y: start[1], z: start[2], yaw: .7, pitch: .65, dist: 150 }); paint(); } }, 'Back to spawn'),
        h('button', { type: 'button', onclick: () => { Object.assign(cam, { x: 0, z: 0, pitch: 1, dist: 900 }); paint(); } }, 'See the whole map'),
        status),
      h('p', { className: 'dim' }, 'Left drag to turn. Right drag or the arrow keys to move. Scroll to zoom.'));
    const gl = cv.getContext('webgl', { antialias: true, preserveDrawingBuffer: true });
    if (!gl) { el.replaceChildren(h('p', { className: 'note' }, 'Your browser has 3D turned off, so this view cannot open. Try Chrome or Edge.')); return el; }
    const make = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
    const prog = gl.createProgram();
    gl.attachShader(prog, make(gl.VERTEX_SHADER, 'attribute vec3 p;attribute vec4 c;uniform mat4 m;varying vec4 v;void main(){gl_Position=m*vec4(p,1.);v=c;}'));
    gl.attachShader(prog, make(gl.FRAGMENT_SHADER, 'precision mediump float;varying vec4 v;void main(){gl_FragColor=v;}'));
    gl.linkProgram(prog); gl.useProgram(prog);
    const aP = gl.getAttribLocation(prog, 'p'), aC = gl.getAttribLocation(prog, 'c'), uM = gl.getUniformLocation(prog, 'm');
    gl.enableVertexAttribArray(aP); gl.enableVertexAttribArray(aC);
    gl.enable(gl.DEPTH_TEST);
    const meshes = [];
    let queued = false, dead = false, timer = 0;
    function draw() {
      queued = false;
      if (dead) return;
      const w = cv.clientWidth, ht = cv.clientHeight;
      if (!w) return;
      if (cv.width !== w || cv.height !== ht) { cv.width = w; cv.height = ht; }
      gl.viewport(0, 0, w, ht);
      gl.clearColor(.53, .72, .92, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw), cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
      const z = [-sy * cp, sp, cy * cp], x = [cy, 0, sy], y = [sy * sp, cp, -cy * sp];
      const eye = [cam.x + z[0] * cam.dist, cam.y + z[1] * cam.dist, cam.z + z[2] * cam.dist];
      const dot = a => a[0] * eye[0] + a[1] * eye[1] + a[2] * eye[2];
      const near = 1, far = 6000, f = 1 / Math.tan(.5), A = (far + near) / (near - far), D = 2 * far * near / (near - far), fx = f * ht / w;
      const tx = -dot(x), ty = -dot(y), tz = -dot(z);
      gl.uniformMatrix4fv(uM, false, [
        fx * x[0], f * y[0], A * z[0], -z[0],
        fx * x[1], f * y[1], A * z[1], -z[1],
        fx * x[2], f * y[2], A * z[2], -z[2],
        fx * tx, f * ty, A * tz + D, -tz,
      ]);
      for (const m of meshes) {
        gl.bindBuffer(gl.ARRAY_BUFFER, m.buf);
        gl.vertexAttribPointer(aP, 3, gl.SHORT, false, 12, 0);
        gl.vertexAttribPointer(aC, 4, gl.UNSIGNED_BYTE, true, 12, 8);
        gl.drawArrays(gl.TRIANGLES, 0, m.count);
      }
    }
    const paint = () => { if (!queued) { queued = true; requestAnimationFrame(draw); } };
    const todo = [...world.surfaces(dim)].sort((a, b) => Math.hypot(a.x * 16 - cam.x, a.z * 16 - cam.z) - Math.hypot(b.x * 16 - cam.x, b.z * 16 - cam.z));
    const total = todo.length;
    let done = 0;
    function work() {
      if (dead) return;
      const t0 = performance.now();
      while (done < total && performance.now() - t0 < 40) {
        const m = mesh(world, dim, todo[done++]);
        if (!m.count) continue;
        const buf = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, m.bytes, gl.STATIC_DRAW);
        meshes.push({ buf, count: m.count });
      }
      status.textContent = done < total ? `Building your map in 3D: ${Math.floor(done / total * 100)}%` : '';
      paint();
      if (done < total) timer = setTimeout(work, 10);
    }
    let drag = null;
    cv.oncontextmenu = e => e.preventDefault();
    cv.onpointerdown = e => { cv.setPointerCapture(e.pointerId); drag = { x: e.clientX, y: e.clientY, pan: e.button !== 0 || e.shiftKey }; };
    const pan = (dx, dy) => {
      const k = cam.dist / cv.clientHeight * 1.1, cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw);
      cam.x -= (dx * cy - dy * sy) * k; cam.z -= (dx * sy + dy * cy) * k;
    };
    cv.onpointermove = e => {
      if (!drag) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      drag.x = e.clientX; drag.y = e.clientY;
      if (drag.pan) pan(dx, dy);
      else { cam.yaw += dx * .006; cam.pitch = Math.max(.08, Math.min(1.5, cam.pitch + dy * .006)); }
      paint();
    };
    cv.onpointerup = cv.onpointercancel = () => { drag = null; };
    cv.onkeydown = e => {
      const step = { ArrowLeft: [40, 0], ArrowRight: [-40, 0], ArrowUp: [0, 40], ArrowDown: [0, -40] }[e.key];
      if (!step) return;
      e.preventDefault(); pan(...step); paint();
    };
    cv.addEventListener('wheel', e => { e.preventDefault(); cam.dist = Math.max(12, Math.min(2500, cam.dist * (e.deltaY < 0 ? 1 / 1.15 : 1.15))); paint(); }, { passive: false });
    new ResizeObserver(paint).observe(cv);
    live = { world, dim, key, cam, el, wake: paint, drop() { dead = true; clearTimeout(timer); gl.getExtension('WEBGL_lose_context')?.loseContext(); } };
    work();
    return el;
  };
})();
