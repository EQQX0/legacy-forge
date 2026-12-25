// Moving around the 3D view: fingers, wheel, keys and full screen, on a page made of stand-ins. Nothing is drawn.
const test = require('node:test'), assert = require('node:assert');
for (const f of ['nbt', 'zip', 'terrain', 'mesh', 'lod', 'caves', 'pace', 'stream', 'handles']) require(`../src/${f}.js`);
require('../src/lang.js'); require('../lang/en_us.js'); require('../data/blocktex.js'); require('../data/tileavg.js'); require('../ui/blocks.js'); require('../src/meshjobs.js');
const gen = require('../bench/gen');

// A graphics context that answers every call and does nothing.
const card = () => new Proxy({}, { get: (_, k) => (/^[A-Z0-9_]+$/.test(k) ? 1 : () => card()) });
function el(tag, props = {}, ...kids) {
  const found = {}, heard = {};
  return Object.assign({
    tag, children: kids.flat().filter(Boolean), heard, clientWidth: 800, clientHeight: 600, isConnected: true,
    classList: { toggle() {} }, setAttribute() {}, setPointerCapture() {}, focus() {},
    append(...c) { this.children.push(...c); }, prepend(...c) { this.children.unshift(...c); }, remove() {}, replaceChildren(...c) { this.children = c; },
    addEventListener(k, f) { heard[k] = f; }, removeEventListener() {},
    querySelector(s) { return (found[s] ||= el(s)); },
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }),
    getContext: () => card(),
  }, props);
}
const heard = {};
globalThis.document = {
  fullscreenElement: null, pointerLockElement: null, createElementNS: (_, tag) => el(tag),
  addEventListener(k, f) { (heard[k] ||= new Set()).add(f); }, removeEventListener(k, f) { heard[k]?.delete(f); },
};
globalThis.localStorage = { getItem: () => null, setItem() {} };
globalThis.Image = class {};
globalThis.ResizeObserver = class { observe() {} };
globalThis.requestAnimationFrame = () => 1;
const toasts = [];
PSE.ui = { t: PSE.t, tn: PSE.tn, parts: PSE.lang.parts, said: PSE.lang.said, h: el, toast: m => toasts.push(m), select: (_, value) => el('select', { value }), field: (_, box) => box, slider: () => Object.assign(el('label', {}), { set() {} }) };
require('../ui/world3d.js');

let files;
async function view(cam) {
  const world = await PSE.terrain.open(files ||= await gen.files(PSE, 'mixed'));
  const c = { x: 0, y: 60, z: 0, yaw: 0, pitch: .65, dist: 150, ...cam };
  const root = PSE.ui.world3d(world, 0, [0, 60, 0], { cam: c, key: Math.random() });
  const stage = root.children[0], cv = stage.children[0], full = root.children[1].children[0];
  return { world, root, stage, cv, full, cam: c };
}
test.afterEach(() => { PSE.ui.drop3d(); toasts.length = 0; document.fullscreenElement = null; });
const finger = (id, x, y) => ({ pointerId: id, pointerType: 'touch', button: 0, clientX: x, clientY: y });
const wheel = (cv, o) => cv.heard.wheel({ preventDefault() {}, clientX: 400, clientY: 300, deltaX: 0, deltaY: 0, deltaMode: 0, ...o });
const key = (cv, code, k = code) => cv.onkeydown({ preventDefault() {}, code, key: k });

test('two fingers zoom by how far apart they are, and do not spin the view', async () => {
  const { cv, cam } = await view();
  cv.onpointerdown(finger(1, 350, 300)); cv.onpointerdown(finger(2, 450, 300));
  for (let i = 1; i <= 10; i++) { cv.onpointermove(finger(1, 350 - i * 5, 300)); cv.onpointermove(finger(2, 450 + i * 5, 300)); }
  assert.equal(cam.yaw, 0);
  assert.equal(cam.pitch, .65);
  assert.ok(Math.abs(cam.dist - 75) < .5, 'twice as far apart, half the distance: ' + cam.dist);
  // The finger that stays turns the view from where it is, without a jump.
  cv.onpointerup(finger(2, 500, 300));
  cv.onpointermove(finger(1, 300, 300));
  assert.equal(cam.yaw, 0);
  cv.onpointermove(finger(1, 310, 300));
  assert.ok(Math.abs(cam.yaw - .06) < 1e-9);
});

test('two fingers moving together move the map', async () => {
  const { cv, cam } = await view();
  cv.onpointerdown(finger(1, 350, 300)); cv.onpointerdown(finger(2, 450, 300));
  cv.onpointermove(finger(1, 390, 300)); cv.onpointermove(finger(2, 490, 300));
  assert.ok(cam.x < -5, 'moved ' + cam.x);
  assert.ok(Math.abs(cam.dist - 150) < .5);
  assert.equal(cam.yaw, 0);
});

test('many small wheel amounts from a touchpad add up to one notch, and sideways does nothing', async () => {
  const { cv, cam } = await view();
  for (let i = 0; i < 20; i++) wheel(cv, { deltaY: -3 });
  assert.ok(Math.abs(cam.dist - 150 / 1.15) < .01, 'dist ' + cam.dist);
  cam.dist = 150;
  wheel(cv, { deltaX: 100 });
  assert.equal(cam.dist, 150);
  wheel(cv, { deltaY: 100 });
  assert.ok(Math.abs(cam.dist - 172.5) < .01);
});

