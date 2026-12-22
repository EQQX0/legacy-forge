// Makes data/bedrockblocks.js from the block tables in Chunker's source (MIT). Its files are read as text, never run.
// node bench/bedrocktable.js <folder of a Chunker checkout>
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..');
const E = path.join(process.argv[2], 'cli/src/main/java/com/hivemc/chunker/conversion/encoding/');
for (const f of ['nbt', 'javablocks', 'items', 'bedrockwrite']) require(path.join(ROOT, 'src', f + '.js'));

// ---- A small reader for the Java expressions the tables are made of ----
function parser(src) {
  let p = 0;
  const ws = () => { for (let m; (m = /^(\s+|\/\/[^\n]*|\/\*[\s\S]*?\*\/)/.exec(src.slice(p, p + 4000)));) p += m[0].length; };
  const generic = () => { ws(); if (src[p] === '<') { let d = 0; do { if (src[p] === '<') d++; if (src[p] === '>') d--; p++; } while (d); } ws(); };
  const args = () => { p++; const a = []; ws(); while (src[p] !== ')') { a.push(expr()); ws(); if (src[p] === ',') p++; ws(); } p++; return a; };
  function expr() {
    ws();
    const r = src.slice(p, p + 300);
    let m, e;
    if ((m = /^"([^"]*)"/.exec(r))) { p += m[0].length; return m[1]; }
    if ((m = /^\((byte|short|int|float)\)/.exec(r))) { p += m[0].length; return expr(); }
    if ((m = /^-?\d+[fFL]?/.exec(r))) { p += m[0].length; return parseFloat(m[0]); }
    if ((m = /^new\s+/.exec(r))) p += m[0].length;
    if (!(m = /^[A-Za-z_]\w*/.exec(src.slice(p, p + 200)))) throw new Error('at ' + src.slice(p, p + 60));
    p += m[0].length; e = { n: m[0] };
    if (e.n === 'true') return 1;
    if (e.n === 'false') return 0;
    generic(); if (src[p] === '(') e = { f: m[0], a: args() };
    for (;;) { ws(); if (src[p] !== '.') return e; p++; generic(); m = /^\w+/.exec(src.slice(p, p + 200)); p += m[0].length; generic(); e = src[p] === '(' ? { f: m[0], on: e, a: args() } : { n: (e.n || '?') + '.' + m[0] }; }
  }
  return at => { p = at; return expr(); };
}
const chain = e => { const c = []; for (; e && e.f; e = e.on) c.unshift(e); return c; };
const last = n => (n.n ? n.n.split('.').pop() : n);
const val = v => (v.n ? last(v) : v.f ? v.a.map(val) : v);
const problems = [];
function fields(...files) {
  const o = {};
  for (const file of files) {
    const s = fs.readFileSync(E + file, 'utf8'), at = parser(s), re = /public static final [\w<>, ?]+? (\w+)\s*=\s*/g;
    for (let m; (m = re.exec(s));) { const k = file.split('/').pop().replace('.java', '') + '.' + m[1]; try { o[k] = chain(at(m.index + m[0].length)); } catch (x) { problems.push(k + ' ' + x.message); } }
  }
  return o;
}
// The rules of one resolver: { id, t: type, in: fixed input states, st: fixed output states, groups }
function load(dir, name, extraTypes = []) {
  const T = fields(dir + name.replace('*', 'StateTypes') + '.java', ...extraTypes), G = fields(dir + name.replace('*', 'StateGroups') + '.java');
  const s = fs.readFileSync(E + dir + name.replace('*', 'BlockIdentifierResolver') + '.java', 'utf8'), at = parser(s), rules = [];
  const table = r => { const t = T[r.n]; if (!t) { problems.push('type ' + (r.n || JSON.stringify(r).slice(0, 120))); return []; } return t.filter(c => c.f === 'mapping').map(c => [[c.a[0]].flat(), c.a.slice(1).map(val).flat()]); };
  const key = k => (k.f ? k.a.map(val) : [k]);
  // Each version of a group: its axes, { keys, names, rows: [[inputs], [outputs]] }, and what it says by default.
  const group = ref => {
    const g = G[ref.n];
    if (!g) { problems.push('group ' + ref.n); return [{ axes: [], also: {} }]; }
    const one = list => { const axes = [], also = {};
      for (const c of list) {
        if (c.f === 'defaultOutput') also[last(c.a[0])] = val(c.a[1]);
        if (!['state', 'multiState', 'combineOutputStates', 'combineInputStates'].includes(c.f)) continue;
        const inputs = c.f === 'combineInputStates' ? c.a.slice(0, 2) : key(c.a[0]), rest = c.a.slice(c.f === 'combineInputStates' ? 2 : 1, -1), names = rest[0].f ? rest[0].a.map(last) : rest.map(last);
        axes.push({ keys: inputs.map(val), names, rows: table(c.a.at(-1)).map(([a, b]) => [a.map(val).flat(), b]) });
      }
      return { axes, also }; };
    const versions = g.filter(c => c.f === 'defaults' || c.f === 'version');
    return versions.length ? versions.map(c => one(chain(c.a.at(-1)))) : [one(g)];
  };
  const put = e => chain(e).filter(c => c.f === 'put').map(c => c.a);
  const split = l => { const st = {}, groups = []; for (let i = 0; i < l.length;) { if (l[i]?.n && /StateGroups\./.test(l[i].n)) { groups.push(group(l[i])); i++; } else if (l[i]?.f && l[i].f === 'of') { for (let k = 0; k < l[i].a.length; k += 2) st[last(l[i].a[k])] = val(l[i].a[k + 1]); i++; } else if (l[i + 1] === undefined) { problems.push(m.index + ' odd ' + JSON.stringify(l[i]).slice(0, 80)); i++; } else { st[last(l[i])] = val(l[i + 1]); i += 2; } } return { st, groups }; };
  const re = /\bregister\w*\(\s*BlockMapping/g;
  for (let m; (m = re.exec(s));) {
    let e; try { e = at(m.index); } catch (x) { problems.push(x.message); continue; }
    const b = e.a[0], a = b.a, dup = /DuplicateInput$/.test(e.f), add = (id, t, inp, more) => { const { st, groups } = split(more); rules.push({ id: id.replace('minecraft:', ''), t, in: inp, st, groups, dup }); };
    if (b.f === 'of') { const inp = {}; let k = 1; for (; typeof a[k] === 'string'; k += 2) inp[a[k]] = val(a[k + 1]); add(a[0], last(a[k]), inp, a.slice(k + 1)); }
    else if (b.f === 'flatten') { const state = a[2].n && !a[2].f ? last(a[2]) : null, k = state ? 3 : 2; for (const [v, x] of put(a[k])) { const n = rules.length; add(a[0], last(state ? x.a[1] : x), { [a[1]]: v }, a.slice(k + 1)); if (state) rules[n].st[state] = val(x.a[0]); } }
    else if (b.f === 'group') { const fixed = typeof a[0] === 'string', k = fixed ? 2 : 0; for (const [id, t] of put(a[k])) add(id, last(t), fixed ? { [a[0]]: val(a[1]) } : {}, a.slice(k + 1)); }
  }
  // A rule for one value goes before the one for all of them. After that the first to name something is the one that counts.
  return rules.map((x, i) => [x, i]).sort((a, b) => (Object.keys(b[0].in).length - Object.keys(a[0].in).length) || a[1] - b[1]).map(x => x[0]);
}
// Every input a rule takes, with the block and states each one means.
function* spread(rule) {
  const versions = rule.groups.reduce((l, g) => l.flatMap(x => g.map(v => [...x, v])), [[]]);
  for (const v of versions) {
    let all = [{ p: { ...rule.in }, s: { ...rule.st } }];
    for (const g of v) for (const ax of g.axes) {
      if (all.length * ax.rows.length > 20000) { problems.push('big ' + rule.id + ' ' + ax.keys); continue; }
      all = all.flatMap(o => ax.rows.map(([a, b]) => ({ p: { ...o.p, ...Object.fromEntries(ax.keys.map((k, i) => [k, a[i]])) }, s: { ...o.s, ...Object.fromEntries(ax.names.map((n, i) => [n, b[i]])) } })));
    }
    yield all;
  }
}
const D = 'java/base/resolver/identifier/', B = 'bedrock/base/resolver/identifier/';
const java = load(D, 'Java*'), javaOld = load(D + 'legacy/', 'JavaLegacy*'), rock = load(B, 'Bedrock*', [B + 'legacy/BedrockLegacyStateTypes.java']), rockOld = load(B + 'legacy/', 'BedrockLegacy*');
const J = PSE.javablocks, look = (n, p) => { try { return J.lookup(n, p); } catch { return null; } };

// ---- Chunker's block to a Java name and properties ----
const byType = new Map();
for (const r of java) { if (!byType.has(r.t)) byType.set(r.t, []); byType.get(r.t).push(r); }
function toJava(t, s) {
  let spare = null;
  for (const r of byType.get(t) || []) {
    if (Object.entries(r.st).some(([k, v]) => k in s && s[k] !== v)) continue;
    const p = Object.fromEntries(Object.entries(r.in).map(([k, v]) => [k, String(v)]));
    for (const g of r.groups) for (const ax of g.at(-1).axes) {
      const row = ax.rows.find(([, out]) => ax.names.every((n, i) => n in s && String(s[n]) === String(out[i])));
      if (row) ax.keys.forEach((k, i) => { p[k] = String(row[0][i]); });
    }
    if (look(r.id, p)) return [r.id, p];
    spare ||= [r.id, p];
  }
  return spare;
}

// ---- Reading: the blocks of every Bedrock version, by the states that matter ----
const read = {};
const same = (a, b) => JSON.stringify(look(...a) || a[0]) === JSON.stringify(look(...b) || b[0]);
const perName = new Map();
for (const r of rock) { if (r.dup) continue; if (!perName.has(r.id)) perName.set(r.id, new Map()); const sets = perName.get(r.id); for (const all of spread(r)) for (const { p, s } of all) { const j = toJava(r.t, s); if (!j) continue; const keys = Object.keys(p).sort().join(); if (!sets.has(keys)) sets.set(keys, new Map()); const at = keys ? keys.split(',').map(k => p[k]).join() : ''; if (!sets.get(keys).has(at)) sets.get(keys).set(at, j); } }
for (const [name, sets] of perName) {
  const forms = [];
  for (const [ks, rows] of sets) {
    let keys = ks ? ks.split(',') : [], map = rows;
    for (const k of [...keys]) {
      const i = keys.indexOf(k), next = new Map(); let ok = true;
      for (const [v, j] of map) { const w = v.split(','); w.splice(i, 1); const at = w.join(); if (next.has(at) && !same(next.get(at), j)) { ok = false; break; } if (!next.has(at)) next.set(at, j); }
      if (ok) { keys = keys.filter(x => x !== k); map = next; }
    }
    // Only the properties that change the block are kept.
    const small = [...map].map(([v, [n, p]]) => { const q = { ...p }; for (const k in p) { const { [k]: _, ...less } = q; if (same([n, q], [n, less])) delete q[k]; } return [v, n, Object.entries(q).map(x => x.join('=')).join()]; });
    forms.push([keys, small]);
  }
  forms.sort((a, b) => b[0].length - a[0].length);
  const plain = forms.length === 1 && !forms[0][0].length && forms[0][1][0];
  if (plain && plain[1] === name && !plain[2]) continue;
  read[name] = forms;
}
// Blocks of one shape share their list: "=" stands for the name most of the rows have.
const shapes = [], shapeAt = new Map(), blocks = {};
for (const [name, forms] of Object.entries(read)) blocks[name] = forms.map(([keys, rows]) => {
  const main = rows[0][1], text = keys.join() + '|' + rows.map(([v, n, p]) => `${v}>${n === main ? '' : n}${p ? '[' + p : ''}`).join(';');
  if (!shapeAt.has(text)) { shapeAt.set(text, shapes.length); shapes.push(text); }
  return main + ':' + shapeAt.get(text);
}).join(' ');

// ---- Writing: the old name and value of every block this edition has ----
const olds = rules => { const o = []; for (const r of rules) { if (r.dup) continue; for (const all of spread(r)) for (const { p, s } of all) for (let d = 0; d < 16; d++) if (p.data === undefined || p.data === d) o.push({ id: r.id, d, t: r.t, s }); } return o; };
const rb = olds(rockOld), jo = olds(javaOld), ids = {};
for (const m of fs.readFileSync(E + D + 'legacy/JavaLegacyBlockIDResolver.java', 'utf8').matchAll(/put\("minecraft:(\w+)", (\d+)\)/g)) ids[m[1]] = +m[2];
const words = new Map();
for (const x of jo) { const id = ids[x.id]; // This edition keeps more slabs under the purpur numbers than 1.12 does.
  if (id && id < 256 && !/^purpur_(double_)?slab$/.test(x.id) && !words.has(id << 4 | x.d)) words.set(id << 4 | x.d, x); }
for (const r of java) for (const all of spread(r)) for (const { p, s } of all) { const w = look(r.id, Object.fromEntries(Object.entries(p).map(([k, v]) => [k, v === 1 && !/age|level|layers|rotation|stage|eggs|hatch|moisture|note|power$|bites|candles|delay|distance|pickles|charges|honey|dusted/.test(k) ? 'true' : v === 0 && !/age|level|layers|rotation|stage|eggs|hatch|moisture|note|power$|bites|candles|delay|distance|pickles|charges|honey|dusted/.test(k) ? 'false' : String(v)]))); if (!w) continue; const k = w[0] << 4 | w[1]; if (!words.has(k)) words.set(k, { t: r.t, s }); }
// The rest Java has no word for: smooth stone's plain slab, wood with its bark off, and scaffolding by its distance.
for (const [id, d, t, s] of [[205, 3, 'STONE_SLAB', { SLAB_TYPE: 'BOTTOM' }], [205, 11, 'STONE_SLAB', { SLAB_TYPE: 'TOP' }], [204, 3, 'STONE_SLAB', { SLAB_TYPE: 'DOUBLE' }]]) words.set(id << 4 | d, { t, s });
// Numbered the same in both: coral with 8 for a dead one, its fans, and tall seagrass.
for (const w of words.values()) if ('LIT' in w.s && /^(BLAST_FURNACE|SMOKER)$/.test(w.t)) w.s = { ...w.s, LIT: 'FALSE' };
const same16 = { 263: ['coral', 13], 264: ['coral_fan', 5], 265: ['coral_fan_dead', 5], 266: ['coral_fan_hang', 16], 267: ['coral_fan_hang2', 16], 268: ['coral_fan_hang3', 16], 270: ['seagrass', 3], 313: ['wood', 14], 320: ['scaffolding', 16], 321: ['bamboo_sapling', 1] };
const kind = t => t.replace(/^\w+_BED$/, 'BED').replace(/^\w*(SKULL|(ZOMBIE|PLAYER|CREEPER|DRAGON)\w*_HEAD)$/, 'SKULL').replace(/^\w+?(_WALL)?_BANNER$/, 'B$1');
const cost = (x, y) => { if (kind(x.t) !== kind(y.t)) return 99; let c = 0; for (const k in x.s) { if (/WATERLOGGED|NO_DROP|SHAPE|NORTH|EAST|SOUTH|WEST/.test(k) && !/MUSHROOM|VINE/.test(x.t)) continue; if (!(k in y.s)) c += .3; else if (String(x.s[k]) !== String(y.s[k])) c += /POWERED/.test(k) ? .5 : 3; } return c; };
const write = {}, none = [];
const byKind = new Map(); for (const y of rb) { const k = kind(y.t); if (!byKind.has(k)) byKind.set(k, []); byKind.get(k).push(y); }
for (const [w, x] of [...words].sort((a, b) => a[0] - b[0])) {
  const id = w >> 4, d = w & 15, now = PSE.bedrockwrite.plainName(id, d);
  // Doors are the same in both. Half of a tall plant takes its kind from the half below, which the writer sees to.
  if (/_door$/.test(Object.keys(ids).find(k => ids[k] === id) || '') || (id === 175 && d > 7)) continue;
  let best = null, least = 98;
  if (same16[id]) continue;
  for (const y of byKind.get(kind(x.t)) || []) { const c = cost(x, y) + (now && now[0] === y.id ? (now[1] === y.d ? 0 : .01) : .02); if (c < least) { least = c; best = y; } }
  if (!best) { none.push(w + ':' + x.t); continue; }
  if (now && now[0] === best.id && now[1] === best.d) continue;
  (write[id] ||= {})[d] = best.id + ':' + best.d;
}
for (const [id, [n, to]] of Object.entries(same16)) for (let d = 0; d < to; d++) (write[id] ||= {})[d] = n + ':' + d;
const wtext = Object.fromEntries(Object.entries(write).map(([id, l]) => { let at = ''; return [id, Object.entries(l).map(([d, v]) => { const [n, x] = v.split(':'), t = `${d}>${n === at ? '' : n}:${x}`; at = n; return t; }).join(' ')]; }));

const licence = fs.readFileSync(path.join(process.argv[2], 'LICENSE'), 'utf8').trim().split(/\r?\n/).map(l => ('// ' + l).trim()).join('\n');
fs.writeFileSync(path.join(ROOT, 'data/bedrockblocks.js'), `// What Bedrock Edition calls each block. Made by bench/bedrocktable.js from the block tables of Chunker
// (https://github.com/HiveGamesOSS/Chunker), which come under this licence:
//
${licence}
(() => {
  const PSE = (globalThis.PSE ||= {});
  PSE.bedrockblocks = {
    // Bedrock name: the Java block and the number of its shape, the form with the most states first.
    read: ${JSON.stringify(blocks)},
    // A shape: the states that matter | their values > another Java block, if not the main one [ its properties
    shapes: ${JSON.stringify(shapes)},
    // Number here: data > old Bedrock name (the one before when left out) : value
    write: ${JSON.stringify(wtext)},
  };
})();
`);
const count = {}; for (const p of problems) { const k = p.slice(0, 90); count[k] = (count[k] || 0) + 1; }
console.log('no', [...new Set(none.map(x => x.split(':')[1]))].join(' '));
console.log('rules', java.length, javaOld.length, rock.length, rockOld.length, '| read', Object.keys(blocks).length, 'shapes', shapes.length, '| write', Object.keys(write).length, '| no Bedrock block', none.length, none.slice(0, 20).join(' '));
console.log('problems', JSON.stringify(count).slice(0, 1200)); console.log('size', fs.statSync(path.join(ROOT, 'data/bedrockblocks.js')).size);
