// Loads one version of the engine into its own namespace: the working tree, or any git ref.
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const root = path.join(__dirname, '..');
const FILES = ['src/nbt.js', 'src/zip.js', 'src/terrain.js', 'src/mesh.js', 'data/blocktex.js'];
module.exports = function load(ref) {
  const sandbox = {};
  for (const f of FILES) {
    const code = ref ? execFileSync('git', ['show', `${ref}:${f}`], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26 }) : fs.readFileSync(path.join(root, f), 'utf8');
    new Function('globalThis', code)(sandbox);
  }
  return sandbox.PSE;
};