test('the keyboard turns, tilts and zooms the view', async () => {
  const { cv, cam } = await view();
  key(cv, 'KeyD', 'd'); assert.ok(cam.yaw > 0);
  key(cv, 'KeyW', 'w'); assert.ok(cam.pitch > .65);
  key(cv, 'Equal', '+'); assert.ok(cam.dist < 150);
  key(cv, 'Minus', '-'); assert.ok(Math.abs(cam.dist - 150) < .01);
});

test('a middle button drag does not start the page scrolling', async () => {
  const { cv } = await view();
  let stopped = false;
  cv.onmousedown?.({ button: 1, preventDefault() { stopped = true; } });
  assert.ok(stopped);
});

test('the wheel sets the flying speed, also while Shift turns it sideways', async () => {
  const { cv, stage, cam } = await view();
  cam.fly = true; cam.dist = 0;
  document.fullscreenElement = stage;
  const shown = stage.children.at(-1).children[0].children[1];
  for (let i = 0; i < 4; i++) wheel(cv, { deltaY: 100 });
  const slow = +shown.textContent;
  wheel(cv, { deltaX: -100, shiftKey: true });
  assert.ok(+shown.textContent > slow, `${slow} then ${shown.textContent}`);
});

test('leaving the page while in full screen leaves flying as well', async () => {
  const { stage, cam } = await view();
  document.fullscreenElement = stage;
  stage.heard.fullscreenchange?.(); for (const f of heard.fullscreenchange || []) f();
  assert.equal(cam.fly, true);
  stage.isConnected = false; document.fullscreenElement = null;
  for (const f of heard.fullscreenchange || []) f();
  assert.equal(cam.fly, false);
  assert.equal(cam.dist, 40);
});

test('a view opened again never starts out flying outside full screen', async () => {
  const { cam } = await view({ fly: true, dist: 0 });
  assert.equal(cam.fly, false);
  assert.equal(cam.dist, 40);
});

test('a browser without full screen for a part of the page says so', async () => {
  const { full, stage } = await view();
  stage.requestFullscreen = undefined;
  full.onclick();
  assert.deepEqual(toasts, ['Your browser would not open full screen']);
});

test('another world chosen in full screen comes up in the same screen, flying', async () => {
  const { world, stage } = await view();
  document.fullscreenElement = stage; stage.heard.fullscreenchange();
  const c = { x: 0, y: 60, z: 0, yaw: 0, pitch: .65, dist: 60 };
  PSE.ui.world3d(world, -1, [0, 60, 0], { cam: c });
  assert.ok(PSE.ui.full3d(), 'the screen goes on with the new view');
  assert.equal(c.fly, true);
  document.fullscreenElement = null; stage.heard.fullscreenchange();
  assert.equal(c.fly, false);
});

test('going to a place in full screen looks at it from a little way off, still flying', async () => {
  const { world, stage, cam } = await view();
  document.fullscreenElement = stage; stage.heard.fullscreenchange();
  const key = Math.random();
  PSE.ui.world3d(world, 0, [0, 60, 0], { key }); 
  PSE.ui.world3d(world, 0, [0, 60, 0], { key, look: [500, 70, -300, 30] });
  assert.equal(cam.fly, true);
  assert.ok(Math.abs(Math.hypot(cam.x - 500, cam.y - 70, cam.z + 300) - 30) < .01, [cam.x, cam.y, cam.z].join());
  document.fullscreenElement = null; stage.heard.fullscreenchange();
});

test('after choosing another world in full screen and leaving, the 3D view opens again', async () => {
  const { world, stage } = await view(), key = Math.random();
  document.fullscreenElement = stage; stage.heard.fullscreenchange();
  PSE.ui.world3d(world, -1, [0, 60, 0], { key });
  document.fullscreenElement = null; stage.heard.fullscreenchange();
  assert.ok(PSE.ui.world3d(world, -1, [0, 60, 0], { key }).children.includes(stage), 'the picture is on the page again');
});

test('the keys written over full screen are hidden until H shows them, and what H does always stands there', async () => {
  const { stage, cv } = await view(), kept = [], quiet = [], set = localStorage.setItem;
  const all = el => [el, ...(el.children || []).flatMap(all)], tag = all(stage).find(el => el.className === 'w3-hkey');
  assert.ok(tag, 'the label is there');
  assert.equal(tag.textContent, 'H: show keys');
  localStorage.setItem = (k, v) => { if (k === 'view3d-keys') kept.push(v); };
  stage.classList.toggle = (name, on) => { if (name === 'quiet') quiet.push(on); };
  key(cv, 'KeyH', 'h'); assert.deepEqual(quiet, []);
  document.fullscreenElement = stage; stage.heard.fullscreenchange();
  key(cv, 'KeyH', 'h'); assert.deepEqual([quiet, kept, tag.textContent], [[false], ['on'], 'H: hide keys']);
  key(cv, 'KeyH', 'h'); assert.deepEqual([quiet, kept, tag.textContent, toasts], [[false, true], ['on', 'off'], 'H: show keys', []]);
  localStorage.setItem = set;
  document.fullscreenElement = null; stage.heard.fullscreenchange();
});
