// A map handed to another player: they become its host with everything the old host had, and the old host joins as new.
const test = require('node:test'), assert = require('node:assert');
const h = require('./helpers');
const P = PSE.players, ME = 'P_f46412fa5639_398135474_EQQX2.dat';
const players = a => a.names().filter(n => /^[PN]_.*\.dat$/.test(n));
const who = n => n.replace(/^[PN]_[0-9a-f]+_\d+_/, '').replace(/\.dat$/, '');
const tag = b => PSE.nbt.read(b).tag.v;
const times = a => a.names().map(n => [n, a.time(n)]);

test('the friend is the only host, with all the old host had', async () => {
  const a = await h.open(), old = a.get(ME), made = P.giveHost(a, 'EQQX2', 'New-Host_1');
  assert.deepEqual(players(a).filter(n => n[0] === 'P'), [made]);
  assert.match(made, /^P_[0-9a-f]{12}_\d{9}_New-Host_1\.dat$/);
  assert.ok(!made.includes('f46412fa5639') && !made.includes('398135474'));
  const now = a.get(made), v = tag(now), was = tag(old);
  assert.equal(v.UUID.v, 'New-Host_1');
  was.UUID.v = 'New-Host_1';
  assert.deepEqual(v, was);
  assert.ok(h.same(now.subarray(PSE.nbt.read(now).end), old.subarray(PSE.nbt.read(old).end)));
  assert.equal(P.guessHost(times(a)), 'New-Host_1');
});
test('nothing of the old host is left, older copies included', async () => {
  const a = await h.open();
  a.add('N_aaaaaaaaaaaa_398135474_EQQX2.dat', a.get(ME), 'P_709e2987b3a4_414582796_iReachBeBo.dat');
  P.giveHost(a, 'EQQX2', 'Friend');
  assert.ok(!players(a).some(n => who(n) === 'EQQX2' || tag(a.get(n)).UUID.v === 'EQQX2'));
});
test('everyone else keeps their file and its date, and other P_ files become N_', async () => {
  const a = await h.open(), before = players(a).filter(n => who(n) !== 'EQQX2').map(n => [n.replace(/^P/, 'N'), a.get(n), a.time(n)]);
  assert.equal(before.length, 78);
  const made = P.giveHost(a, 'EQQX2', 'Friend');
  assert.deepEqual(players(a).filter(n => n !== made).sort(), before.map(([n]) => n).sort());
  for (const [n, b, t] of before) { assert.ok(h.same(a.get(n), b), n); assert.equal(a.time(n), t); }
});
test('when the N_ name is taken, the newer of the two files stays', async () => {
  for (const newer of ['P', 'N']) {
    const a = await h.open(), p = 'P_f46412fa5639_398135473_iReachBeBo.dat', n = p.replace('P', 'N');
    const other = P.setStats(a.get(p), { xp: 77 }), mine = a.get(p);
    a.add(n, other, newer === 'N' ? 'level.dat' : 'P_709e2987b3a4_414582796_iReachBeBo.dat');
    P.giveHost(a, 'EQQX2', 'Friend');
    assert.ok(!a.has(p)); assert.ok(h.same(a.get(n), newer === 'N' ? other : mine), newer);
  }
});
test('a friend who has a file keeps their console and user numbers, and gets the host’s things', async () => {
  const a = await h.open(), old = a.get(ME), made = P.giveHost(a, 'EQQX2', 'Red_Panda_148');
  assert.equal(made, 'P_78c8817fe393_405873250_Red_Panda_148.dat');
  assert.equal(players(a).filter(n => who(n) === 'Red_Panda_148').length, 1);
  assert.deepEqual(P.read(a.get(made)).items, P.read(old).items);
});
test('a name that cannot be a PSN name, or is the host’s own, changes nothing', async () => {
  const a = await h.open(), before = a.names();
  for (const bad of ['', 'ab', 'a'.repeat(17), '1abc', 'a b c', 'a/b/c', 'EQQX2', 'eqqx2']) assert.throws(() => P.giveHost(a, 'EQQX2', bad), /PSN name|already/, bad);
  assert.deepEqual(a.names(), before);
});
test('the save opens again, and one undo brings everyone back', async () => {
  for (const to of ['Friend', 'Red_Panda_148', 'iReachBeBo']) {
    const s = await PSE.save.open(h.raw), all = () => Object.fromEntries(s.archive.names().sort().map(n => [n, [s.archive.time(n), Buffer.from(s.archive.get(n)).toString('base64')]]));
    const before = all();
    let made;
    s.edit('Host', a => { made = P.giveHost(a, 'EQQX2', to); });
    const after = all(), again = await PSE.archive.open(await s.export());
    assert.equal(P.guessHost(times(again)), to);
    assert.equal(tag(again.get(made)).UUID.v, to);
    s.undo(); assert.deepEqual(all(), before, to);
    s.redo(); assert.deepEqual(all(), after, to);
  }
});
