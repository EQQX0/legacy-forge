const test = require('node:test'), assert = require('node:assert');
require('../src/nbt.js'); require('../src/players.js'); require('../src/world.js');
const { world: W, nbt: N } = globalThis.PSE;
const level = () => N.write('', N.C({ Data: N.C({ XZSize: N.I(54), HellScale: N.I(3), ClassicMoat: N.I(0), LevelName: N.Str('world') }) }));

test('making a world bigger sets its width and Nether scale, and nothing else but the menu tag', () => {
  const before = W.readLevel(level()), after = W.readLevel(W.grow(level(), 3));
  assert.deepEqual(after, { ...before, XZSize: 192, HellScale: 6, LFWorldSize: 3 });
  assert.deepEqual([2, 4].map(id => { const l = W.readLevel(W.grow(level(), id)); return [l.XZSize, l.HellScale]; }), [[64, 3], [320, 8]]);
});
test('a world is never made smaller or given a size that does not exist', () => {
  assert.throws(() => W.grow(level(), 1));
  assert.throws(() => W.grow(W.grow(level(), 4), 2));
  assert.throws(() => W.grow(level(), 9));
});
test('the first and last block of a world follow its size, and the Nether its scale', () => {
  assert.deepEqual([[54, 3], [64, 3], [192, 6], [320, 8]].map(([XZSize, HellScale]) => [0, -1].flatMap(d => W.span({ XZSize, HellScale }, d))),
    [[-432, 431, -144, 143], [-512, 511, -160, 175], [-1536, 1535, -256, 255], [-2560, 2559, -320, 319]]);
  assert.deepEqual([W.span({ XZSize: 54 }, 1), W.span({}, 0)], [[-2560, 2560], [-2560, 2560]]);
});
