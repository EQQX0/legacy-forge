// What the 3D view does for each chunk and each frame, without a browser.
const gen = require('./gen');
const color = (id, data) => [(id * 37) & 255, (id * 91 + data) & 255, 128];
const sign = lines => (lines.join('').length % 7);
async function open(PSE, files) { return PSE.terrain.open(files); }
// The chunks a run works on: all of a made-up world, or the 64 nearest the middle of the real one.
const pick = (world, all) => { const s = [...world.surfaces(0)].sort((a, b) => a.x - b.x || a.z - b.z); return all ? s : s.sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z)).slice(0, 64); };
function box(c) {
  let top = 0;
  for (const t of c.tops) if (t > top) top = t;
  return [c.x * 16, c.z * 16, top];
}
const copy = (world, c) => { const [x0, z0, top] = box(c); return world.copy(0, [x0 - 1, 0, z0 - 1], [x0 + 16, top + 1, z0 + 16]); };
const build = (PSE, s, c, extra = {}) => PSE.mesh.build(s, { origin: [c.x * 16 - 1, 0, c.z * 16 - 1], tex: PSE.blockTextures, color, ground: true, sign, ...extra });
const meshBox = c => { const [x0, z0, top] = box(c); return [x0, 0, z0, x0 + 16, top + 1, z0 + 16]; };
// The camera matrix and eye of the 3D view, for a camera { x, y, z, yaw, pitch, dist }.
function camera(cam, w = 900, ht = 600) {
  const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw), cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
  const z = [-sy * cp, sp, cy * cp], x = [cy, 0, sy], y = [sy * sp, cp, -cy * sp];
  const eye = [cam.x + z[0] * cam.dist, cam.y + z[1] * cam.dist, cam.z + z[2] * cam.dist];
  const dot = a => a[0] * eye[0] + a[1] * eye[1] + a[2] * eye[2];
  const near = 1, far = 6000, f = 1 / Math.tan(.5), A = (far + near) / (near - far), D = 2 * far * near / (near - far), fx = f * ht / w;
  const tx = -dot(x), ty = -dot(y), tz = -dot(z);
  return { eye, far: cam.dist + 1300, view: [fx * x[0], f * y[0], A * z[0], -z[0], fx * x[1], f * y[1], A * z[1], -z[1], fx * x[2], f * y[2], A * z[2], -z[2], fx * tx, f * ty, A * tz + D, -tz] };
}
const views = (middle, n = 200) => Array.from({ length: n }, (_, i) => camera({ x: middle[0] + (i % 7 - 3) * 9, y: middle[1], z: middle[2] + (i % 5 - 2) * 11, yaw: i * .37, pitch: .12 + (i % 11) * .125, dist: [12, 40, 100, 220][i % 4] }));
// One frame: every range that would be drawn, handed to draw(first, count, mesh, glass).
function frame(PSE, meshes, cam, draw) {
  const M = PSE.mesh, { view, eye, far } = cam;
  if (M.planes) {
    const planes = M.planes(view);
    for (let i = 0; i < meshes.length; i++) meshes[i].seen = M.seen(planes, meshes[i].box);
    for (let pass = 0; pass < 2; pass++) for (let i = 0; i < meshes.length; i++) {
      const m = meshes[i];
      if (!m.seen || (pass && !m.glass)) continue;
      const n = M.ranges(m.parts, planes, view, eye, far, pass === 1);
      for (let r = 0; r < n; r++) draw(M.drawn[r * 2], M.drawn[r * 2 + 1], m, pass);
    }
  } else {
    for (let pass = 0; pass < 2; pass++) for (const m of meshes) {
      if (!M.visible(view, m.box)) continue;
      for (const [first, count] of M.draws(m.parts, view, eye, far, pass === 1)) draw(first, count, m, pass);
    }
  }
}
module.exports = { gen, color, sign, open, pick, copy, build, meshBox, camera, views, frame };
