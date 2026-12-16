const { test } = require('node:test');
const assert = require('node:assert');
for (const m of ['nbt', 'players']) require('../src/' + m + '.js');
const files = ['P_aa_1_iReachBeBo.dat', 'N_bb_2_a_ogm5.dat', 'P_cc_3_EQQX2.dat', 'N_cc_3_EQQX2.dat', 'N_dd_4_Zed.dat'];
test('with no host picked, the order stays as it was', () => {
  assert.deepEqual(PSE.players.hostFirst(files, null), files);
});
test('every file of the host comes first, and the others keep their order', () => {
  assert.deepEqual(PSE.players.hostFirst(files, 'EQQX2'), ['P_cc_3_EQQX2.dat', 'N_cc_3_EQQX2.dat', 'P_aa_1_iReachBeBo.dat', 'N_bb_2_a_ogm5.dat', 'N_dd_4_Zed.dat']);
});
test('a name with underscores is matched whole', () => {
  assert.equal(PSE.players.hostFirst(files, 'a_ogm5')[0], 'N_bb_2_a_ogm5.dat');
  assert.deepEqual(PSE.players.hostFirst(files, 'ogm5'), files);
});
