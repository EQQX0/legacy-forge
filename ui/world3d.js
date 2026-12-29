// The whole saved world in 3D, drawn with WebGL 2: Minecraft textures and fog. Chunks are built nearest first, in workers (src/meshjobs.js).
(() => {
  const PSE = globalThis.PSE, UI = PSE.ui, { h } = UI;
  // Minecraft's chat colors, by the character after a section sign.
  const INK = { 0: '#000000', 1: '#0000aa', 2: '#00aa00', 3: '#00aaaa', 4: '#aa0000', 5: '#aa00aa', 6: '#ffaa00', 7: '#aaaaaa', 8: '#555555', 9: '#5555ff', a: '#55ff55', b: '#55ffff', c: '#ff5555', d: '#ff55ff', e: '#ffff55', f: '#ffffff' };
  const FONT = '13px "Legacy Pixel", "Unifont Arabic", monospace';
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
  const HEAD = `#version 300 es
precision highp float;
precision highp sampler2DArray;
`;
  const VS = HEAD + `in vec3 pos; in uint tile; in vec4 uvlf; in vec4 tint;
uniform mat4 cam;
// Where the corners of this mesh are counted from (see mesh.split).
uniform vec2 base;
out vec3 vuv, vtint, vworld; out float vao, vdepth, vglass; flat out int vface, vflags;
const vec3 OUT[7] = vec3[7](vec3(0,1,0), vec3(1,0,0), vec3(-1,0,0), vec3(0,0,1), vec3(0,0,-1), vec3(0,-1,0), vec3(0,1,0));
void main(){
  vec4 w = vec4(pos / 16. + vec3(base.x, 0., base.y), 1.);
  // Writing lies on the face of its sign, lifted a hair so the board does not show through it.
  if (tile >= 32768u && tile < 65535u) w.xyz += OUT[int(uvlf.w) & 7] * .012;
  gl_Position = cam * w;
  vworld = w.xyz;
  vuv = vec3(uvlf.xy / 16., float(tile));
  // The face number also says: 8 the tint is a biome's, 64 of 255 for unchanged; 16 this is water.
  vao = uvlf.z / 255.; vface = int(uvlf.w) & 7; vflags = int(uvlf.w) & 24; vtint = tint.rgb / 255.; vglass = tint.a;
  vdepth = gl_Position.w;
}`;
  const FS = HEAD + `in vec3 vuv, vtint, vworld; in float vao, vdepth, vglass; flat in int vface, vflags;
uniform sampler2DArray tex, signs; uniform sampler2D mask; uniform int useMask; uniform ivec2 maskOrigin, maskSize;
uniform vec3 sun, sunColor, skyLight, sky; uniform float fogFrom, fogTo;
// Where generators work: the middle of each ball and how far it reaches.
uniform vec4 zones[8]; uniform int zoneCount;
// Above 0 this is not built yet: how solid it looks.
uniform float ghost;
// 1 draws only the water far off that hides everything under it.
uniform int solidOnly;
out vec4 frag;
const vec3 N[7] = vec3[7](vec3(0,1,0), vec3(1,0,0), vec3(-1,0,0), vec3(0,0,1), vec3(0,0,-1), vec3(0,-1,0), vec3(0,1,0));
const float SIDE[7] = float[7](1., .8, .8, .7, .7, .55, .95);
bool meshed(vec2 at){
  ivec2 c = ivec2(floor(at / 16.)) - maskOrigin;
  return c.x >= 0 && c.y >= 0 && c.x < maskSize.x && c.y < maskSize.y && texelFetch(mask, c, 0).r > .5;
}
void main(){
  // The overview leaves out the chunks that have meshes of their own. A wall belongs to the column behind it, so it is looked up a little inside.
  // A pixel on the edge of such a chunk is only partly filled by its mesh, so it is left out only when all of it lies inside.
  if (useMask == 1) {
    vec2 at = vworld.xz - N[vface].xz * .5, r = fwidth(vworld.xz) * .5;
    if (meshed(at - r) && meshed(at + r) && meshed(at + vec2(r.x, -r.y)) && meshed(at + vec2(-r.x, r.y))) discard;
  }
  // Clear glass is read at full size: shrunk down, its thin frame averages out to nothing.
  vec2 dx = dFdx(vuv.xy), dy = dFdy(vuv.xy);
  // Flat distant blocks (tile 65535) carry their whole colour in the vertex.
  vec4 t = vuv.z > 65534.5 ? vec4(1.) : vuv.z > 32767.5 ? textureGrad(signs, vec3(vuv.xy, vuv.z - 32768.), dx, dy)
    : vglass > .5 && vglass < 1.5 ? textureLod(tex, vuv, 0.) : textureGrad(tex, vuv, dx, dy);
  float solid = 1.;
  if (vglass > 1.5) solid = vglass / 255.;
  else if (vglass > .5) { solid = t.a > .35 ? .9 : .22; if (t.a <= .35) t.rgb = vec3(.78, .91, .96); }
  else if (t.a < .35) discard;
  // The water picture is a deeper blue than the color biomes are measured from: keep its ripple, give it that color.
  if ((vflags & 16) != 0) t.rgb = vec3(.247, .463, .894) * (t.b / .855);
  // Water far off hides what is under it, as the flat far land does, so the two meet without an edge.
  if ((vflags & 16) != 0) solid = mix(solid, 1., smoothstep(96., 224., vdepth));
  if (solidOnly == 1 && ((vflags & 16) == 0 || solid < 1.)) discard;
  // Only what is green or blue takes a biome's tint: the dirt on the side of a grass block is left as it is.
  vec3 tint = (vflags & 8) == 0 ? vtint : t.g > t.r ? vtint * (255. / 64.) : vec3(1.);
  float facing = max(dot(N[vface], sun), 0.);
  vec3 light = skyLight * SIDE[vface] + sunColor * facing;
  vec3 c = t.rgb * tint * light * vao;
  float inside = 0.;
  for (int i = 0; i < zoneCount; i++) {
    float d = distance(vworld, zones[i].xyz) - zones[i].w;
    if (d < 0.) inside = max(inside, d > -.15 - vdepth * .002 ? .9 : .38);
  }
  c = mix(c, vec3(.95, .08, .08), inside);
  if (ghost > 0. && ghost < 1.) { c = mix(c, vec3(.75, .9, 1.), .25); solid = min(solid, .9) * ghost; }
  frag = vec4(mix(c, sky, smoothstep(fogFrom, fogTo, vdepth)), solid);
}`;
  // The wire cube that shows which block is meant.
  const LINE_VS = HEAD + `in vec3 p; uniform mat4 cam; uniform vec3 at; uniform vec3 grow;
void main(){ gl_Position = cam * vec4(at + .5 + (p - .5) * grow, 1.); }`;
  const LINE_FS = HEAD + `uniform vec3 ink; uniform float clear; out vec4 frag; void main(){ frag = vec4(ink, 1. - clear); }`;
  const CUBE = [0, 1, 2].flatMap(axis => [[0, 0], [0, 1], [1, 0], [1, 1]].flatMap(([a, b]) => [0, 1].flatMap(end => { const v = [a, b]; v.splice(axis, 0, end); return v; })));
  // The same cube with its sides filled in, two triangles each, and three rings that make a ball, both as wide as one block.
  const SIDES = [0, 1, 2].flatMap(axis => [0, 1].flatMap(end => [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]].flatMap(p => { const v = [...p]; v.splice(axis, 0, end); return v; })));
  const RINGS = [0, 1, 2].flatMap(axis => Array.from({ length: 64 }, (_, i) => [i, i + 1]).flat().flatMap(i => { const a = i / 32 * Math.PI, v = [.5 + Math.cos(a) / 2, .5 + Math.sin(a) / 2]; v.splice(axis, 0, .5); return v; }));
  const START = { yaw: .7, pitch: .65, dist: 150 };
  const SHORTCUTS = () => [['F', UI.t('world3d.go_to_the_box')], [UI.t('world3d.arrows'), UI.t('world3d.move_the_box')], [UI.t('world3d.page_up_page_down'), UI.t('world3d.move_the_box_up_down')], ['R', UI.t('world3d.turn')], [UI.t('world3d.enter'), UI.t('world3d.fill_or_place')], [UI.t('world3d.backspace'), UI.t('world3d.clear_box')], ['X', UI.t('world3d.remove_the_corners')], [UI.t('world3d.ctrl_z'), UI.t('gui.undo')], [UI.t('world3d.ctrl_y'), UI.t('gui.redo')],
    [UI.t('world3d.keys_qe'), UI.t('world3d.camera_down_up')], [UI.t('world3d.shift_arrows'), UI.t('world3d.move_the_camera')], [UI.t('world3d.keys_wasd'), UI.t('world3d.turn_the_camera')], ['+, −', UI.t('gui.zoom')]];
  // The keys that do the same whatever is being worked on.
  const KEYS = () => '\n' + UI.t('world3d.tab_all_settings_space_fly_up');
  const svg = (tag, attrs) => { const el = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v); return el; };
  // One fixed late-morning sun.
  const SUN = (v => v.map(x => x / Math.hypot(...v)))([.5, .866, .45]);
  const SKY = [.53, .72, .92], SUN_COLOR = [.52, .5, .44], SKY_LIGHT = [.62, .65, .7];
  const views = new Map();
  // How far to show in chunks, the same for every view and kept for next time. Auto finds the distance this computer can hold. FAR is from the
  // middle of a Large world, 320 chunks wide, to its corners, and shows all of a world from anywhere in it.
  const { pace } = PSE, NEAR = 4, FAR = Math.ceil(Math.hypot(160, 160));
  const read = (k, or) => { try { return localStorage.getItem(k) || or; } catch { return or; } }, save = (k, v) => { try { localStorage.setItem(k, v); } catch { /* not kept */ } };
  const QUALITIES = () => [UI.t('world3d.performance'), UI.t('world3d.fast'), UI.t('world3d.balanced'), UI.t('world3d.high'), UI.t('world3d.epic')];
  // Epic starts out with all of the world, and has a distance of its own, so going back from it brings back the one from before.
  let level = pace.QUALITY.findIndex(q => q.id === read('view3d-quality')), quality, distance, spare = 1, spareAt = -1e9;
  // The keys written over the full screen, shown until they are hidden.
  let hints = read('view3d-keys') === 'on';
  const distanceKey = () => (quality.whole ? 'view3d-distance-epic' : 'view3d-distance');
  function useQuality(i) {
    level = i; quality = pace.QUALITY[i];
    Object.assign(PSE.stream.config, { ...pace.room(quality, spare), whole: !!quality.whole });
    const kept = read(distanceKey(), quality.whole ? 'all' : 'auto');
    // Before there was a slider, all of the world was a choice of its own.
    distance = kept === 'all' ? FAR : +kept ? Math.max(NEAR, Math.min(FAR, Math.round(+kept))) : 'auto';
  }
  useQuality(level < 0 ? pace.BALANCED : level);
  const governor = pace.governor(Math.max(0, Math.min(pace.STEPS.length - 1, Math.round(+read('view3d-step', 0)) || 0)));
  const beat = pace.beat();
  // edge is how far the farthest chunk is, which is what the whole world comes down to.
  const reachNow = (edge = 0) => (distance === 'auto' ? pace.STEPS[governor.step] : distance === FAR ? Math.max(FAR * 16, edge) : distance * 16);
  const shownNow = () => Math.min(FAR, Math.round(reachNow() / 16));
  const mistAt = (cam, eye, edge) => pace.fog(reachNow(edge), pace.behind(cam, eye), distance === FAR);
  const retune = () => { for (const v of views.values()) v.tuned(); };
  const { config } = PSE.stream, ledger = new PSE.stream.Ledger(config.budget), overviewLedger = new PSE.stream.Ledger(1e12);
  // For the benchmark and the tests: what the views hold right now.
  UI.stats3d = () => ({ ledger: ledger.stats(), overview: overviewLedger.stats(), views: Object.fromEntries([...views].map(([k, v]) => [k, v.stats?.()])), workers: workers.stats });
  // The copies the CPU keeps of built chunks are only a way back for chunks the card let go of.
  PSE.mesh.cacheLimit = 160e6;
  // What signs say, numbered once for all views, because built chunks refer to the numbers.
  const written = new Map(), MAX_SIGNS = 512;
  // When the camera last moved, in any view.
  let movedAt = -1e9;
  // One set of workers for all views. A page opened from a file cannot start them, and then the chunks are built here.
  const workers = PSE.meshJobs.pool({
    spawn: typeof Worker === 'function' && (() => new Worker('src/meshworker.js')),
    // A third and fourth draw a change about a quarter sooner. Each costs memory while it runs, so only a strong computer gets them.
    size: navigator.hardwareConcurrency >= 8 ? 4 : Math.max(1, Math.min(2, (navigator.hardwareConcurrency || 2) - 1)),
    hidden: () => document.hidden,
    // While the camera moves most of each frame is left for drawing. Standing still, the world fills in as fast as it can.
    share: () => (performance.now() - movedAt < 200 ? 5 : 12),
  });
  document.addEventListener('visibilitychange', () => workers.rearm());
  // A closed world takes its views, their workers and its built chunks with it.
  UI.drop3d = () => {
    for (const v of views.values()) v.drop();
    views.clear(); PSE.mesh.forget(); written.clear();
  };
  // opts, for anything other than the Map tab: slot names the view, owner and key say when it has to be rebuilt, cam and dist place the camera,
  // lid is the height it is shown up to and flat() goes back to the map.
  // The spot a view is looking at, as [x, z], or null when it is not up.
  // Whether the one 3D view of the world fills the screen.
  UI.wake3d = () => { const v = views.get('map'); v?.bar(); v?.wake(); };
  // Fills the screen with a view that is on the page. It has to come from a click, or the browser says no.
  UI.go3d = (slot = 'map') => views.get(slot)?.enter();
  UI.full3d = () => { const v = views.get('map'); return !!v && document.fullscreenElement === v.stage; };
  UI.place3d = (slot = 'map') => { const c = views.get(slot)?.cam; return c ? [c.x, c.z] : null; };
  const ALL = [[-1e6, -1e6], [1e6, 1e6]];
  // How high the blocks of this world are shown (see UI.lid). Only the opened save has a limit, not a building on its own.
  const lidOf = (world, dim) => (world && world === PSE.ui.state?.blocks?.world ? UI.lid(dim) : 255);
  UI.world3d = (world, dim, start, opts = {}) => {
    const max = opts.lid ?? lidOf(world, dim);
    if (max < 255) { opts = { ...opts, owner: world, key: world.stamp() + '^' + max }; world = world.preview(dim, ...ALL, { max }); }
    const slot = opts.slot || 'map', owner = opts.owner || world, home = { ...START, dist: opts.dist || START.dist };
    const key = dim + ':' + (opts.key ?? world.stamp());
    let live = views.get(slot);
    // look: the place to turn to, and from how far, when another map was moved there since this view was last up.
    const turn = c => {
      const k = opts.look;
      // In full screen you go on flying, and end up a little way off with the place in the middle.
      if (k && c.fly && live && document.fullscreenElement === live.stage) {
        const d = k[3] || 30; c.pitch = .65;
        return Object.assign(c, { x: k[0] - Math.sin(c.yaw) * Math.cos(.65) * d, y: k[1] + Math.sin(.65) * d, z: k[2] + Math.cos(c.yaw) * Math.cos(.65) * d });
      }
      if (k && (k[3] || Math.hypot(c.x - k[0], c.z - k[2]) > 1)) Object.assign(c, { fly: false, x: k[0], y: k[1], z: k[2] }, k[3] ? { dist: k[3] } : {});
      return c;
    };
    // A view stays up when blocks change and only rebuilds the chunks that did.
    if (live && live.owner === owner && live.dim === dim && live.key !== key) live.refresh(key, world, opts.cam);
    if (live && live.owner === owner && live.key === key && live.lang === PSE.lang.now.code) {
      if (opts.edit) { live.edit = opts.edit; live.bar(); }
      turn(live.cam); live.wake();
      // Taken out of the page it would stop filling the screen, so a page made meanwhile gets it only once it is left.
      if (document.fullscreenElement && live.stage === document.fullscreenElement) return h('div');
      // One that took over the screen of another is not in its own part of the page yet.
      if (live.stage.parentNode !== live.el) live.el.prepend(live.stage);
      return live.el;
    }
    const same = live && live.owner === owner && live.dim === dim;
    let cam = opts.cam || turn(same ? live.cam : { x: start[0], y: start[1], z: start[2], ...home });
    // Another world chosen in full screen goes on in the same screen: taking its part of the page away would end full screen.
    const kept = live && document.fullscreenElement === live.stage ? live.stage : null;
    // Off the list at once: when the browser gives no 3D for the new one, the old one must not come back.
    live?.drop(); views.delete(slot);
    const cv = h('canvas', { className: 'w3-canvas', tabIndex: 0, role: 'application', 'aria-label': UI.t('world3d.your_world_in_3d_drag_or') });
    const status = h('span', { className: 'dim', role: 'status' });
    const speedText = h('span', {}, '120');
    // One in the menu of full screen, and one under the view in the page.
    const sliders = [], tuning = () => {
      const far = UI.slider(UI.t('world3d.render_distance'), { min: NEAR, max: FAR, name: n => UI.tn('gui.chunks', n), move: n => { distance = n; retune(); }, pick: () => save(distanceKey(), distance) });
      const auto = h('input', { type: 'checkbox', role: 'switch', onchange: () => { distance = auto.checked ? 'auto' : shownNow(); save(distanceKey(), distance); retune(); } });
      const names = QUALITIES(), fine = UI.slider(UI.t('world3d.quality'), { max: names.length - 1, name: i => names[i], lines: true, pick: i => { useQuality(i); save('view3d-quality', quality.id); governor.again(); beat.again(); retune(); } });
      const set = () => { far.set(shownNow()); auto.checked = distance === 'auto'; fine.set(level); };
      sliders.push(set); set();
      return [h('div', { className: 'w3-far' }, far, h('label', { className: 'check' }, auto, UI.t('world3d.auto'))), fine];
    };
    // With a bar, blocks can be edited in full screen: the mouse aims with a cross in the middle, or is let go to use the bar and the handles.
    const tools = opts.edit?.bar ? h('div', { className: 'w3-tools', role: 'group', 'aria-label': UI.t('world3d.tools') }) : null;
    // Full screen has everything there is to build with: what to do with the view, the panel of the page, and the blocks in use.
    const button = (text, onclick) => h('button', { type: 'button', onclick }, text);
    const keyTag = h('p', { className: 'w3-hkey' }), keyText = h('p', { className: 'w3-keys' }), hinted = h('input', { type: 'checkbox', role: 'switch', onchange: () => showKeys(hinted.checked) });
    const hint = on => { hints = on; hinted.checked = on; keyTag.textContent = UI.t(on ? 'world3d.h_hide_keys' : 'world3d.h_show_keys'); stage.classList.toggle('quiet', !on); };
    const showKeys = on => { hint(on); save('view3d-keys', on ? 'on' : 'off'); };
    const extras = tools && h('div', {}), side = tools && h('div', { className: 'w3-side' }), menu = tools && h('div', { className: 'w3-menu' },
      button(UI.t('world3d.continue'), () => grab()), h('div', { className: 'card' }, tuning(), h('label', { className: 'check' }, hinted, UI.t('world3d.shortcuts'))), extras);
    const stage = kept || h('div', { className: 'w3-stage' }), off = new AbortController();
    for (const old of kept ? [...stage.children] : []) if (old.id !== 'toast') old.remove();
    stage.prepend(...[cv, h('i', { className: 'w3-cross', 'aria-hidden': 'true' }), menu, side, keyTag, h('div', { className: 'w3-foot' }, tools, tools
      ? keyText
      : h('p', { className: 'w3-keys' }, UI.parts('world3d.fly_keys', speedText)))].filter(Boolean));
    hint(hints);
    const full = () => document.fullscreenElement === stage;
    const enter = () => {
      if (full()) return grab();
      // Some browsers have no full screen for a part of a page.
      if (!stage.requestFullscreen) return UI.toast(UI.t('world3d.your_browser_would_not_open_full'), 'bad');
      // The mouse is taken before going full screen: a browser gives it only right after a click, and opening full screen uses that click up.
      const open = () => stage.requestFullscreen().catch(() => { if (locked()) document.exitPointerLock(); UI.toast(UI.t('world3d.your_browser_would_not_open_full'), 'bad'); });
      const taken = cv.requestPointerLock?.();
      if (taken?.then) taken.then(open, open); else open();
    };
    const fullBtn = h('button', { type: 'button', onclick: enter, className: 'w3-full' }, UI.t('world3d.full_screen'));
    const el = h('div', { className: 'w3' }, kept ? null : stage,
      h('div', { className: 'row w3-bar' }, fullBtn,
        h('button', { type: 'button', onclick: () => (opts.flat || UI.flatMap)() }, UI.t('world3d.top_view')), status),
      h('div', { className: 'w3-tune' }, tuning()),
      tools ? h('details', { className: 'w3-help' }, h('summary', {}, UI.t('world3d.shortcuts')), h('dl', {}, SHORTCUTS().flatMap(([key, text]) => [h('dt', {}, key), h('dd', {}, text)]))) : null);
    // The knobs and arrows on the box, drawn over the picture.
    const over = tools ? svg('svg', { class: 'w3-handles', 'aria-hidden': 'true' }) : null;
    if (over) stage.append(over);
    // What the holograms say, written over the picture where they float.
    const floating = tools ? h('div', { className: 'w3-names', 'aria-hidden': 'true' }) : null;
    if (floating) stage.append(floating);
    // Edges are not smoothed at any quality: that costs a slow graphics card more than the size of the picture does.
    const gl = cv.getContext('webgl2', { antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
    if (!gl) { el.replaceChildren(h('p', { className: 'note' }, UI.t('world3d.your_browser_has_3d_turned_off'))); return el; }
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
    let multi = null, main, U, AT, atlas, signTex, line, L, lines, maskTex, maskGrid = null, maskBox = null, maskSeen = -1, atlasPixels = null, ready = false, lost = false, inked = 0;
    // Written over every frame.
    const view = new Array(16), eye = [0, 0, 0], sight = new Float64Array(24);
    const pad = h('canvas', { width: 128, height: 64 }), pen = pad.getContext('2d', { willReadFrequently: true });
    function uploadAtlas() {
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, atlas);
      gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 5, gl.RGBA8, 16, 16, PSE.blockTextures.count);
      gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, 0, 16, 16, PSE.blockTextures.count, gl.RGBA, gl.UNSIGNED_BYTE, atlasPixels);
      gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.NEAREST_MIPMAP_LINEAR);
      ready = true;
    }
    // Everything that lives on the graphics context, so a new context can be filled the same way.
    function setup() {
      multi = gl.getExtension('WEBGL_multi_draw');
      main = program(VS, FS); U = n => gl.getUniformLocation(main, n);
      // Asked for once: each asking makes a new object.
      AT = Object.fromEntries(['base', 'tex', 'signs', 'mask', 'useMask', 'maskOrigin', 'maskSize', 'cam', 'sun', 'sunColor', 'skyLight', 'sky', 'fogFrom', 'fogTo', 'zones', 'zoneCount', 'ghost', 'solidOnly'].map(n => [n, U(n)]));
      gl.enable(gl.DEPTH_TEST);
      atlas = gl.createTexture();
      ready = false;
      if (atlasPixels) uploadAtlas();
      // One small picture for each different thing the signs say.
      signTex = gl.createTexture();
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D_ARRAY, signTex);
      gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.RGBA8, 128, 64, MAX_SIGNS);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.activeTexture(gl.TEXTURE0);
      inked = 0;
      line = program(LINE_VS, LINE_FS); L = n => gl.getUniformLocation(line, n); lines = gl.createVertexArray();
      gl.bindVertexArray(lines);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([...CUBE, ...SIDES, ...RINGS]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
      gl.bindVertexArray(null);
      // Which chunks have a mesh of their own, one byte each, so the overview is not drawn inside them.
      maskTex = gl.createTexture();
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, maskTex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.activeTexture(gl.TEXTURE0);
      maskBox = null; maskSeen = -1;
    }
    // How far the farthest corner of the world is from the camera, with a little room.
    let ends = null;
    const edgeOf = () => (ends ? Math.ceil(Math.hypot(Math.max(Math.abs(ends[0] - eye[0]), Math.abs(ends[2] - eye[0])), Math.max(Math.abs(ends[1] - eye[2]), Math.abs(ends[3] - eye[2])), 256) * 1.1) : 0);
    // The grid covers the chunks the world has, up to a limit; beyond it the overview is simply drawn under the detail.
    function fitMask() {
      let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
      for (const e of chunks.entries()) { if (e.x < x0) x0 = e.x; if (e.x > x1) x1 = e.x; if (e.z < z0) z0 = e.z; if (e.z > z1) z1 = e.z; }
      const n = chunks.progress().total;
      ends = x0 > x1 ? null : [x0 * 16, z0 * 16, x1 * 16 + 16, z1 * 16 + 16];
      if (x0 > x1 || (x1 - x0 + 1) * (z1 - z0 + 1) > 4e6) { maskBox = { none: true, n }; return; }
      const w = x1 - x0 + 1, h = z1 - z0 + 1;
      maskBox = { x0, z0, w, h, n };
      maskGrid = new Uint8Array(w * h);
      // One byte a row cell: a width that is not a multiple of 4 is too short for the default row alignment, and the upload would fail.
      const keepAlign = gl.getParameter(gl.UNPACK_ALIGNMENT);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, maskTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, w, h, 0, gl.RED, gl.UNSIGNED_BYTE, maskGrid);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, keepAlign);
      gl.activeTexture(gl.TEXTURE0);
      maskSeen = -1;
    }
    function writeMask() {
      if (!maskBox || maskBox.none) return;
      maskSeen = res.version;
      const { x0, z0, w, h } = maskBox;
      maskGrid.fill(0);
      for (const m of res.list) { const i = (m.z - z0) * w + (m.x - x0); if (i >= 0 && i < maskGrid.length && m.x >= x0 && m.x < x0 + w) maskGrid[i] = 255; }
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, maskTex);
      const keepAlign = gl.getParameter(gl.UNPACK_ALIGNMENT);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, gl.RED, gl.UNSIGNED_BYTE, maskGrid);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, keepAlign);
      gl.activeTexture(gl.TEXTURE0);
    }
    setup();
    const img = new Image();
    img.onload = () => {
      if (dead) return;
      const c = h('canvas', { width: 16, height: img.height }), g = c.getContext('2d', { willReadFrequently: true });
      g.drawImage(img, 0, 0);
      atlasPixels = new Uint8Array(g.getImageData(0, 0, 16, img.height).data.buffer);
      if (!lost) { uploadAtlas(); paint(); }
    };
    img.src = 'data:image/png;base64,' + PSE.blockTextures.png;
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
    let hover = null, gated = {}, zones = [];
    function outline(view) {
      const edit = live.edit;
      if (!edit) return;
      gl.useProgram(line); gl.bindVertexArray(lines);
      gl.uniformMatrix4fv(L('cam'), false, view);
      const cube = (at, ink, grow, size = [1, 1, 1]) => { gl.uniform3fv(L('at'), at); gl.uniform3fv(L('ink'), ink); gl.uniform3fv(L('grow'), size.map(n => n * grow)); gl.drawArrays(gl.LINES, 0, CUBE.length / 3); };
      // A shape that is not built yet can lie over the block pointed at, which is then seen through it.
      if (ghost.drawn) gl.disable(gl.DEPTH_TEST);
      if (hover && (!cam.fly || aiming())) { cube(hover.at, [0, 0, 0], 1.008); cube(hover.at, [1, 1, 1], 1.03); }
      gl.enable(gl.DEPTH_TEST);
      // A generator: red rings around where it works, and the block its items drop in filled in green, through walls as well.
      for (const z of zones) { gl.uniform3fv(L('at'), z.center.map(n => n - .5)); gl.uniform3fv(L('ink'), [1, .15, .15]); for (const more of z.range ? [0, .03, .06] : []) { gl.uniform3fv(L('grow'), [0, 1, 2].map(() => (z.range + more) * 2)); gl.drawArrays(gl.LINES, (CUBE.length + SIDES.length) / 3, RINGS.length / 3); } }
      gl.disable(gl.DEPTH_TEST);
      for (const z of zones) {
        const size = [1, z.tall || 1, 1], at = [z.drop[0], z.drop[1] + (size[1] - 1) / 2, z.drop[2]];
        cube(at, [.1, 1, .2], 1.02, size); cube(at, [.1, 1, .2], 1.05, size);
        gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); gl.uniform1f(L('clear'), .72);
        gl.drawArrays(gl.TRIANGLES, CUBE.length / 3, SIDES.length / 3);
        gl.uniform1f(L('clear'), 0); gl.disable(gl.BLEND);
      }
      gl.enable(gl.DEPTH_TEST);
      // Start and end show through walls, so they are not lost behind a building.
      gl.disable(gl.DEPTH_TEST);
      // Looking for them goes through the whole world, so it is done once for each change and not for every frame.
      if (gated.edit !== edit || gated.key !== live.key) gated = { edit, key: live.key, list: edit.gates() };
      // A frame around a whole block of its kind, thick enough to find from far off. What is worked on, or about to be placed, is filled in as well.
      const frame = (q, fill) => {
        for (const grow of [1.05, 1.08, 1.11, 1.14]) cube(q.at, q.ink, grow, q.size);
        if (!fill) return;
        gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); gl.uniform1f(L('clear'), .78);
        gl.drawArrays(gl.TRIANGLES, CUBE.length / 3, SIDES.length / 3);
        gl.uniform1f(L('clear'), 0); gl.disable(gl.BLEND);
      };
      for (const q of gated.list) frame(q);
      for (const q of edit.ghost?.(hover, aiming())?.marks || []) frame(q, true);
      const chosen = edit.chosen?.();
      if (chosen) frame(chosen, true);
      // Dots from a teleport block to where it sends.
      for (const { from, drop } of zones) if (from) {
        const way = drop.map((n, i) => n - from[i]), n = Math.min(48, Math.floor(Math.hypot(...way) / 1.5));
        for (let k = 1; k < n; k++) for (const grow of [.12, .2]) cube(from.map((p, i) => p + way[i] * k / n), [.1, 1, .2], grow);
      }
      const area = edit.area?.();
      if (area) {
        const [lo, hi] = area, size = hi.map((n, i) => n - lo[i] + 1);
        for (const grow of [1, 1.004]) cube(lo.map((n, i) => n + (size[i] - 1) / 2), [1, .8, .1], grow, size);
        // From the bottom of a building in the air down to the ground, with its outline there.
        const up = edit.high?.();
        if (up?.high > 0) for (const grow of [1, 1.004]) cube([lo[0] + (size[0] - 1) / 2, up.ground + 1 + (lo[1] - up.ground - 1) / 2 - .5, lo[2] + (size[2] - 1) / 2], [1, 1, 1], grow, [size[0], lo[1] - up.ground - 1, size[2]]);
      }
      for (const [point, ink] of [[edit.box.from, [.15, .45, 1]], [edit.box.to, [1, .15, .15]]])
        if (point && point.every(v => v != null)) for (const grow of [1, 1.05, 1.1]) cube(point, ink, grow);
      gl.enable(gl.DEPTH_TEST);
      gl.bindVertexArray(null);
    }
    // The handles of the box: where they are in the world, and where that is on the screen.
    const leave = async () => { try { while (document.fullscreenElement) await document.exitFullscreen(); } catch { /* already out */ } };
    const locked = () => document.pointerLockElement === cv;
    const aiming = () => !!(cam.fly && tools && locked());
    // Whether the pointer is there to point with: always in the page, and in full screen once the mouse is let go.
    const loose = () => !cam.fly || !!(tools && !locked());
    const grab = () => { cv.focus({ preventScroll: true }); cv.requestPointerLock?.()?.catch?.(() => {}); };
    // Whether the mouse goes back to aiming once the block window closes.
    let resume = false, sprint = 0, tapped = 0;
    // After a window closes the mouse goes back to looking around, if that is what it did before.
    const regrab = () => { cv.focus({ preventScroll: true }); if (resume) { resume = false; grab(); } };
    const inventory = () => { if (live.edit.stock) return live.edit.stock(); const slot = tools.querySelector('.slot[aria-current=true]'); if (!slot) return; resume = locked(); if (resume) document.exitPointerLock(); slot.click(); };
    const bar = () => {
      // A slot that is being dragged has to stay, or the drag ends there.
      if (!tools || !full() || UI.sorting()) return;
      tools.replaceChildren(...live.edit.bar(regrab));
      keyText.textContent = (live.edit.keys || '') + KEYS();
      if (live.edit.panel && live.edit.panel.parentNode !== side) side.replaceChildren(live.edit.modes, live.edit.panel);
      if (live.edit.options && live.edit.options.parentNode !== extras) extras.replaceChildren(live.edit.options);
      // The button that was in use may be gone, and the keys have to go on working.
      if (!stage.contains(document.activeElement) && !document.querySelector('dialog[open]')) cv.focus({ preventScroll: true });
    };
    const relock = () => { if (held?.aim) release(false); stage.classList.toggle('aiming', aiming()); ctrl = false; keys.clear(); sprint = 0; hover = pointed = null; paint(); };
    document.addEventListener('pointerlockchange', relock);
    let handles = [], held = null, pointed = null;
    const spot = (p, w, ht) => {
      const [x, y, , d] = [0, 1, 2, 3].map(i => view[i] * p[0] + view[4 + i] * p[1] + view[8 + i] * p[2] + view[12 + i]);
      return d > .1 ? [(x / d + 1) / 2 * w, (1 - y / d) / 2 * ht] : null;
    };
    // The text of a hologram stands a block above its spot and is seen from 64 blocks away, as names are in the game.
    let labels = [];
    const tags = new Map();
    function writeNames() {
      if (!floating) return;
      const w = cv.clientWidth, ht = cv.clientHeight, zoom = Math.hypot(view[1], view[5], view[9]) * ht / 2, used = new Set();
      labels = [];
      for (const x of live?.edit?.names?.(hover, aiming()) || []) {
        const at = [x.pos[0], x.pos[1] + 1.1, x.pos[2]], far = Math.hypot(...at.map((n, i) => n - eye[i])), p = far < Math.max(x.far || 64, cam.fly ? 0 : cam.dist * 1.5) && spot(at, w, ht);
        if (!p || p[0] < -400 || p[0] > w + 400 || p[1] < -50 || p[1] > ht + 50) continue;
        const key = x.name + '|' + x.pos.join();
        let el = tags.get(key);
        if (!el) { tags.set(key, el = h('span', {}, x.icon ? UI.icon(x.icon) : null, UI.colored(x.name))); floating.append(el); }
        el.classList.toggle('chosen', !!x.chosen); el.classList.toggle('ghost', !!x.ghost);
        // The name of a player or mob is a label and stays small up close. A hologram grows as it does in the game.
        const size = Math.round(Math.max(x.icon ? 12 : 9, Math.min(x.icon ? 24 : 120, zoom * .25 / far)));
        if (el.size !== size) el.style.fontSize = (el.size = size) + 'px'; el.style.transform = `translate(-50%,-50%) translate(${p[0]}px,${p[1]}px)`; el.style.zIndex = String(1000 - Math.round(far));
        used.add(key); if (!x.ghost) labels.push({ x, el, far, spot: p, size });
      }
      for (const [key, el] of tags) if (!used.has(key)) { el.remove(); tags.delete(key); }
      const on = aiming() && named();
      for (const q of labels) q.el.classList.toggle('on', q === on);
    }
    // The hologram in the middle of the picture, unless a block is in front of it.
    const named = e => {
      const r = e && cv.getBoundingClientRect(), x = e ? e.clientX - r.left : cv.clientWidth / 2, y = e ? e.clientY - r.top : cv.clientHeight / 2, { eye: from } = rayAt(e), wall = hover ? Math.hypot(...hover.at.map((n, i) => n + .5 - from[i])) - .9 : Infinity;
      return labels.filter(q => q.far < wall && Math.abs(q.spot[1] - y) < q.size * .8 && Math.abs(q.spot[0] - x) < q.el.offsetWidth / 2 + 4).sort((a, b) => a.far - b.far)[0] || null;
    };
    function knobs() {
      if (!over) return;
      const area = (loose() || aiming()) && live.edit?.drag && live.edit.area(), w = cv.clientWidth, ht = cv.clientHeight;
      handles = area ? PSE.handles.list(...area, cam.fly ? Math.max(12, Math.hypot(...eye.map((n, i) => n - (area[0][i] + area[1][i] + 1) / 2))) : cam.dist, live.edit.sides) : [];
      // While the mouse looks around, the handle in the middle of the picture is the one a left click takes hold of.
      for (const q of handles) q.spot = spot(q.at, w, ht);
      if (aiming() && !held) { pointed = handles.length ? grabbed(null) : null; if (pointed) hover = null; }
      const parts = [], same = q => q && q.kind === held?.kind && q.axis === held.axis && q.side === held.side;
      for (const q of handles) {
        const p = q.spot, from = q.from && spot(q.from, w, ht);
        if (!p || (q.from && !from)) { q.spot = null; continue; }
        const name = `${q.kind} a${q.axis}${same(q) || (!held && pointed && q.kind === pointed.kind && q.axis === pointed.axis && q.side === pointed.side) ? ' on' : ''}`;
        if (q.kind === 'side') { parts.push(svg('rect', { class: name, x: p[0] - 7, y: p[1] - 7, width: 14, height: 14 })); continue; }
        const a = Math.atan2(p[1] - from[1], p[0] - from[0]), at = (r, t) => `${p[0] + Math.cos(a + t) * r},${p[1] + Math.sin(a + t) * r}`;
        parts.push(svg('line', { class: name, x1: from[0], y1: from[1], x2: p[0], y2: p[1] }), svg('polygon', { class: name, points: [at(13, 0), at(11, 2.4), at(11, -2.4)].join(' ') }));
      }
      const up = area && live.edit.high?.();
      if (up?.high > 0) {
        // Beside the line down that is nearest on the screen.
        const [lo, hi] = area, q = [[lo[0], lo[2]], [hi[0] + 1, lo[2]], [lo[0], hi[2] + 1], [hi[0] + 1, hi[2] + 1]].map(([x, z]) => spot([x, (lo[1] + up.ground + 1) / 2, z], w, ht)).filter(Boolean).sort((a, b) => b[1] - a[1])[0];
        if (q) { const t = svg('text', { x: Math.min(w - 190, Math.max(8, q[0] + 10)), y: Math.max(24, Math.min(ht - 10, q[1] + 6)) }); t.textContent = UI.tn('world3d.above_ground', up.high); parts.push(t); }
      }
      if (held && area) {
        const [lo, hi] = area, t = svg('text', { x: Math.min(w - 150, Math.max(8, held.x + 18)), y: Math.max(24, held.y - 14) });
        t.textContent = held.kind === 'side' ? hi.map((n, i) => n - lo[i] + 1).join(' x ') : `X ${lo[0]}  Y ${lo[1]}  Z ${lo[2]}`;
        parts.push(t);
      }
      over.replaceChildren(...parts);
    }
    const grabbed = e => {
      const r = cv.getBoundingClientRect(), reach = !e ? 22 : e.pointerType === 'touch' ? 24 : 15, x = e ? e.clientX - r.left : r.width / 2, y = e ? e.clientY - r.top : r.height / 2;
      let best = null, d = reach;
      for (const q of handles) { const n = q.spot ? Math.hypot(q.spot[0] - x, q.spot[1] - y) : d; if (n < d) { d = n; best = q; } }
      return best;
    };
    const lined = (e, q) => { const { eye, dir } = rayAt(e); return PSE.handles.along(eye, dir, q.at, q.axis); };
    // Takes the side or the box that is held along to where the pointer, or the middle of the picture, is.
    function pull(e = null) {
      const s = lined(e, held), H = PSE.handles;
      if (s == null) return;
      held.n = Math.round(s - held.start);
      live.edit.drag(...(held.kind === 'side' ? H.resize(...held.area, held.axis, held.side, held.n) : H.shift(...held.area, held.axis, held.n)), false);
    }
    // Puts the box in the middle of the view, big enough to work on.
    function frame() {
      const area = live.edit?.area?.();
      if (area) { const [lo, hi] = area; const far = Math.max(20, Math.min(2500, 8 + 1.9 * Math.max(...hi.map((n, i) => n - lo[i] + 1)))), cp = Math.cos(cam.pitch);
        // While flying the camera itself goes there, looking the way it does.
        const back = cam.fly ? [-Math.sin(cam.yaw) * cp, Math.sin(cam.pitch), Math.cos(cam.yaw) * cp].map(n => n * far) : [0, 0, 0];
        ['x', 'y', 'z'].forEach((c, i) => { cam[c] = (lo[i] + hi[i] + 1) / 2 + back[i]; });
        if (!cam.fly) cam.dist = far;
      }
      paint();
    }
    // Keys move the box a block at a time; the shape in it is made again once they rest.
    let resting = 0;
    const settle = () => { if (!resting) return; clearTimeout(resting); resting = 0; const area = live.edit?.area?.(); if (area) act(() => live.edit.drag(...area, true)); };
    // The page can be drawn again by what a key or a drag does, and the keyboard should stay here.
    const act = fn => { const had = document.activeElement === cv; fn(); if (had && cv.isConnected) cv.focus({ preventScroll: true }); };
    // Without a pointer it is the middle of the picture.
    function rayAt(e) {
      if (!e) return PSE.mesh.ray(cam, 0, 0, 1);
      const r = cv.getBoundingClientRect();
      return PSE.mesh.ray(cam, (e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2, r.width / r.height);
    }
    function aim(e) {
      const { eye, dir } = rayAt(e);
      return PSE.mesh.pick((x, y, z) => y >= 0 && y < 256 && world.get(dim, x, y, z).id !== 0, eye, dir, e ? cam.dist + 1300 : 300);
    }
    // What a placed block needs to turn the right way: where you look, and how far up the side of the block that is, 0 to 1.
    const met = hit => {
      const { eye, dir } = rayAt(null), i = hit.face.findIndex(n => n), far = i < 0 ? 0 : (hit.at[i] + (hit.face[i] > 0 ? 1 : 0) - eye[i]) / dir[i];
      const spot = hit.at.map((n, k) => eye[k] + dir[k] * far - n);
      return { ...hit, look: dir, spot, high: spot[1] };
    };
    let queued = false, dead = false, chunks = null;
    let drawnAt = -1e9, askedAt = 0, passedBy = 0, turnedTo = NaN;
    // Nearest first, so what is behind is thrown away before it is coloured in.
    let sorted = [], sortedAt = { x: 1e9, y: 0, z: 0, version: -1 };
    function nearFirst() {
      if (sortedAt.version === res.version && Math.hypot(eye[0] - sortedAt.x, eye[1] - sortedAt.y, eye[2] - sortedAt.z) < 12) return sorted;
      sortedAt = { x: eye[0], y: eye[1], z: eye[2], version: res.version };
      // The order of last time is nearly right, and sorting a nearly sorted list takes far less than sorting from nothing.
      sorted = sorted.filter(m => !m.gone);
      for (const m of res.list) if (!m.ordered) { m.ordered = true; sorted.push(m); }
      for (const m of sorted) m.away = (m.x * 16 + 8 - eye[0]) ** 2 + (m.z * 16 + 8 - eye[2]) ** 2;
      return sorted.sort((a, b) => a.away - b.away);
    }
    // Which parts of the chunks can be seen from here, worked out again when the camera is in another cube of 16 blocks. While flying a mesh
    // changes nearly every frame: that waits a moment, as a new mesh is drawn whole until then, unless it can bring something into sight.
    let looked = '', lookedAt = { version: -1, opened: -1, time: 0 }, lookTimer = 0;
    function findSeen(t) {
      const at = eye.map(v => Math.floor(v)), cube = at.map(v => v >> 4).join();
      // From inside a block nothing is hidden: there you look through the ground.
      const within = at[1] >= 0 && at[1] < 256 && !!world.get && PSE.mesh.opaque[world.get(dim, ...at)?.id || 0] === 1, now = cube + within;
      if (now === looked && res.opened === lookedAt.opened) {
        if (res.version === lookedAt.version) return;
        // The last change still gets its look when nothing else is being drawn.
        if (t - lookedAt.time < 250) { lookTimer ||= setTimeout(() => { lookTimer = 0; if (!dead) paint(); }, 250); return; }
      }
      looked = now; lookedAt = { version: res.version, opened: res.opened, time: t };
      const list = [];
      for (const slots of res.byKey.values()) list.push(slots[0] || slots[1]);
      if (within) for (const m of list) m.sight = 65535; else PSE.caves.look(list, eye);
      for (const slots of res.byKey.values()) if (slots[0] && slots[1]) slots[1].sight = slots[0].sight;
    }
    // Tiles of the overview with a mesh over every chunk have nothing left to show.
    let coveredAt = '';
    function cover() {
      const now = res.version + ':' + ovl.version;
      if (now === coveredAt || !overviewState) return;
      coveredAt = now;
      // Counted by number, not by name: this runs for every mesh that comes or goes.
      const n = new Map(), size = config.tile, at = (tx, tz) => tx * 1048576 + tz;
      for (const slots of res.byKey.values()) { const m = slots[0] || slots[1], k = at(Math.floor(m.x / size), Math.floor(m.z / size)); n.set(k, (n.get(k) || 0) + 1); }
      for (const m of ovl.list) m.covered = n.get(at(m.x / size, m.z / size)) === overviewState.tiles.get(m.key.slice(1))?.chunks.size;
    }
    // Only what can show up is drawn: not what is behind or beside the camera, not faces turned away, not what the fog hides.
    function drawMeshes(list, planes, far, glass, cam = view, from = eye, away = false) {
      const now = [];
      for (let i = 0; i < list.length; i++) {
        const m = list[i];
        if (!m.seen || (glass && !m.glass)) continue;
        const n = PSE.mesh.ranges(m.parts, planes, cam, from, far, glass, m.sight, m.box);
        if (!n) continue;
        const { page } = m, drawn = PSE.mesh.drawn, start = m.first * 6;
        // Glass has to stay in order, so there only neighbours in the list go together. The rest is gathered by the buffer it is in, and so is
        // glass far away.
        if (glass && !away && now.length && (now.length > 1 || now[0] !== page)) flush(now);
        if (!page.n) now.push(page);
        if (page.n + n > page.counts.length) for (const k of ['counts', 'offsets']) { const more = new Int32Array((page.n + n) * 2); more.set(page[k]); page[k] = more; }
        for (let r = 0; r < n; r++) { page.offsets[page.n] = (start + drawn[r * 2]) * 4; page.counts[page.n++] = drawn[r * 2 + 1]; }
      }
      if (away) {
        // Water that far is solid. It goes first and does hide things, so nothing behind it is drawn over glass in front of it. In which order
        // other glass there covers glass can hardly be seen.
        gl.uniform1i(AT.solidOnly, 1); gl.depthMask(true);
        flush(now, true);
        gl.uniform1i(AT.solidOnly, 0); gl.depthMask(false);
      }
      flush(now);
      gl.bindVertexArray(null);
    }
    // With again, the same is drawn once more after.
    function flush(pages, again = false) {
      for (const p of pages) {
        gl.uniform2f(AT.base, p.base[0], p.base[1]);
        gl.bindVertexArray(p.vao);
        if (multi) { multi.multiDrawElementsWEBGL(gl.TRIANGLES, p.counts, 0, gl.UNSIGNED_INT, p.offsets, 0, p.n); stats.draws++; } else {
          for (let r = 0; r < p.n; r++) gl.drawElements(gl.TRIANGLES, p.counts[r], gl.UNSIGNED_INT, p.offsets[r]);
          stats.draws += p.n;
        }
        if (!again) p.n = 0;
      }
      if (!again) pages.length = 0;
    }
    // What is not built yet: it is drawn see-through over the world, and is no part of it. Its meshes start at 0, 0, 0, so moving it needs no new ones.
    const ghost = { s: null, at: null, key: '', set: null, timer: 0, drawn: false }, ghostView = new Array(16), ghostEye = [0, 0, 0];
    function drawGhost(mist) {
      let far = mist.to;
      const now = live?.edit?.ghost?.(hover, aiming()) || null;
      ghost.drawn = !!now;
      if (!now) { if (ghost.s) { clearTimeout(ghost.timer); laying.start([]); ghost.s = null; ghost.key = ''; clearGhost(); } return; }
      const { s, at } = now, key = at + '|' + live.key;
      if (s !== ghost.s) { ghost.s = s; ghost.key = key; layGhost(at); }
      // Moved, or something was built: what is in the world already is left out of it, once things rest.
      else if (key !== ghost.key) { ghost.key = key; clearTimeout(ghost.timer); ghost.timer = setTimeout(() => layGhost(at), 200); }
      if (!ghost.set?.list.length) return;
      for (let i = 0; i < 12; i++) ghostView[i] = view[i];
      for (let i = 0; i < 4; i++) ghostView[12 + i] = view[i] * at[0] + view[4 + i] * at[1] + view[8 + i] * at[2] + view[12 + i];
      for (let i = 0; i < 3; i++) ghostEye[i] = eye[i] - at[i];
      const planes = PSE.mesh.planes(ghostView), list = ghost.set.list;
      for (const m of list) m.seen = PSE.mesh.seen(planes, m.box);
      gl.useProgram(main);
      gl.uniformMatrix4fv(AT.cam, false, ghostView);
      gl.uniform1i(AT.zoneCount, 0); gl.uniform1i(AT.useMask, 0); gl.uniform1f(AT.ghost, now.clear ? (now.strong ? .85 : .55) : 1);
      // The fog that hides land far off does not hide this: it has to be seen to be put in its place.
      far = 1e5; gl.uniform1f(AT.fogFrom, far); gl.uniform1f(AT.fogTo, far * 2);
      gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(-1, -2);
      // First only how near it is, so that just the front of it is seen, and not the inside.
      gl.colorMask(false, false, false, false); drawMeshes(list, planes, far, false, ghostView, ghostEye); gl.colorMask(true, true, true, true);
      gl.depthFunc(gl.LEQUAL); gl.depthMask(false);
      gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
      drawMeshes(list, planes, far, false, ghostView, ghostEye);
      drawMeshes(list, planes, far, true, ghostView, ghostEye);
      gl.disable(gl.BLEND); gl.depthMask(true); gl.depthFunc(gl.LESS);
      gl.disable(gl.POLYGON_OFFSET_FILL);
      gl.uniform1f(AT.ghost, 0); gl.uniformMatrix4fv(AT.cam, false, view); gl.uniform1f(AT.fogFrom, mist.from); gl.uniform1f(AT.fogTo, mist.to);
    }
    const clearGhost = () => { for (const m of [...ghost.set?.list || []]) ghost.set.drop(m.key, 0); };
    // Built in columns of 16 by 16 by the workers, as a building can be millions of blocks.
    const laying = PSE.meshJobs.pieces(workers, {
      take: ([x, z]) => PSE.meshJobs.piece(world, dim, ghost.s, ghost.at, x, z, sign),
      show([x, z], split) {
        if (dead || lost) return;
        ghost.set ||= PSE.stream.residency(gl, new PSE.stream.Ledger(1e12), { name: slot + ':ghost', rank: () => null });
        const key = x + ',' + z;
        if (split) ghost.set.put(key, 0, split, [x, 0, z, x + 16, ghost.s.h + 1, z + 16]); else ghost.set.drop(key, 0);
        paint();
      },
      // The one that was there stays until each part of it has been made anew, so a turned building is never gone for a moment.
      finished() {
        for (const m of [...ghost.set?.list || []]) { const [x, z] = m.key.split(',').map(Number); if (x >= ghost.s.w || z >= ghost.s.l) ghost.set.drop(m.key, 0); }
        paint();
      },
    });
    function layGhost(at) {
      const { s } = ghost, todo = [];
      ghost.at = at;
      for (let x = 0; x < s.w; x += 16) for (let z = 0; z < s.l; z += 16) todo.push([x, z]);
      clearTimeout(ghost.timer); laying.start(todo);
    }
    function draw(t) {
      const fps = beat.fps(quality);
      if (!pace.due(t, drawnAt, fps)) { passedBy ||= t - drawnAt; requestAnimationFrame(draw); return; }
      queued = false;
      if (dead || !ready || lost) return;
      // With one frame asked for right after another, the time between them is what a frame takes. Else it is only how long nothing happened.
      const between = askedAt - drawnAt < 20 ? pace.spent(t - drawnAt, passedBy, fps) : 0;
      beat.frame(between, quality);
      drawnAt = t; passedBy = 0;
      catchUp();
      // One buffer a frame, until there is nothing left to put together.
      if (res.tidy()) paint();
      const w = cv.clientWidth, ht = cv.clientHeight;
      if (!w) return;
      const [pw, ph] = pace.size(w, ht, quality, devicePixelRatio);
      if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; }
      gl.viewport(0, 0, pw, ph);
      gl.clearColor(...SKY, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw), cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
      // The camera's own directions: right is (cy, 0, sy), up is (ux, cp, uz) and back is (zx, sp, zz).
      const zx = -sy * cp, zz = cy * cp, ux = sy * sp, uz = -cy * sp;
      const at = [cam.x + zx * cam.dist, cam.y + sp * cam.dist, cam.z + zz * cam.dist];
      if (at.some((v, i) => v !== eye[i]) || cam.yaw !== turnedTo) { movedAt = performance.now(); turnedTo = cam.yaw; }
      eye[0] = at[0]; eye[1] = at[1]; eye[2] = at[2];
      const mist = mistAt(cam, eye, edgeOf()), near = cam.fly ? .1 : 1, far = Math.max(6000, mist.to), f = 1 / Math.tan(.5), A = (far + near) / (near - far), D = 2 * far * near / (near - far), fx = f * ht / w;
      const tx = -(cy * eye[0] + sy * eye[2]), ty = -(ux * eye[0] + cp * eye[1] + uz * eye[2]), tz = -(zx * eye[0] + sp * eye[1] + zz * eye[2]);
      gl.useProgram(main);
      gl.uniform1i(AT.tex, 0); gl.uniform1i(AT.signs, 1); gl.uniform1i(AT.mask, 2);
      view[0] = fx * cy; view[1] = f * ux; view[2] = A * zx; view[3] = -zx;
      view[4] = fx * 0; view[5] = f * cp; view[6] = A * sp; view[7] = -sp;
      view[8] = fx * sy; view[9] = f * uz; view[10] = A * zz; view[11] = -zz;
      view[12] = fx * tx; view[13] = f * ty; view[14] = A * tz + D; view[15] = -tz;
      gl.uniformMatrix4fv(AT.cam, false, view);
      gl.uniform3fv(AT.sun, SUN);
      gl.uniform3fv(AT.sunColor, SUN_COLOR);
      gl.uniform3fv(AT.skyLight, SKY_LIGHT);
      gl.uniform3fv(AT.sky, SKY);
      gl.uniform1f(AT.fogFrom, mist.from); gl.uniform1f(AT.fogTo, mist.to);
      if (aiming()) { if (held) pull(); hover = held ? null : aim(null); }
      zones = live?.edit?.zones?.(hover, aiming(), eye) || [];
      gl.uniform1i(AT.zoneCount, zones.length);
      if (zones.length) gl.uniform4fv(AT.zones, zones.flatMap(z => [...z.center, z.range]));
      // What the camera can see is worked out once, for both passes.
      const planes = PSE.mesh.planes(view, sight);
      lastPlanes = planes;
      const list = nearFirst(), lakes = ovl.list;
      cover(); findSeen(t);
      for (let i = 0; i < list.length; i++) list[i].seen = PSE.mesh.seen(planes, list[i].box);
      for (let i = 0; i < lakes.length; i++) lakes[i].seen = !lakes[i].covered && PSE.mesh.seen(planes, lakes[i].box);
      // Faces that point away from the camera are never seen, so they are not shaded.
      gl.enable(gl.CULL_FACE);
      // The overview is pushed back a little, so wherever detail exists it wins.
      // The overview is not drawn inside chunks that have a mesh of their own: its solid columns would show through every gap in a thin statue.
      // Chunks that gather in slices, or an edit that makes new ones, change the area the grid has to cover.
      if (!maskBox || maskBox.n !== chunks.progress().total) fitMask();
      if (!maskBox.none && maskSeen !== res.version) writeMask();
      gl.uniform1i(AT.useMask, 0);
      drawMeshes(list, planes, mist.to, false);
      gl.uniform1i(AT.useMask, maskBox.none ? 0 : 1);
      if (!maskBox.none) gl.uniform2i(AT.maskOrigin, maskBox.x0, maskBox.z0), gl.uniform2i(AT.maskSize, maskBox.w, maskBox.h);
      gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(2, 8);
      drawMeshes(lakes, planes, mist.to, false);
      gl.disable(gl.POLYGON_OFFSET_FILL);
      gl.uniform1i(AT.useMask, 0);
      // Glass goes last and blends with what is behind it, without hiding anything itself.
      gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); gl.depthMask(false);
      const panes = glassOrder(), limit = (224 * Math.hypot(1, Math.tan(.5), Math.tan(.5) * w / ht) + 20) ** 2;
      let n = 0; while (n < panes.length && panes[n].behind > limit) n++;
      if (n) drawMeshes(panes.slice(0, n), planes, mist.to, true, view, eye, true);
      drawMeshes(n ? panes.slice(n) : panes, planes, mist.to, true);
      gl.disable(gl.BLEND); gl.depthMask(true);
      drawGhost(mist);
      outline(view);
      knobs();
      writeNames();
      stats.frames++;
      // How soon the screen is ready for another one tells how heavy this one was, also when nothing more has to be drawn. The browser can let the
      // card fall behind without that showing, so while moving the time between frames counts as well.
      if (distance === 'auto') requestAnimationFrame(next => { if (!dead && !document.hidden && governor.frame(Math.max(next - t, between))) { save('view3d-step', governor.step); retune(); } });
      moved();
    }
    const paint = () => { if (!queued) { queued = true; askedAt = performance.now(); requestAnimationFrame(draw); } };
    // What is on the card: for each chunk its mesh at level 0 and 1, and the overview tiles. They are put on the card before the ones they
    // replace are let go, so the picture never has a hole.
    let tuned = level, lastPlanes = null, lastScan = { x: 1e9, z: 1e9, at: 0 }, scanTimer = 0, tileTimer = 0, overviewState = null;
    const stats = { frames: 0, draws: 0, scans: 0, wanted: 0, tileBuilds: 0, lostContext: 0 };
    const dist = m => Math.hypot(m.x * 16 + 8 - eye[0], (m.high || 0) / 2 - eye[1], m.z * 16 + 8 - eye[2]);
    const res = PSE.stream.residency(gl, ledger, {
      name: slot,
      // Hidden views give theirs up first, then the farthest.
      rank: m => dist(m) + (hiddenNow() ? 1e9 : 0),
      lost: (key, level) => chunks?.evicted(key, level),
    });
    const ovl = PSE.stream.residency(gl, overviewLedger, { name: slot + ':overview', rank: () => null });
    const hiddenNow = () => !cv.isConnected || el.hidden;
    // Glass and water blend over what was drawn before them, so the farthest go first. They are put in order again when the camera has moved a little.
    let glassed = [], glassAt = { version: -1, x: 1e9, z: 0 };
    function glassOrder() {
      if (glassAt.version === res.version && Math.hypot(eye[0] - glassAt.x, eye[2] - glassAt.z) < 4) return glassed;
      glassAt = { version: res.version, x: eye[0], z: eye[2] };
      glassed = glassed.filter(m => !m.gone);
      for (const m of res.list) if (m.glass && !m.listed) { m.listed = true; glassed.push(m); }
      for (const m of glassed) m.behind = (m.x * 16 + 8 - eye[0]) ** 2 + (m.z * 16 + 8 - eye[2]) ** 2;
      return glassed.sort((a, b) => b.behind - a.behind);
    }
    function remove(c, level) {
      const key = c.x + ',' + c.z;
      if (level == null) { res.drop(key, 0); res.drop(key, 1); } else res.drop(key, level);
      paint();
    }
    function show(c, { split, box, links }, index, level = 0) {
      const key = c.x + ',' + c.z;
      let high = 0;
      for (const t of c.tops) if (t > high) high = t;
      res.put(key, level, split, box, { links, slices: Math.ceil(box[4] / 16), x: c.x, z: c.z, high });
      // Going from detail to flat colour: the flat mesh is in place, so the detailed one can go. Going the other way is done by the view.
      if (level === 1 && res.get(key, 0) && (targets.get(key) ?? 2) >= 1) { res.drop(key, 0); chunks.evicted(key, 0); }
      if (level === 0 && res.get(key, 1)) { res.drop(key, 1); chunks.evicted(key, 1); }
      paint();
    }
    // Is this chunk still wanted at that level? An answer for a chunk the camera has left is not drawn.
    function keep(e, level) {
      if (!lastPlanes) return true;
      return (targets.get(e.key) ?? 2) <= level;
    }
    // The level the last scan meant every chunk in reach to have.
    let targets = new Map();
    const inView = e => !lastPlanes || PSE.mesh.seen(lastPlanes, [e.x * 16, 0, e.z * 16, e.x * 16 + 16, e.high + 2, e.z * 16 + 16]);
    // What the camera wants built, and what it can let go of. Runs when the camera moved, and while work is waiting.
    function scan() {
      scanTimer = 0;
      // Nothing is known about where the camera is until the first frame has been drawn; drawing asks for the scan.
      if (dead || lost || !chunks || !lastPlanes) return;
      if (hiddenNow()) return trimHidden();
      stats.scans++; ledger.limit = config.budget;
      lastScan = { x: eye[0], z: eye[2], at: performance.now() };
      // Average mesh sizes so far say how many more fit in the budget.
      let n0 = 0, b0 = 0, n1 = 0, b1 = 0;
      for (const m of res.list) { if (m.level === 0) { n0++; b0 += m.bytes; } else { n1++; b1 += m.bytes; } }
      const list = PSE.stream.plan(chunks.entries(), eye, e => (chunks.empty(e) ? 0 : res.level(e.key)), inView, config, e => chunks.empty(e) || !!res.get(e.key, 1), { reach: mistAt(cam, eye, edgeOf()).detail, size: (e, level) => e.bytes[level], avg0: n0 > 20 ? b0 / n0 : 0, avg1: n1 > 20 ? b1 / n1 : 0 });
      targets = list.levels;
      stats.wanted = list.length;
      const before = chunks.stats().taken;
      chunks.want(list);
      progress();
      // Detail the camera has gone far from goes, once the overview or flat mesh below it is in place.
      for (const [key, slots] of [...res.byKey]) {
        const m = slots[0] || slots[1], level = targets.get(key) ?? 2;
        if (level === 2 && overviewReady(m)) { res.drop(key, 0); res.drop(key, 1); chunks.evicted(key, 0); chunks.evicted(key, 1); } else if (level === 1 && slots[0] && slots[1]) { res.drop(key, 0); chunks.evicted(key, 0); }
      }
      ledger.trim(config);
      progress();
      paint();
      // More is wanted than one round holds: look again soon, drawing or not.
      const left = chunks.stats();
      if (list.length >= config.queue && (left.queued + left.inFlight || left.taken !== before) && !scanTimer) scanTimer = setTimeout(scan, 200);
    }
    // A hidden view keeps its overview and gives the rest back. Coming back shows it again from the cache.
    function trimHidden() {
      for (const [key] of [...res.byKey]) { res.drop(key, 0); res.drop(key, 1); chunks.evicted(key, 0); chunks.evicted(key, 1); }
      chunks.want([]);
    }
    const overviewReady = m => { const t = overviewState?.tileOf(m); return !t || t.have === true; };
    // The overview is built a tile at a time between frames, nearest to the camera first.
    function growOverview() {
      clearTimeout(tileTimer); tileTimer = 0;
      if (dead || lost || !overviewState) return;
      // Not on the page yet, or hidden: look again shortly.
      if (hiddenNow()) { tileTimer = setTimeout(growOverview, 250); return; }
      if (!land.off) return land.pump();
      // Without workers it is built here. Chunks near the camera come first: while they are being built the overview takes a small share of each moment.
      const busy = chunks && (chunks.stats().queued || chunks.stats().inFlight);
      const todo = overviewState.pending(eye[0], eye[2]), end = performance.now() + (busy ? 4 : 10);
      let n = 0;
      while (todo.length && (n === 0 || performance.now() < end)) {
        const t = todo.shift();
        n++;
        if (settled(t, overviewState.build(t))) { todo.length = 0; break; }
      }
      paint();
      if (todo.length || overviewState.pending(0, 0).length) tileTimer = setTimeout(growOverview, busy ? 24 : 16);
      else finished();
    }
    // Puts a tile on the card. Says whether all of them have to be made again.
    function settled(t, built) {
      const key = 'T' + t.key;
      stats.tileBuilds++;
      ovl.drop(key, 0);
      if (built) ovl.put(key, 0, built.split, built.box, { x: t.tx * config.tile, z: t.tz * config.tile, high: 0, step: overviewState.step });
      // Judge by the tiles built at this size so far: if the whole would not fit the share, go coarser now, before more is built.
      const mine = ovl.list.filter(m => m.step === overviewState.step);
      if (mine.length >= 3 && mine.reduce((n, m) => n + m.bytes, 0) / mine.length * overviewState.tiles.size > config.overview && overviewState.coarser()) return true;
      return false;
    }
    function finished() {
      // Done at this size and over the overview's share of the card: go coarser and build the tiles again.
      if (ovl.bytes() > config.overview * 1.2 && overviewState.coarser()) tileTimer = setTimeout(growOverview, 16);
    }
    // The same in the workers. A tile that is out holds the land it was made from, so an answer about land that changed since is not used.
    const land = PSE.meshJobs.land(workers, {
      ready: () => { if (dead || lost || !overviewState || hiddenNow()) return false; for (const t of overviewState.tiles.values()) if (t.have === null) return true; return false; },
      next() { const [tile] = overviewState.pending(eye[0], eye[2]); if (!tile) return null; const item = { tile, land: overviewState.landOf(tile) }; tile.have = item; return item; },
      failed(tile, item) { if (tile.have === item) tile.have = null; },
      done(tile, split, item) {
        if (tile.have !== item) return;
        if (dead || lost) { tile.have = null; return; }
        settled(tile, overviewState.finish(tile, split));
        paint();
        if (![...overviewState.tiles.values()].some(t => t.have !== true)) finished();
      },
      local: () => growOverview(),
    });
    const cellSize = () => { const n = [...chunks.entries()].length; return quality.whole ? (n > 32768 ? 4 : n > 8192 ? 2 : 1) : n > 8192 ? 8 : n > 2048 ? 4 : 1; };
    // Another quality has another share for the overview.
    function resizeOverview() {
      const step = cellSize();
      if (!overviewState || lost) return;
      if (overviewState.step !== step) { overviewState.resize(step); clearTimeout(tileTimer); growOverview(); } else finished();
    }
    function startOverview() {
      if (!chunks) return;
      overviewState = PSE.stream.overview(world, dim, { color: PSE.lod.faceColor, tile: config.tile, step: cellSize(), signature: c => world.signature?.(dim, c.x, c.z) });
      growOverview();
    }
    // Called every frame, and keeps scanning going while the camera moves.
    function moved() {
      if (scanTimer || !chunks) return;
      const now = performance.now(), far = Math.hypot(eye[0] - lastScan.x, eye[2] - lastScan.z);
      if (far > 32 || (far > 4 && now - lastScan.at > 250)) scanTimer = setTimeout(scan, 0);
      // The last bit of a movement gets its look too, as nothing is drawn after it.
      else if (far > 4) scanTimer = setTimeout(scan, 250 - (now - lastScan.at)); else if (now - lastScan.at > 600) scanTimer = setTimeout(scan, 250);
    }
    // Shown while chunks near the camera are still being built.
    function progress() {
      const q = chunks?.stats(), text = q && (q.queued || q.inFlight) ? UI.t('world3d.loading_nearby_blocks') : '';
      if (status.textContent !== text) status.textContent = text;
    }
    function refresh(next, nextWorld, nextCam) {
      world = nextWorld;
      if (nextCam) cam = live.cam = nextCam;
      live.key = next; hover = null;
      chunks.refresh(world);
      // Tiles whose chunks changed are built again; the old ones stay up until then.
      if (overviewState) {
        overviewState.read(world);
        // Ground that an undo took away must not stay up.
        for (const k of overviewState.emptied()) ovl.drop('T' + k, 0);
        clearTimeout(tileTimer); growOverview();
      }
      lastScan.at = 0; scanTimer || (scanTimer = setTimeout(scan, 0));
    }
    let pivot = null, drag = null, speed = 120, flying = 0;
    // As fast as in creative mode: 11 blocks a second, and 120 with Ctrl and W held or after two quick taps of W. Ctrl on its own does nothing: it is also the start of Ctrl+Z.
    let ctrl = false;
    const sprinting = () => keys.has('KeyW') && (ctrl || !!sprint);
    const keys = new Set(), FLY_KEYS = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'ShiftLeft', 'ShiftRight'];
    // Flying is the same camera with no distance to its target, so it starts and ends where you are looking from.
    function setFly(on) {
      const cp = Math.cos(cam.pitch), dir = [Math.sin(cam.yaw) * cp, -Math.sin(cam.pitch), -Math.cos(cam.yaw) * cp];
      const d = on ? -cam.dist : 40;
      pace.turned(cam, [cam.x, cam.y, cam.z].map((n, i) => n - dir[i] * cam.dist));
      cam.x += dir[0] * d; cam.y += dir[1] * d; cam.z += dir[2] * d;
      cam.dist = on ? 0 : 40; cam.fly = on;
      if (!on) cam.pitch = Math.max(.08, cam.pitch);
      // More of the land may be in sight from here, or less, also when the eye stayed where it was.
      ctrl = false; keys.clear(); lastScan.at = 0; paint();
    }
    // What changed in full screen shows on the page once it is left.
    const gone = () => { live.edit?.left?.(); if (UI.late) { UI.late = false; UI.render(); } };
    // Full screen is where you fly. Leaving it, by Esc or any other way, gives the normal camera back.
    const screened = () => {
      if (full() === !!cam.fly) { if (!document.fullscreenElement) gone(); return bar(); }
      setFly(full());
      if (!full()) { if (held) release(false); settle(); if (locked()) document.exitPointerLock(); if (!document.fullscreenElement) gone(); return; }
      bar(); cv.focus({ preventScroll: true });
      // Esc then closes an open window first, and Ctrl with W does not close the page. Browsers that cannot do this leave full screen instead.
      if (tools) navigator.keyboard?.lock?.(['Escape', ...[...'WASDEXYZRFT'].map(k => 'Key' + k), ...[...'123456789'].map(k => 'Digit' + k)])?.catch?.(() => {});
      if (locked()) relock(); else grab();
    };
    stage.addEventListener('fullscreenchange', screened, { signal: off.signal });
    // A view taken off the page while it fills the screen is not told: only the document is.
    const unscreened = () => { if (!stage.isConnected && !document.fullscreenElement) screened(); };
    document.addEventListener('fullscreenchange', unscreened);
    function glide(t0) {
      flying = requestAnimationFrame(t1 => {
        flying = 0;
        if (dead || !cam.fly || !keys.size || !cv.isConnected) return;
        PSE.mesh.fly(cam, keys, Math.min(.1, (t1 - t0) / 1000), tools ? (sprinting() ? 120 : 11) : speed, !!tools && sprinting());
        paint(); glide(t1);
      });
    }
    const look = (dx, dy, k) => {
      cam.yaw += dx * k;
      cam.pitch = Math.max(cam.fly ? -1.5 : .08, Math.min(1.5, cam.pitch + dy * k));
      paint();
    };
    cv.addEventListener('mousemove', e => { if (document.pointerLockElement === cv) look(e.movementX, e.movementY, .0025); });
    cv.onkeyup = e => { if (/^Control/.test(e.code)) ctrl = false; keys.delete(e.code); if (e.code === 'KeyW') sprint = 0; };
    cv.onblur = () => { ctrl = false; keys.clear(); settle(); };
    cv.oncontextmenu = e => e.preventDefault();
    // A right click here can open a window, and then the button comes up over that window: the browser's own menu has to stay away there too, until the next press.
    const noMenu = () => {
      const stop = e => e.preventDefault();
      addEventListener('contextmenu', stop, true);
      setTimeout(() => addEventListener('pointerdown', () => removeEventListener('contextmenu', stop, true), { capture: true, once: true }));
    };
    cv.ondblclick = () => { if (!full()) enter(); };
    // A middle button drag moves the map. Without this the page starts scrolling itself.
    cv.onmousedown = e => { if (e.button === 1) { e.preventDefault(); cv.focus({ preventScroll: true }); } };
    cv.onpointerdown = e => {
      if (e.button === 2) noMenu();
      // One pointer at a time, but for a second finger beside the first.
      const first = held || drag;
      if (first && e.pointerId !== first.id) {
        if (e.pointerType === 'touch' && drag?.touch && !drag.two && !cam.fly) {
          try { cv.setPointerCapture(e.pointerId); } catch { /* the button is already up */ }
          drag.two = { id: e.pointerId, x: e.clientX, y: e.clientY }; hover = null;
          drag.on = under({ clientX: (drag.x + e.clientX) / 2, clientY: (drag.y + e.clientY) / 2 });
        }
        return;
      }
      if (cam.fly && locked()) {
        // Held by the middle of the picture, a handle follows where you look and fly.
        if (tools && e.button === 0 && !held && pointed) {
          settle();
          const start = lined(null, pointed);
          if (start != null) { held = { ...pointed, aim: true, id: e.pointerId, start, area: live.edit.area(), n: 0, x: cv.clientWidth / 2, y: cv.clientHeight / 2 }; paint(); }
          return;
        }
        if (tools && e.button === 1) { const on = aim(null); if (on) { settle(); act(() => live.edit.sample?.(on.at)); } return; }
        const hit = tools && (e.button === 0 || e.button === 2) && aim(null);
        const tag = e.button !== 1 && named();
        if (tag) { settle(); const opened = live.edit.onName?.(tag.x, e.button, regrab); if (opened) { resume = true; document.exitPointerLock(); } if (opened !== null) return; }
        // True: a window was opened. Null: the click is done with, and is not for the block that was hit.
        if (hit) { settle(); const opened = live.edit.open?.(hit, e.button, regrab); if (opened) { resume = true; document.exitPointerLock(); } if (opened || opened === null) return; }
        if (hit) { settle(); act(() => live.edit.hit(met(hit), e.button)); }
        return;
      }
      const grip = over && loose() && e.button === 0 && grabbed(e), start = grip ? lined(e, grip) : null;
      if (start != null) {
        settle();
        try { cv.setPointerCapture(e.pointerId); } catch { /* the button is already up */ }
        const r = cv.getBoundingClientRect();
        held = { ...grip, id: e.pointerId, start, area: live.edit.area(), n: 0, x: e.clientX - r.left, y: e.clientY - r.top }; hover = null; paint();
        return;
      }
      if (cam.fly) { if (e.pointerType === 'mouse') grab(); else cv.focus({ preventScroll: true }); }
      // Pressing on a teleport block picks it up instead of turning the view.
      try { cv.setPointerCapture(e.pointerId); } catch { /* the button is already up */ } drag = { id: e.pointerId, touch: e.pointerType === 'touch', x: e.clientX, y: e.clientY, fromX: e.clientX, fromY: e.clientY, button: e.button, pan: e.button !== 0 || e.shiftKey }; };
    const pan = (dx, dy) => {
      const k = cam.dist / cv.clientHeight * 1.1, cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw);
      cam.x -= (dx * cy - dy * sy) * k; cam.z -= (dx * sy + dy * cy) * k;
    };
    const release = (keep = true) => {
      const g = held; held = null;
      if (g) { if (!keep) live.edit.drag(...g.area, false); else if (g.n) act(() => live.edit.drag(...live.edit.area(), true)); }
      paint();
    };
    // Two fingers: apart or together zooms on what is between them, and moving both moves the map.
    const pinch = e => {
      const two = drag.two, was = [drag.x, drag.y, two.x, two.y];
      Object.assign(e.pointerId === two.id ? two : drag, { x: e.clientX, y: e.clientY });
      const apart = Math.hypot(was[2] - was[0], was[3] - was[1]), now = Math.hypot(two.x - drag.x, two.y - drag.y);
      if (apart && now) PSE.handles.zoom(cam, drag.on, apart / now);
      pan((drag.x + two.x - was[0] - was[2]) / 2, (drag.y + two.y - was[1] - was[3]) / 2);
      paint();
    };
    // The finger that stays goes on turning the view from where it is, and is not taken for a click.
    const lift = id => {
      if (id !== drag.id && id !== drag.two.id) return;
      const stays = id === drag.id ? drag.two : drag;
      drag = { id: stays.id, touch: true, x: stays.x, y: stays.y, fromX: -1e9, fromY: 0, button: 0, pan: false };
    };
    cv.onpointermove = e => {
      const first = held || drag;
      if (first && e.pointerId !== first.id && e.pointerId !== drag?.two?.id) return;
      if (drag?.two) return pinch(e);
      if (held?.aim) return;
      if (held) {
        const r = cv.getBoundingClientRect();
        held.x = e.clientX - r.left; held.y = e.clientY - r.top;
        pull(e);
        return paint();
      }
      const was = pointed;
      pointed = over && !drag && loose() ? grabbed(e) : null;
      cv.classList.toggle('grip', !!pointed);
      if (pointed) { hover = null; return paint(); }
      if (!drag && live.edit && !cam.fly) {
        // Only another block, or another side of it, changes the picture.
        const next = aim(e), side = h => h && h.at + '|' + h.face;
        if (was || side(next) !== side(hover)) { hover = next; paint(); }
      }
      if (!drag || document.pointerLockElement === cv) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      drag.x = e.clientX; drag.y = e.clientY;
      if (drag.pan && !cam.fly) { pan(dx, dy); paint(); } else look(dx, dy, .006);
    };
    cv.onpointercancel = e => {
      if (drag?.two) return lift(e.pointerId);
      if ((held || drag)?.id !== e.pointerId) return;
      drag = null; if (held) release(false);
    };
    cv.onpointerleave = () => { hover = pointed = null; paint(); };
    cv.onpointerup = e => {
      if (drag?.two) return lift(e.pointerId);
      const first = held || drag;
      if (first && e.pointerId !== first.id) return;
      if (held) return release();
      const d = drag;
      drag = null;
      // A click that did not turn or move the view chooses a block.
      if (!d || !live.edit || cam.fly || (d.button !== 0 && d.button !== 2)) return;
      if (Math.hypot(e.clientX - d.fromX, e.clientY - d.fromY) > 4) return;
      const tag = d.button === 0 && live.edit.choose && named(e);
      if (tag) { act(() => live.edit.choose(tag.x)); return paint(); }
      const hit = aim(e);
      if (hit) { settle(); act(() => live.edit.pick(hit, d.button)); }
      paint();
    };
    // Ctrl+Z, and Ctrl+Y or Ctrl+Shift+Z. By the letter on the key, which is not in the same place on every keyboard.
    const stepOf = e => { const k = e.key.toLowerCase(); return (e.ctrlKey || e.metaKey) && !e.altKey && (k === 'y' && !e.shiftKey || k === 'z' && e.shiftKey ? 'redo' : k === 'z' ? 'undo' : null); };
    const isHint = e => full() && e.code === 'KeyH' && !e.ctrlKey && !e.metaKey && !e.altKey;
    let notch = 0;
    const faster = steps => { speed = Math.max(3, Math.min(120, speed * 1.25 ** steps)); speedText.textContent = Math.round(speed); };
    cv.onkeydown = e => {
      if (e.key === 'Escape' && held) { e.preventDefault(); release(false); return; }
      if (isHint(e)) { e.preventDefault(); if (!e.repeat) showKeys(!hints); return; }
      if (cam.fly && tools && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (e.code === 'KeyE') { e.preventDefault(); if (!e.repeat) inventory(); return; }
        if (e.key === 'Tab' && !e.shiftKey) { e.preventDefault(); if (e.repeat) return; if (locked()) document.exitPointerLock(); else grab(); return; }
      }
      // The corners of the box. Also with Ctrl held, where the browser would load the page again or search in it.
      if (cam.fly && tools && (e.code === 'KeyR' || e.code === 'KeyF') && !e.metaKey && !e.altKey) { e.preventDefault(); const at = !e.repeat && locked() && aim(null); if (at) { settle(); act(() => live.edit.pick(at, e.code === 'KeyR' ? 0 : 2)); } return; }
      if (cam.fly && tools && /^Digit[1-9]$/.test(e.code) && !e.metaKey && !e.altKey) { e.preventDefault(); live.edit.hold?.(e.code[5] - 1); return bar(); }
      if (cam.fly && !tools && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { e.preventDefault(); faster(e.key === 'ArrowUp' ? 1 : -1); return; }
      if (e.key === 'Escape' && full()) { const opened = live.edit?.escape?.(regrab); if (opened) { resume = true; document.exitPointerLock(); } if (opened || opened === null) { e.preventDefault(); return; } leave(); return; }
      if (cam.fly && tools && /^Control/.test(e.code)) { ctrl = true; return; }
      if (cam.fly && FLY_KEYS.includes(e.code) && (tools || !e.ctrlKey) && !e.metaKey) {
        e.preventDefault(); keys.add(e.code);
        ctrl = e.ctrlKey;
        // Two quick taps of W sprint, as in the game.
        if (e.code === 'KeyW' && !e.repeat) { if (e.timeStamp - tapped < 300) sprint = 1; tapped = e.timeStamp; }
        if (!flying) glide(performance.now());
        return;
      }
      if (cam.fly && !tools) return;
      const plain = !e.ctrlKey && !e.metaKey && !e.altKey, area = live.edit?.drag && live.edit.area();
      if (plain && !cam.fly && (e.code === 'KeyQ' || e.code === 'KeyE')) { cam.y = Math.max(0, Math.min(300, cam.y + (e.code === 'KeyE' ? 1 : -1) * Math.max(1, cam.dist * .05))); return paint(); }
      const back = !held && live.edit && stepOf(e);
      if (back && live.edit[back]) { e.preventDefault(); settle(); return act(live.edit[back]); }
      if (live.edit?.clear && !held && plain && !e.repeat && e.key === 'Backspace') { e.preventDefault(); settle(); return act(live.edit.clear); }
      if (live.edit?.reset && !held && plain && !e.repeat && e.code === 'KeyX') { e.preventDefault(); clearTimeout(resting); resting = 0; return act(live.edit.reset); }
      if (live.edit?.go && !held && !area && plain && !e.repeat && e.key === 'Enter') { e.preventDefault(); return act(live.edit.go); }
      if (live.edit?.drag && !held) {
        if (plain && !cam.fly && area && e.code === 'KeyF') return frame();
        // In full screen R is a corner, so there turning is on the key beside it.
        const turnKey = cam.fly ? 'KeyT' : 'KeyR';
        if (plain && area && !e.repeat && (e.code === turnKey || e.key === 'Enter')) { e.preventDefault(); settle(); return act(e.key === 'Enter' ? live.edit.go : live.edit.turn); }
        const way = plain && !e.shiftKey && area && ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key] || { PageUp: 1, PageDown: -1 }[e.key]);
        if (way) {
          e.preventDefault();
          live.edit.drag(...PSE.handles.shift(...area, ...(Array.isArray(way) ? PSE.handles.heading(cam.yaw, ...way) : [1, way])), false);
          clearTimeout(resting); resting = setTimeout(settle, 350);
          return paint();
        }
      }
      if (cam.fly) return;
      // Turning and zooming without a mouse.
      const turn = plain && { KeyA: [-1, 0], KeyD: [1, 0], KeyW: [0, 1], KeyS: [0, -1] }[e.code], nearer = plain && { '+': 1, '=': 1, '-': -1 }[e.key];
      if (turn) { e.preventDefault(); return look(...turn, .1); }
      if (nearer) { e.preventDefault(); PSE.handles.zoom(cam, [cam.x, cam.y, cam.z], 1.15 ** -nearer); return paint(); }
      const step = { ArrowLeft: [40, 0], ArrowRight: [-40, 0], ArrowUp: [0, 40], ArrowDown: [0, -40] }[e.key];
      if (!step) return;
      e.preventDefault(); pan(...step); paint();
    };
    // The spot a zoom keeps still: the block under the pointer, or where the ray passes the middle of the view.
    const under = e => {
      const { eye: from, dir } = rayAt(e), hit = aim(e), front = [cam.x, cam.y, cam.z].map((n, i) => (n - from[i]) / cam.dist);
      const far = hit ? Math.max(1, Math.hypot(...hit.at.map((n, i) => n + .5 - from[i]))) : cam.dist / Math.max(.2, dir.reduce((t, n, i) => t + n * front[i], 0));
      return from.map((n, i) => n + dir[i] * far);
    };
    cv.addEventListener('wheel', e => { e.preventDefault();
      // With Shift held, as when flying down, browsers report the wheel as sideways.
      const delta = e.deltaY || (e.shiftKey ? e.deltaX : 0);
      if (!delta) return;
      // A notch of a wheel is one step. A touchpad sends many small amounts, which add up to the same.
      const steps = e.deltaMode ? Math.sign(delta) : Math.max(-1, Math.min(1, delta / 60));
      if (cam.fly && tools) { notch += steps; if (Math.abs(notch) >= 1) { live.edit.hold?.(null, Math.sign(notch)); notch = 0; bar(); } return; }
      if (cam.fly) { faster(-steps); return; }
      if (held) return;
      // Zooms on what is under the pointer. While the wheel keeps turning that stays the same spot.
      const now = performance.now();
      if (!pivot || now - pivot.at > 250 || Math.hypot(e.clientX - pivot.x, e.clientY - pivot.y) > 3) {
        pivot = { x: e.clientX, y: e.clientY, p: under(e) };
      }
      pivot.at = now;
      PSE.handles.zoom(cam, pivot.p, 1.15 ** steps); paint(); }, { passive: false });
    new ResizeObserver(paint).observe(cv);
    el.wake = () => { paint(); lastScan.at = 0; scanTimer || (scanTimer = setTimeout(scan, 0)); };
    // The same keys while the keyboard is in the panel or the hotbar.
    if (tools) stage.tabIndex = -1; // so that a click beside the buttons of the panel leaves the keyboard here
    if (tools) stage.addEventListener('keydown', e => {
      if (e.target === cv || e.defaultPrevented) return;
      const typing = e.target.matches('input:not([type=checkbox],[type=range])'), step = !typing && stepOf(e);
      if (step) { e.preventDefault(); return live.edit[step](); }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'Escape') { e.preventDefault(); leave(); }
      // In a box to type in, E is a letter and Tab goes on to the next box. With Shift held Tab goes through everything.
      else if (typing) return;
      else if (isHint(e)) { e.preventDefault(); if (!e.repeat) showKeys(!hints); }
      else if (e.code === 'KeyX') { e.preventDefault(); if (!e.repeat) live.edit.reset?.(); }
      else if (e.key === 'Backspace') { e.preventDefault(); if (!e.repeat) live.edit.clear?.(); }
      else if (e.code === 'KeyE') { e.preventDefault(); inventory(); }
      else if (e.key === 'Tab' && !e.shiftKey) { e.preventDefault(); grab(); }
    }, { signal: off.signal });
    live = { owner, dim, key, lang: PSE.lang.now.code, cam, el, stage, bar,
      enter, tuned() {
        for (const set of sliders) set();
        if (tuned !== level) { tuned = level; resizeOverview(); }
        lastScan.at = 0; paint();
      }, edit: opts.edit || null, refresh, wake() { el.wake(); }, drop() {
        dead = true; off.abort(); clearTimeout(lookTimer); clearTimeout(resting); clearTimeout(ghost.timer); laying.drop(); document.removeEventListener('pointerlockchange', relock); document.removeEventListener('fullscreenchange', unscreened); chunks?.drop(); clearTimeout(scanTimer); clearTimeout(tileTimer); clearInterval(sweeper); land.drop();
        res.dispose(); ovl.dispose(); ghost.set?.dispose();
        gl.getExtension('WEBGL_lose_context')?.loseContext();
      }, stats: () => ({ ...stats, reach: reachNow(edgeOf()), size: [cv.width, cv.height], resident: res.count(), pages: res.pages(), residentBytes: res.bytes(), overviewTiles: ovl.count(), overviewBytes: ovl.bytes(), levels: [res.list.filter(m => m.level === 0).length, res.list.filter(m => m.level === 1).length], chunks: chunks?.stats(), lost, eye: eye.map(Math.round), hidden: hiddenNow() }) };
    views.set(slot, live);
    // The camera is shared with the view this one replaces, which may have been flying.
    if (cam.fly && !document.fullscreenElement) setFly(false);
    // Nearest first to what the view is about, so that part is there at once and the rest fills in.
    chunks = PSE.meshJobs.view(workers, {
      world, dim, sign, show, remove, progress, keep, auto: false,
      focus: () => ({ x: eye[0], z: eye[2] }),
      visible: () => cv.isConnected && !el.hidden,
    });
    // Hidden views let go of their detail after a while; coming back asks for it again.
    const sweeper = setInterval(() => { if (hiddenNow() && res.count()) trimHidden(); }, 2000);
    startOverview();
    el.addEventListener('w3-visible', () => { lastScan.at = 0; scan(); });
    // The browser can take the graphics context away. Nothing on the card is valid then, and everything is made again when it is given back.
    cv.addEventListener('webglcontextlost', e => {
      e.preventDefault(); lost = true; stats.lostContext++;
      // It may have run out of memory: the high qualities make do with less from here on.
      // Every open view hears of the same loss, and that counts once.
      if (!dead && level > pace.BALANCED && performance.now() - spareAt > 3000) { spareAt = performance.now(); spare = Math.max(.125, spare / 2); useQuality(level); }
      res.lose(); ovl.lose(); chunks.lostScreen(); ghost.set?.lose(); laying.start([]); ghost.s = null;
    });
    cv.addEventListener('webglcontextrestored', () => {
      // Answers that came while there was no card went nowhere.
      res.lose(); ovl.lose(); chunks.lostScreen();
      setup(); res.restore(gl); ovl.restore(gl); ghost.set = null;
      lost = false;
      // The overview tiles are built again on the new context; level 0 and 1 come back from the cache for what the camera wants.
      for (const t of overviewState.tiles.values()) t.have = null;
      lastScan.at = 0;
      growOverview(); scan(); paint();
    });
    if (kept) { setFly(true); relock(); bar(); cv.focus({ preventScroll: true }); }
    return el;
  };
})();
