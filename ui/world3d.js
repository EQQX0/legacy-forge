// The whole saved world in 3D, drawn with WebGL 2: Minecraft textures, sun shadows and fog. Chunks are built nearest first.
(() => {
  const PSE = globalThis.PSE, UI = PSE.ui, { h } = UI, B = PSE.blockInfo;
  const rgb = {};
  const color = (id, data) => (rgb[id * 16 + data] ||= (B.colorOf(id, data) || '#9a8f7f').replace(/^#(.)(.)(.)$/, '#$1$1$2$2$3$3').match(/[0-9a-f]{2}/gi).map(x => parseInt(x, 16)));
  function mesh(world, dim, c) {
    let top = 0;
    for (const t of c.tops) if (t > top) top = t;
    const x0 = c.x * 16, z0 = c.z * 16;
    const s = world.copy(dim, [x0 - 1, 0, z0 - 1], [x0 + 16, top + 1, z0 + 16]);
    return { box: [x0, 0, z0, x0 + 16, top + 1, z0 + 16], ...PSE.mesh.build(s, { origin: [x0 - 1, 0, z0 - 1], tex: PSE.blockTextures, color, ground: true }) };
  }
  const HEAD = `#version 300 es
precision highp float;
precision highp sampler2DArray;
precision highp sampler2DShadow;
`;
  const VS = HEAD + `in vec3 pos; in uint tile; in vec4 uvlf; in vec3 tint;
uniform mat4 cam, sunm;
out vec3 vuv, vtint, vshadow; out float vao, vdepth; flat out int vface;
void main(){
  vec4 w = vec4(pos / 16., 1.);
  gl_Position = cam * w;
  vuv = vec3(uvlf.xy / 16., float(tile));
  vao = uvlf.z / 255.; vface = int(uvlf.w); vtint = tint / 255.;
  vshadow = (sunm * w).xyz * .5 + .5;
  vdepth = gl_Position.w;
}`;
  const FS = HEAD + `in vec3 vuv, vtint, vshadow; in float vao, vdepth; flat in int vface;
uniform sampler2DArray tex; uniform sampler2DShadow shade;
uniform vec3 sun, sunColor, skyLight, sky; uniform float fogFrom, fogTo;
out vec4 frag;
const vec3 N[7] = vec3[7](vec3(0,1,0), vec3(1,0,0), vec3(-1,0,0), vec3(0,0,1), vec3(0,0,-1), vec3(0,-1,0), vec3(0,1,0));
const float SIDE[7] = float[7](1., .8, .8, .7, .7, .55, .95);
void main(){
  vec4 t = texture(tex, vuv);
  if (t.a < .35) discard;
  float facing = max(dot(N[vface], sun), 0.);
  float lit = 0.;
  if (facing > 0.) {
    vec3 p = vshadow; p.z -= .006;
    lit = texture(shade, p);
  }
  vec3 light = skyLight * SIDE[vface] + sunColor * facing * lit;
  vec3 c = t.rgb * vtint * light * vao;
  frag = vec4(mix(c, sky, smoothstep(fogFrom, fogTo, vdepth)), 1.);
}`;
  const SVS = HEAD + `in vec3 pos; in uint tile; in vec4 uvlf;
uniform mat4 sunm; out vec3 vuv;
void main(){ gl_Position = sunm * vec4(pos / 16., 1.); vuv = vec3(uvlf.xy / 16., float(tile)); }`;
  const SFS = HEAD + `in vec3 vuv; uniform sampler2DArray tex;
void main(){ if (texture(tex, vuv).a < .35) discard; }`;
  const START = { yaw: .7, pitch: .65, dist: 150 };
  const WHOLE = { x: 0, z: 0, pitch: 1, dist: 900 };
  const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
  const views = new Map();
  // opts, for anything other than the Map tab: slot names the view, owner and key say when it has to be rebuilt, cam and dist place the camera.
  UI.world3d = (world, dim, start, opts = {}) => {
    const slot = opts.slot || 'map', owner = opts.owner || world, home = { ...START, dist: opts.dist || START.dist };
    const key = dim + ':' + (opts.key ?? world.stamp());
    let live = views.get(slot);
    if (live && live.owner === owner && live.key === key) { live.wake(); return live.el; }
    const same = live && live.owner === owner && live.dim === dim;
    const cam = opts.cam || (same ? live.cam : { x: start[0], y: start[1], z: start[2], time: 10, ...home });
    live?.drop();
    const cv = h('canvas', { className: 'w3-canvas', tabIndex: 0, role: 'img', 'aria-label': 'Your world in 3D. Drag to turn, right drag or arrow keys to move, scroll to zoom.' });
    const status = h('span', { className: 'dim', role: 'status' });
    const clock = h('span', {}), time = h('input', { type: 'range', min: 6.5, max: 17.5, step: .25, value: cam.time });
    const flyBtn = h('button', { type: 'button', onclick: () => setFly(!cam.fly) });
    const help = h('p', { className: 'dim' });
    const el = h('div', { className: 'w3' }, cv,
      h('div', { className: 'row w3-bar' }, flyBtn,
        h('button', { type: 'button', onclick: () => { cam.fly = false; syncFly(); Object.assign(cam, { x: start[0], y: start[1], z: start[2], ...home }); paint(); } }, opts.whole || (opts.slot ? 'Reset view' : 'Back to spawn')),
        opts.slot && !opts.whole ? null : h('button', { type: 'button', onclick: () => { cam.fly = false; syncFly(); Object.assign(cam, WHOLE); paint(); } }, 'See the whole map'),
        h('label', { className: 'w3-time' }, clock, time),
        status),
      help);
    const gl = cv.getContext('webgl2', { antialias: true, preserveDrawingBuffer: true });
    if (!gl) { el.replaceChildren(h('p', { className: 'note' }, 'Your browser has 3D turned off, so this view cannot open. Try Chrome or Edge.')); return el; }
    const program = (vs, fs) => {
      const p = gl.createProgram();
      for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
        const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s));
        gl.attachShader(p, s);
      }
      ['pos', 'tile', 'uvlf', 'tint'].forEach((n, i) => gl.bindAttribLocation(p, i, n));
      gl.linkProgram(p);
      return p;
    };
    const main = program(VS, FS), shadow = program(SVS, SFS), U = n => gl.getUniformLocation(main, n);
    gl.enable(gl.DEPTH_TEST);
    const size = 512;
    const depth = gl.createTexture();
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, depth);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, size, size);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    const fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    const atlas = gl.createTexture();
    let ready = false;
    const img = new Image();
    img.onload = () => {
      if (dead) return;
      const c = h('canvas', { width: 16, height: img.height }), g = c.getContext('2d', { willReadFrequently: true });
      g.drawImage(img, 0, 0);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, atlas);
      gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 5, gl.RGBA8, 16, 16, PSE.blockTextures.count);
      gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, 0, 16, 16, PSE.blockTextures.count, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(g.getImageData(0, 0, 16, img.height).data.buffer));
      gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.NEAREST_MIPMAP_LINEAR);
      ready = true; paint();
    };
    img.src = 'data:image/png;base64,' + PSE.blockTextures.png;
    const meshes = [];
    let queued = false, dead = false, timer = 0, sunDirty = true;
    // Nearest first to what the view is about, so that part is there at once and the rest fills in.
    const first = opts.whole ? { x: start[0], z: start[2] } : cam;
    const todo = [...world.surfaces(dim)].sort((a, b) => Math.hypot(a.x * 16 - first.x, a.z * 16 - first.z) - Math.hypot(b.x * 16 - first.x, b.z * 16 - first.z));
    const box = [Infinity, 0, Infinity, -Infinity, 16, -Infinity];
    for (const c of todo) {
      box[0] = Math.min(box[0], c.x * 16); box[2] = Math.min(box[2], c.z * 16); box[3] = Math.max(box[3], c.x * 16 + 16); box[5] = Math.max(box[5], c.z * 16 + 16);
      for (const t of c.tops) if (t >= box[4]) box[4] = t + 1;
    }
    let sun = [0, 1, 0], sunm = null;
    function aimSun() {
      const a = (cam.time - 6) / 12 * Math.PI, raw = [Math.cos(a), Math.sin(a), .45], len = Math.hypot(...raw);
      sun = raw.map(v => v / len);
      const z = sun, xl = Math.hypot(z[2], z[0]), x = [z[2] / xl, 0, -z[0] / xl];
      const y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
      const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
      for (let i = 0; i < 8; i++) {
        const p = [box[i & 1 ? 3 : 0], box[i & 2 ? 4 : 1], box[i & 4 ? 5 : 2]];
        [x, y, z].forEach((ax, k) => { const d = ax[0] * p[0] + ax[1] * p[1] + ax[2] * p[2]; lo[k] = Math.min(lo[k], d); hi[k] = Math.max(hi[k], d); });
      }
      const s = [2 / (hi[0] - lo[0]), 2 / (hi[1] - lo[1]), -2 / (hi[2] - lo[2])];
      const t = [-(hi[0] + lo[0]) / (hi[0] - lo[0]), -(hi[1] + lo[1]) / (hi[1] - lo[1]), (hi[2] + lo[2]) / (hi[2] - lo[2])];
      sunm = [s[0] * x[0], s[1] * y[0], s[2] * z[0], 0, s[0] * x[1], s[1] * y[1], s[2] * z[1], 0, s[0] * x[2], s[1] * y[2], s[2] * z[2], 0, t[0], t[1], t[2], 1];
      const hr = Math.floor(cam.time), min = Math.round((cam.time - hr) * 60);
      clock.textContent = `Sun: ${((hr + 11) % 12) + 1}:${String(min).padStart(2, '0')} ${hr < 12 ? 'am' : 'pm'}`;
      sunDirty = true;
    }
    aimSun();
    time.oninput = () => { cam.time = +time.value; aimSun(); paint(); };
    // With a camera matrix, chunks behind the camera or off to the sides are skipped. The shadow pass draws them all.
    function drawMeshes(view) {
      for (const m of meshes) {
        if (view && !PSE.mesh.visible(view, m.box)) continue;
        gl.bindVertexArray(m.vao); gl.drawArrays(gl.TRIANGLES, 0, m.count);
      }
      gl.bindVertexArray(null);
    }
    function draw() {
      queued = false;
      if (dead || !ready) return;
      const w = cv.clientWidth, ht = cv.clientHeight;
      if (!w) return;
      if (cv.width !== w || cv.height !== ht) { cv.width = w; cv.height = ht; }
      if (sunDirty) {
        sunDirty = false;
        gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, null);
        gl.viewport(0, 0, size, size); gl.clear(gl.DEPTH_BUFFER_BIT);
        gl.useProgram(shadow);
        gl.uniformMatrix4fv(gl.getUniformLocation(shadow, 'sunm'), false, sunm);
        gl.uniform1i(gl.getUniformLocation(shadow, 'tex'), 0);
        gl.disable(gl.CULL_FACE);
        drawMeshes();
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      }
      const low = Math.min(1, Math.max(0, sun[1] * 1.6)), sky = mix([.95, .66, .48], [.53, .72, .92], low);
      gl.viewport(0, 0, w, ht);
      gl.clearColor(...sky, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw), cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
      const z = [-sy * cp, sp, cy * cp], x = [cy, 0, sy], y = [sy * sp, cp, -cy * sp];
      const eye = [cam.x + z[0] * cam.dist, cam.y + z[1] * cam.dist, cam.z + z[2] * cam.dist];
      const dot = a => a[0] * eye[0] + a[1] * eye[1] + a[2] * eye[2];
      const near = cam.fly ? .1 : 1, far = 6000, f = 1 / Math.tan(.5), A = (far + near) / (near - far), D = 2 * far * near / (near - far), fx = f * ht / w;
      const tx = -dot(x), ty = -dot(y), tz = -dot(z);
      gl.useProgram(main);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, depth);
      gl.uniform1i(U('tex'), 0); gl.uniform1i(U('shade'), 1);
      const view = [
        fx * x[0], f * y[0], A * z[0], -z[0],
        fx * x[1], f * y[1], A * z[1], -z[1],
        fx * x[2], f * y[2], A * z[2], -z[2],
        fx * tx, f * ty, A * tz + D, -tz,
      ];
      gl.uniformMatrix4fv(U('cam'), false, view);
      gl.uniformMatrix4fv(U('sunm'), false, sunm);
      gl.uniform3fv(U('sun'), sun);
      gl.uniform3fv(U('sunColor'), mix([.75, .5, .3], [.52, .5, .44], low));
      gl.uniform3fv(U('skyLight'), mix([.55, .5, .55], [.62, .65, .7], low));
      gl.uniform3fv(U('sky'), sky);
      gl.uniform1f(U('fogFrom'), cam.dist + 260); gl.uniform1f(U('fogTo'), cam.dist + 1300);
      // Faces that point away from the camera are never seen, so they are not shaded.
      gl.enable(gl.CULL_FACE);
      drawMeshes(view);
    }
    const paint = () => { if (!queued) { queued = true; requestAnimationFrame(draw); } };
    const total = todo.length;
    let done = 0;
    function work() {
      if (dead) return;
      // While the view is closed, build in shorter bursts so the rest of the site stays smooth.
      const t0 = performance.now(), open = cv.isConnected && !el.hidden;
      while (done < total && performance.now() - t0 < (open ? 40 : 12)) {
        const m = mesh(world, dim, todo[done++]);
        if (!m.count) continue;
        const vao = gl.createVertexArray(), buf = gl.createBuffer();
        gl.bindVertexArray(vao);
        gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, m.bytes, gl.STATIC_DRAW);
        for (let i = 0; i < 4; i++) gl.enableVertexAttribArray(i);
        gl.vertexAttribPointer(0, 3, gl.SHORT, false, 16, 0);
        gl.vertexAttribIPointer(1, 1, gl.UNSIGNED_SHORT, 16, 6);
        gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, false, 16, 8);
        gl.vertexAttribPointer(3, 3, gl.UNSIGNED_BYTE, false, 16, 12);
        gl.bindVertexArray(null);
        meshes.push({ vao, count: m.count, box: m.box });
      }
      status.textContent = done < total ? `Building your map in 3D: ${Math.floor(done / total * 100)}%` : '';
      if (done >= total) sunDirty = true;
      paint();
      if (done < total) timer = setTimeout(work, open ? 10 : 30);
    }
    let drag = null, speed = 14, flying = 0;
    const keys = new Set(), FLY_KEYS = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'ShiftLeft', 'ShiftRight'];
    function syncFly() {
      flyBtn.textContent = cam.fly ? 'Stop flying' : 'Fly';
      flyBtn.classList.toggle('primary', !!cam.fly);
      help.textContent = cam.fly
        ? 'W A S D to move. Space to go up, Shift to go down. Click the view to look with the mouse, Esc to let go. Scroll to change speed.'
        : 'Left drag to turn. Right drag or the arrow keys to move. Scroll to zoom. Press Fly to move like in Minecraft.';
      keys.clear();
      if (!cam.fly && document.pointerLockElement === cv) document.exitPointerLock();
    }
    // Flying is the same camera with no distance to its target, so it starts and ends where you are looking from.
    function setFly(on) {
      const cp = Math.cos(cam.pitch), dir = [Math.sin(cam.yaw) * cp, -Math.sin(cam.pitch), -Math.cos(cam.yaw) * cp];
      const d = on ? -cam.dist : 40;
      cam.x += dir[0] * d; cam.y += dir[1] * d; cam.z += dir[2] * d;
      cam.dist = on ? 0 : 40; cam.fly = on;
      if (!on) cam.pitch = Math.max(.08, cam.pitch);
      syncFly(); paint();
      if (on) cv.focus({ preventScroll: true });
    }
    function glide(t0) {
      flying = requestAnimationFrame(t1 => {
        flying = 0;
        if (dead || !cam.fly || !keys.size || !cv.isConnected) return;
        PSE.mesh.fly(cam, keys, Math.min(.1, (t1 - t0) / 1000), speed);
        paint(); glide(t1);
      });
    }
    syncFly();
    const look = (dx, dy, k) => {
      cam.yaw += dx * k;
      cam.pitch = Math.max(cam.fly ? -1.5 : .08, Math.min(1.5, cam.pitch + dy * k));
      paint();
    };
    cv.addEventListener('mousemove', e => { if (document.pointerLockElement === cv) look(e.movementX, e.movementY, .0025); });
    cv.onkeyup = e => keys.delete(e.code);
    cv.onblur = () => keys.clear();
    cv.oncontextmenu = e => e.preventDefault();
    cv.onpointerdown = e => {
      if (cam.fly) {
        cv.focus({ preventScroll: true });
        if (document.pointerLockElement === cv) return;
        if (e.pointerType === 'mouse') cv.requestPointerLock?.()?.catch?.(() => {});
      } cv.setPointerCapture(e.pointerId); drag = { x: e.clientX, y: e.clientY, pan: e.button !== 0 || e.shiftKey }; };
    const pan = (dx, dy) => {
      const k = cam.dist / cv.clientHeight * 1.1, cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw);
      cam.x -= (dx * cy - dy * sy) * k; cam.z -= (dx * sy + dy * cy) * k;
    };
    cv.onpointermove = e => {
      if (!drag || document.pointerLockElement === cv) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      drag.x = e.clientX; drag.y = e.clientY;
      if (drag.pan && !cam.fly) { pan(dx, dy); paint(); } else look(dx, dy, .006);
    };
    cv.onpointerup = cv.onpointercancel = () => { drag = null; };
    cv.onkeydown = e => {
      if (cam.fly && FLY_KEYS.includes(e.code) && !e.ctrlKey && !e.metaKey) {
        e.preventDefault(); keys.add(e.code);
        if (!flying) glide(performance.now());
        return;
      }
      if (cam.fly) return;
      const step = { ArrowLeft: [40, 0], ArrowRight: [-40, 0], ArrowUp: [0, 40], ArrowDown: [0, -40] }[e.key];
      if (!step) return;
      e.preventDefault(); pan(...step); paint();
    };
    cv.addEventListener('wheel', e => { e.preventDefault();
      if (cam.fly) { speed = Math.max(3, Math.min(120, speed * (e.deltaY < 0 ? 1.25 : .8))); return; }
      cam.dist = Math.max(12, Math.min(2500, cam.dist * (e.deltaY < 0 ? 1 / 1.15 : 1.15))); paint(); }, { passive: false });
    new ResizeObserver(paint).observe(cv);
    live = { owner, dim, key, cam, el, wake() { time.value = cam.time; syncFly(); aimSun(); paint(); }, drop() { dead = true; clearTimeout(timer); gl.getExtension('WEBGL_lose_context')?.loseContext(); } };
    views.set(slot, live);
    work();
    return el;
  };
  // Two views of the same spot with one camera, so switching between them only changes the blocks.
  const pairs = new Map();
  UI.beforeAfter = (id, world, { dim, paste, center, dist, key, jump }) => {
    let p = pairs.get(id);
    if (!p || p.world !== world || p.key !== key) pairs.set(id, p = { world, key, side: p?.side || 'after', cam: { x: center[0], y: center[1], z: center[2], time: 10, ...START, ...WHOLE } });
    const all = [[-1e6, -1e6], [1e6, 1e6]];
    const view = (side, o) => UI.world3d(world.preview(dim, ...all, o), dim, center, { slot: id + ':' + side, owner: world, key, cam: p.cam, dist, whole: jump });
    const els = { before: view('before', paste ? {} : { original: true }), after: view('after', paste ? { paste } : {}) };
    const tabs = h('div', { className: 'row ba-tabs', role: 'group', 'aria-label': 'Before or after' });
    const show = side => {
      p.side = side;
      for (const [k, el] of Object.entries(els)) el.hidden = k !== side;
      tabs.replaceChildren(...[['before', 'Before'], ['after', 'After']].map(([k, text]) =>
        h('button', { type: 'button', className: k === side ? 'primary' : '', 'aria-pressed': String(k === side), onclick: () => show(k) }, text)));
      requestAnimationFrame(() => views.get(id + ':' + side)?.wake());
    };
    show(p.side);
    return h('div', { className: 'ba' }, tabs, els.before, els.after);
  };
})();
