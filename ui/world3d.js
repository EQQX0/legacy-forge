// The whole saved world in 3D, drawn with WebGL 2: Minecraft textures and fog. Chunks are built nearest first.
(() => {
  const PSE = globalThis.PSE, UI = PSE.ui, { h } = UI, B = PSE.blockInfo;
  const rgb = {};
  const color = (id, data) => (rgb[id * 16 + data] ||= (B.colorOf(id, data) || '#9a8f7f').replace(/^#(.)(.)(.)$/, '#$1$1$2$2$3$3').match(/[0-9a-f]{2}/gi).map(x => parseInt(x, 16)));
  // Minecraft's chat colors, by the character after a section sign.
  const INK = { 0: '#000000', 1: '#0000aa', 2: '#00aa00', 3: '#00aaaa', 4: '#aa0000', 5: '#aa00aa', 6: '#ffaa00', 7: '#aaaaaa', 8: '#555555', 9: '#5555ff', a: '#55ff55', b: '#55ffff', c: '#ff5555', d: '#ff55ff', e: '#ffff55', f: '#ffffff' };
  const FONT = '13px "Legacy Pixel", monospace';
  function writeSign(g, lines) {
    g.clearRect(0, 0, 128, 64);
    g.font = FONT; g.textBaseline = 'middle';
    lines.forEach((line, i) => {
      const runs = [{ ink: INK[0], text: '' }];
      for (let k = 0; k < line.length; k++) {
        if (line[k] !== '\u00a7') { runs[runs.length - 1].text += line[k]; continue; }
        const code = (line[++k] || '').toLowerCase();
        if (code in INK || code === 'r') runs.push({ ink: INK[code] || INK[0], text: '' });
      }
      const wide = runs.reduce((t, r) => t + g.measureText(r.text).width, 0), fit = Math.min(1, 122 / (wide || 1));
      g.save(); g.translate(64 - wide * fit / 2, 9 + i * 15.3); g.scale(fit, 1);
      let x = 0;
      for (const r of runs) { g.fillStyle = r.ink; g.fillText(r.text, x, 0); x += g.measureText(r.text).width; }
      g.restore();
    });
  }
  function mesh(world, dim, c, sign) {
    let top = 0;
    for (const t of c.tops) if (t > top) top = t;
    const x0 = c.x * 16, z0 = c.z * 16;
    const s = world.copy(dim, [x0 - 1, 0, z0 - 1], [x0 + 16, top + 1, z0 + 16]);
    return { box: [x0, 0, z0, x0 + 16, top + 1, z0 + 16], ...PSE.mesh.build(s, { origin: [x0 - 1, 0, z0 - 1], tex: PSE.blockTextures, color, ground: true, sign }) };
  }
  const HEAD = `#version 300 es
precision highp float;
precision highp sampler2DArray;
`;
  const VS = HEAD + `in vec3 pos; in uint tile; in vec4 uvlf; in vec4 tint;
uniform mat4 cam;
out vec3 vuv, vtint; out float vao, vdepth, vglass; flat out int vface;
const vec3 OUT[7] = vec3[7](vec3(0,1,0), vec3(1,0,0), vec3(-1,0,0), vec3(0,0,1), vec3(0,0,-1), vec3(0,-1,0), vec3(0,1,0));
void main(){
  vec4 w = vec4(pos / 16., 1.);
  // Writing lies on the face of its sign, lifted a hair so the board does not show through it.
  if (tile >= 32768u) w.xyz += OUT[int(uvlf.w)] * .012;
  gl_Position = cam * w;
  vuv = vec3(uvlf.xy / 16., float(tile));
  vao = uvlf.z / 255.; vface = int(uvlf.w); vtint = tint.rgb / 255.; vglass = tint.a;
  vdepth = gl_Position.w;
}`;
  const FS = HEAD + `in vec3 vuv, vtint; in float vao, vdepth, vglass; flat in int vface;
uniform sampler2DArray tex, signs;
uniform vec3 sun, sunColor, skyLight, sky; uniform float fogFrom, fogTo;
out vec4 frag;
const vec3 N[7] = vec3[7](vec3(0,1,0), vec3(1,0,0), vec3(-1,0,0), vec3(0,0,1), vec3(0,0,-1), vec3(0,-1,0), vec3(0,1,0));
const float SIDE[7] = float[7](1., .8, .8, .7, .7, .55, .95);
void main(){
  // Clear glass is read at full size: shrunk down, its thin frame averages out to nothing.
  vec2 dx = dFdx(vuv.xy), dy = dFdy(vuv.xy);
  vec4 t = vuv.z > 32767.5 ? textureGrad(signs, vec3(vuv.xy, vuv.z - 32768.), dx, dy)
    : vglass > .5 && vglass < 1.5 ? textureLod(tex, vuv, 0.) : textureGrad(tex, vuv, dx, dy);
  float solid = 1.;
  if (vglass > 1.5) solid = vglass / 255.;
  else if (vglass > .5) { solid = t.a > .35 ? .9 : .22; if (t.a <= .35) t.rgb = vec3(.78, .91, .96); }
  else if (t.a < .35) discard;
  float facing = max(dot(N[vface], sun), 0.);
  vec3 light = skyLight * SIDE[vface] + sunColor * facing;
  vec3 c = t.rgb * vtint * light * vao;
  frag = vec4(mix(c, sky, smoothstep(fogFrom, fogTo, vdepth)), solid);
}`;
  // The wire cube that shows which block is meant.
  const LINE_VS = HEAD + `in vec3 p; uniform mat4 cam; uniform vec3 at; uniform vec3 grow;
void main(){ gl_Position = cam * vec4(at + .5 + (p - .5) * grow, 1.); }`;
  const LINE_FS = HEAD + `uniform vec3 ink; out vec4 frag; void main(){ frag = vec4(ink, 1.); }`;
  const CUBE = [0, 1, 2].flatMap(axis => [[0, 0], [0, 1], [1, 0], [1, 1]].flatMap(([a, b]) => [0, 1].flatMap(end => { const v = [a, b]; v.splice(axis, 0, end); return v; })));
  const START = { yaw: .7, pitch: .65, dist: 150 };
  const WHOLE = { x: 0, z: 0, pitch: 1, dist: 900 };
  // One fixed late-morning sun.
  const SUN = (v => v.map(x => x / Math.hypot(...v)))([.5, .866, .45]);
  const SKY = [.53, .72, .92], SUN_COLOR = [.52, .5, .44], SKY_LIGHT = [.62, .65, .7];
  const views = new Map();
  // What signs say, numbered once for all views, because built chunks refer to the numbers.
  const written = new Map(), MAX_SIGNS = 512;
  // opts, for anything other than the Map tab: slot names the view, owner and key say when it has to be rebuilt, cam and dist place the camera.
  UI.world3d = (world, dim, start, opts = {}) => {
    const slot = opts.slot || 'map', owner = opts.owner || world, home = { ...START, dist: opts.dist || START.dist };
    const key = dim + ':' + (opts.key ?? world.stamp());
    let live = views.get(slot);
    // A view stays up when blocks change and only rebuilds the chunks that did.
    if (live && live.owner === owner && live.dim === dim && live.key !== key) live.refresh(key, world, opts.cam);
    if (live && live.owner === owner && live.key === key) { if (opts.edit) live.edit = opts.edit; live.wake(); return live.el; }
    const same = live && live.owner === owner && live.dim === dim;
    let cam = opts.cam || (same ? live.cam : { x: start[0], y: start[1], z: start[2], ...home });
    live?.drop();
    const cv = h('canvas', { className: 'w3-canvas', tabIndex: 0, role: 'img', 'aria-label': 'Your world in 3D. Drag to turn, right drag or arrow keys to move, scroll to zoom.' });
    const status = h('span', { className: 'dim', role: 'status' });
    const speedText = h('span', {}, '120');
    const stage = h('div', { className: 'w3-stage' }, cv, h('p', { className: 'w3-keys' }, 'W A S D to move   Mouse to look   Space up   Shift down   Arrows ↑ ↓ speed: ', speedText, opts.compare ? '   B before / after' : '', '   Esc to leave'));
    const full = () => document.fullscreenElement === stage;
    const fullBtn = h('button', { type: 'button', onclick: () => {
      stage.requestFullscreen().catch(() => UI.toast('Your browser would not open full screen'));
    } }, 'Full screen');
    const el = h('div', { className: 'w3' }, stage,
      h('div', { className: 'row w3-bar' }, fullBtn,
        h('button', { type: 'button', onclick: () => { cam.fly = false; Object.assign(cam, { x: start[0], y: start[1], z: start[2], ...home }); paint(); } }, opts.whole || (opts.slot ? 'Reset view' : 'Back to spawn')),
        opts.slot && !opts.whole ? null : h('button', { type: 'button', onclick: () => { cam.fly = false; Object.assign(cam, WHOLE); paint(); } }, 'See the whole map'),
        opts.extra || null, status));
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
    const main = program(VS, FS), U = n => gl.getUniformLocation(main, n);
    // Asked for once: each asking makes a new object.
    const AT = Object.fromEntries(['tex', 'signs', 'cam', 'sun', 'sunColor', 'skyLight', 'sky', 'fogFrom', 'fogTo'].map(n => [n, U(n)]));
    // Written over every frame.
    const view = new Array(16), eye = [0, 0, 0];
    gl.enable(gl.DEPTH_TEST);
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
    // One small picture for each different thing the signs say.
    let inked = 0;
    const signTex = gl.createTexture(), pad = h('canvas', { width: 128, height: 64 }), pen = pad.getContext('2d', { willReadFrequently: true });
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D_ARRAY, signTex);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.RGBA8, 128, 64, MAX_SIGNS);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.activeTexture(gl.TEXTURE0);
    function ink(lines, layer) {
      writeSign(pen, lines);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D_ARRAY, signTex);
      gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, layer, 128, 64, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(pen.getImageData(0, 0, 128, 64).data.buffer));
      gl.activeTexture(gl.TEXTURE0);
    }
    const sign = lines => {
      const k = lines.join('\n');
      if (!written.has(k)) {
        if (written.size >= MAX_SIGNS) return -1;
        written.set(k, { lines, layer: written.size });
      }
      return written.get(k).layer;
    };
    // A chunk from the cache may name signs this view has not drawn yet.
    const catchUp = () => { if (inked < written.size) { for (const w of [...written.values()].slice(inked)) ink(w.lines, w.layer); inked = written.size; } };
    // Signs written before the site's font arrived are written again in it.
    document.fonts?.load(FONT).then(() => { if (dead) return; inked = 0; paint(); }, () => {});
    const meshes = [];
    const line = program(LINE_VS, LINE_FS), L = n => gl.getUniformLocation(line, n), lines = gl.createVertexArray();
    gl.bindVertexArray(lines);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(CUBE), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
    let hover = null;
    function outline(view) {
      const edit = live.edit;
      if (!edit) return;
      gl.useProgram(line); gl.bindVertexArray(lines);
      gl.uniformMatrix4fv(L('cam'), false, view);
      const cube = (at, ink, grow, size = [1, 1, 1]) => { gl.uniform3fv(L('at'), at); gl.uniform3fv(L('ink'), ink); gl.uniform3fv(L('grow'), size.map(n => n * grow)); gl.drawArrays(gl.LINES, 0, CUBE.length / 3); };
      if (hover && !cam.fly) { cube(hover.at, [0, 0, 0], 1.008); cube(hover.at, [1, 1, 1], 1.03); }
      // Start and end show through walls, so they are not lost behind a building.
      gl.disable(gl.DEPTH_TEST);
      for (const p of edit.gates()) for (const grow of [1.12, 1.16]) cube(p, [.8, .3, 1], grow);
      const area = edit.area?.();
      if (area) {
        const [lo, hi] = area, size = hi.map((n, i) => n - lo[i] + 1);
        for (const grow of [1, 1.004]) cube(lo.map((n, i) => n + (size[i] - 1) / 2), [1, .8, .1], grow, size);
      }
      for (const [point, ink] of [[edit.box.from, [.15, .45, 1]], [edit.box.to, [1, .15, .15]]])
        if (point && point.every(v => v != null)) for (const grow of [1, 1.05, 1.1]) cube(point, ink, grow);
      gl.enable(gl.DEPTH_TEST);
      gl.bindVertexArray(null);
    }
    function aim(e) {
      const r = cv.getBoundingClientRect();
      const { eye, dir } = PSE.mesh.ray(cam, (e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2, r.width / r.height);
      return PSE.mesh.pick((x, y, z) => y >= 0 && y < 256 && world.get(dim, x, y, z).id !== 0, eye, dir, cam.dist + 1300);
    }
    let queued = false, dead = false, timer = 0;
    // Nearest first to what the view is about, so that part is there at once and the rest fills in.
    const first = opts.whole ? { x: start[0], z: start[2] } : cam;
    const todo = [...world.surfaces(dim)].sort((a, b) => Math.hypot(a.x * 16 - first.x, a.z * 16 - first.z) - Math.hypot(b.x * 16 - first.x, b.z * 16 - first.z));
    // Only what can show up is drawn: not what is behind or beside the camera, not faces turned away, not what the fog hides.
    function drawMeshes(planes, far, glass) {
      for (let i = 0; i < meshes.length; i++) {
        const m = meshes[i];
        if (!m.seen || (glass && !m.glass)) continue;
        const n = PSE.mesh.ranges(m.parts, planes, view, eye, far, glass);
        if (!n) continue;
        gl.bindVertexArray(m.vao);
        const drawn = PSE.mesh.drawn;
        for (let r = 0; r < n; r++) gl.drawArrays(gl.TRIANGLES, drawn[r * 2], drawn[r * 2 + 1]);
      }
      gl.bindVertexArray(null);
    }
    function draw() {
      queued = false;
      if (dead || !ready) return;
      catchUp();
      const w = cv.clientWidth, ht = cv.clientHeight;
      if (!w) return;
      if (cv.width !== w || cv.height !== ht) { cv.width = w; cv.height = ht; }
      gl.viewport(0, 0, w, ht);
      gl.clearColor(...SKY, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw), cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
      // The camera's own directions: right is (cy, 0, sy), up is (ux, cp, uz) and back is (zx, sp, zz).
      const zx = -sy * cp, zz = cy * cp, ux = sy * sp, uz = -cy * sp;
      eye[0] = cam.x + zx * cam.dist; eye[1] = cam.y + sp * cam.dist; eye[2] = cam.z + zz * cam.dist;
      const near = cam.fly ? .1 : 1, far = 6000, f = 1 / Math.tan(.5), A = (far + near) / (near - far), D = 2 * far * near / (near - far), fx = f * ht / w;
      const tx = -(cy * eye[0] + sy * eye[2]), ty = -(ux * eye[0] + cp * eye[1] + uz * eye[2]), tz = -(zx * eye[0] + sp * eye[1] + zz * eye[2]);
      gl.useProgram(main);
      gl.uniform1i(AT.tex, 0); gl.uniform1i(AT.signs, 1);
      view[0] = fx * cy; view[1] = f * ux; view[2] = A * zx; view[3] = -zx;
      view[4] = fx * 0; view[5] = f * cp; view[6] = A * sp; view[7] = -sp;
      view[8] = fx * sy; view[9] = f * uz; view[10] = A * zz; view[11] = -zz;
      view[12] = fx * tx; view[13] = f * ty; view[14] = A * tz + D; view[15] = -tz;
      gl.uniformMatrix4fv(AT.cam, false, view);
      gl.uniform3fv(AT.sun, SUN);
      gl.uniform3fv(AT.sunColor, SUN_COLOR);
      gl.uniform3fv(AT.skyLight, SKY_LIGHT);
      gl.uniform3fv(AT.sky, SKY);
      gl.uniform1f(AT.fogFrom, cam.dist + 260); gl.uniform1f(AT.fogTo, cam.dist + 1300);
      // What the camera can see is worked out once, for both passes.
      const planes = PSE.mesh.planes(view);
      for (let i = 0; i < meshes.length; i++) meshes[i].seen = PSE.mesh.seen(planes, meshes[i].box);
      // Faces that point away from the camera are never seen, so they are not shaded.
      gl.enable(gl.CULL_FACE);
      drawMeshes(planes, cam.dist + 1300, false);
      // Glass goes last and blends with what is behind it, without hiding anything itself.
      gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); gl.depthMask(false);
      drawMeshes(planes, cam.dist + 1300, true);
      gl.disable(gl.BLEND); gl.depthMask(true);
      outline(view);
    }
    const paint = () => { if (!queued) { queued = true; requestAnimationFrame(draw); } };
    const total = todo.length;
    let done = 0;
    // What each chunk on screen was built from, so a change can tell which ones it touched.
    const have = new Map(), signed = c => world.signature?.(dim, c.x, c.z);
    let fresh = false;
    function work() {
      if (dead) return;
      // While the view is closed, build in shorter bursts so the rest of the site stays smooth.
      const t0 = performance.now(), open = cv.isConnected && !el.hidden;
      while (done < total && performance.now() - t0 < (open ? 40 : 30)) {
        upload(todo[done++]);
      }
      status.textContent = done < total && fresh ? `Building your map in 3D: ${Math.floor(done / total * 100)}%` : '';
      paint();
      if (done < total) timer = setTimeout(work, open ? 10 : 8);
    }
    function upload(c) {
        const key = signed(c);
        have.set(c.x + ',' + c.z, key);
        const { split, box } = PSE.mesh.cached(key, () => {
          fresh = true;
          const m = mesh(world, dim, c, sign);
          return { box: m.box, split: m.count ? PSE.mesh.split(m.bytes) : null };
        });
        if (!split) return;
        const vao = gl.createVertexArray(), buf = gl.createBuffer();
        gl.bindVertexArray(vao);
        gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, split.bytes, gl.STATIC_DRAW);
        for (let i = 0; i < 4; i++) gl.enableVertexAttribArray(i);
        gl.vertexAttribPointer(0, 3, gl.SHORT, false, 16, 0);
        gl.vertexAttribIPointer(1, 1, gl.UNSIGNED_SHORT, 16, 6);
        gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, false, 16, 8);
        gl.vertexAttribPointer(3, 4, gl.UNSIGNED_BYTE, false, 16, 12);
        gl.bindVertexArray(null);
        meshes.push({ vao, buf, parts: split.parts, box, x: c.x, z: c.z, glass: split.parts.some(p => p.glass), seen: false });
    }
    function refresh(next, nextWorld, nextCam) {
      world = nextWorld;
      if (nextCam) cam = live.cam = nextCam;
      const now = new Map([...world.surfaces(dim)].map(c => [c.x + ',' + c.z, c])), stale = new Set();
      todo.forEach((c, i) => {
        const at = c.x + ',' + c.z, latest = now.get(at);
        if (!latest) return;
        todo[i] = latest;
        const key = signed(latest);
        if (i < done && (key == null || have.get(at) !== key)) stale.add(at);
      });
      for (let i = meshes.length - 1; i >= 0; i--) {
        const m = meshes[i];
        if (!stale.has(m.x + ',' + m.z)) continue;
        gl.deleteVertexArray(m.vao); gl.deleteBuffer(m.buf); meshes.splice(i, 1);
      }
      for (const c of todo.slice(0, done)) if (stale.has(c.x + ',' + c.z)) upload(c);
      live.key = next; hover = null;
    }
    let drag = null, speed = 120, flying = 0;
    const keys = new Set(), FLY_KEYS = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'ShiftLeft', 'ShiftRight'];
    // Flying is the same camera with no distance to its target, so it starts and ends where you are looking from.
    function setFly(on) {
      const cp = Math.cos(cam.pitch), dir = [Math.sin(cam.yaw) * cp, -Math.sin(cam.pitch), -Math.cos(cam.yaw) * cp];
      const d = on ? -cam.dist : 40;
      cam.x += dir[0] * d; cam.y += dir[1] * d; cam.z += dir[2] * d;
      cam.dist = on ? 0 : 40; cam.fly = on;
      if (!on) cam.pitch = Math.max(.08, cam.pitch);
      keys.clear(); paint();
    }
    // Full screen is where you fly. Leaving it, by Esc or any other way, gives the normal camera back.
    stage.addEventListener('fullscreenchange', () => {
      if (full() === !!cam.fly) return;
      setFly(full());
      if (!full()) { if (document.pointerLockElement === cv) document.exitPointerLock(); return; }
      cv.focus({ preventScroll: true });
      cv.requestPointerLock?.()?.catch?.(() => {});
    });
    function glide(t0) {
      flying = requestAnimationFrame(t1 => {
        flying = 0;
        if (dead || !cam.fly || !keys.size || !cv.isConnected) return;
        PSE.mesh.fly(cam, keys, Math.min(.1, (t1 - t0) / 1000), speed);
        paint(); glide(t1);
      });
    }
    const look = (dx, dy, k) => {
      cam.yaw += dx * k;
      cam.pitch = Math.max(cam.fly ? -1.5 : .08, Math.min(1.5, cam.pitch + dy * k));
      paint();
    };
    cv.addEventListener('mousemove', e => { if (document.pointerLockElement === cv) look(e.movementX, e.movementY, .0025); });
    cv.onkeyup = e => keys.delete(e.code);
    cv.onblur = () => keys.clear();
    cv.oncontextmenu = e => e.preventDefault();
    cv.ondblclick = () => { if (!full()) fullBtn.click(); };
    cv.onpointerdown = e => {
      if (cam.fly) {
        cv.focus({ preventScroll: true });
        if (document.pointerLockElement === cv) return;
        if (e.pointerType === 'mouse') cv.requestPointerLock?.()?.catch?.(() => {});
      }
      // Pressing on a teleport block picks it up instead of turning the view.
      let hold = null;
      if (live.edit && !cam.fly && e.button === 0) { const at = aim(e)?.at; hold = at && live.edit.gates().find(p => p.every((n, i) => n === at[i])); }
      cv.setPointerCapture(e.pointerId); drag = { x: e.clientX, y: e.clientY, fromX: e.clientX, fromY: e.clientY, button: e.button, pan: e.button !== 0 || e.shiftKey, hold }; };
    const pan = (dx, dy) => {
      const k = cam.dist / cv.clientHeight * 1.1, cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw);
      cam.x -= (dx * cy - dy * sy) * k; cam.z -= (dx * sy + dy * cy) * k;
    };
    cv.onpointermove = e => {
      // While a teleport block is held, the outline shows where it will land.
      if ((!drag || drag.hold) && live.edit && !cam.fly) { hover = aim(e); paint(); }
      if (drag?.hold) return;
      if (!drag || document.pointerLockElement === cv) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      drag.x = e.clientX; drag.y = e.clientY;
      if (drag.pan && !cam.fly) { pan(dx, dy); paint(); } else look(dx, dy, .006);
    };
    cv.onpointercancel = () => { drag = null; };
    cv.onpointerleave = () => { hover = null; paint(); };
    cv.onpointerup = e => {
      const d = drag;
      drag = null;
      // A click that did not turn or move the view chooses a block.
      if (!d || !live.edit || cam.fly || (d.button !== 0 && d.button !== 2)) return;
      const moved = Math.hypot(e.clientX - d.fromX, e.clientY - d.fromY) > 4;
      if (moved && !d.hold) return;
      const hit = aim(e);
      if (moved) { if (hit) live.edit.move(d.hold, hit.at.map((n, i) => n + hit.face[i])); return paint(); }
      if (hit) live.edit.pick(hit, d.button);
      paint();
    };
    const faster = up => { speed = Math.max(3, Math.min(120, speed * (up ? 1.25 : .8))); speedText.textContent = Math.round(speed); };
    cv.onkeydown = e => {
      if (cam.fly && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { e.preventDefault(); faster(e.key === 'ArrowUp'); return; }
      if (e.key === 'Escape' && full()) { document.exitFullscreen(); return; }
      if (e.code === 'KeyB' && live.toggle && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); live.toggle(); return; }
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
      if (cam.fly) { faster(e.deltaY < 0); return; }
      cam.dist = Math.max(12, Math.min(2500, cam.dist * (e.deltaY < 0 ? 1 / 1.15 : 1.15))); paint(); }, { passive: false });
    new ResizeObserver(paint).observe(cv);
    el.wake = paint;
    live = { owner, dim, key, cam, el, edit: opts.edit || null, refresh, wake() { paint(); }, drop() { dead = true; clearTimeout(timer); gl.getExtension('WEBGL_lose_context')?.loseContext(); } };
    views.set(slot, live);
    work();
    return el;
  };
  // Two views of the same spot with one camera, so switching between them only changes the blocks.
  const pairs = new Map();
  UI.beforeAfter = (id, world, { dim, paste, center, dist, key, jump, edit, stay }) => {
    let p = pairs.get(id);
    // "stay" keeps the camera where it is when the key changes, so edits do not throw the view back to the start.
    if (p && p.world === world && p.key !== key && stay) p.key = key;
    else if (!p || p.world !== world || p.key !== key) pairs.set(id, p = { world, key, side: p?.side || 'after', cam: { x: center[0], y: center[1], z: center[2], ...START, ...WHOLE } });
    const all = [[-1e6, -1e6], [1e6, 1e6]];
    const view = (side, o) => UI.world3d(world.preview(dim, ...all, o), dim, center, { slot: id + ':' + side, owner: world, key, cam: p.cam, dist, whole: jump, edit, compare: true });
    const els = { before: view('before', paste ? {} : { original: true }), after: view('after', paste ? { paste } : {}) };
    const tabs = h('div', { className: 'row ba-tabs', role: 'group', 'aria-label': 'Before or after' });
    const stageOf = side => els[side].querySelector('.w3-stage');
    const show = side => {
      const old = p.side, fs = document.fullscreenElement;
      p.side = side;
      els[side].hidden = false;
      // In full screen the other side takes over the screen first, then the one left behind is hidden.
      const carry = fs && old !== side && fs === stageOf(old);
      const hideOthers = () => { for (const [k, el] of Object.entries(els)) el.hidden = k !== side; };
      if (carry) stageOf(side).requestFullscreen().then(hideOthers, hideOthers); else hideOthers();
      tabs.replaceChildren(...[['before', 'Before'], ['after', 'After']].map(([k, text]) =>
        h('button', { type: 'button', className: k === side ? 'primary' : '', 'aria-pressed': String(k === side), onclick: () => show(k) }, text)));
      requestAnimationFrame(() => { const v = views.get(id + ':' + side); v?.wake(); if (carry) stageOf(side).querySelector('canvas')?.focus({ preventScroll: true }); });
    };
    for (const side of ['before', 'after']) { const v = views.get(id + ':' + side); if (v) v.toggle = () => show(p.side === 'before' ? 'after' : 'before'); }
    show(p.side);
    return h('div', { className: 'ba' }, tabs, els.before, els.after);
  };
})();
