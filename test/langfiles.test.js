// The language files against each other, against the code that asks for their texts, and against the letters in the fonts.
const { test } = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), path = require('node:path'), zlib = require('node:zlib');
const ROOT = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(ROOT, f), 'utf8'), list = d => fs.readdirSync(path.join(ROOT, d)).filter(f => f.endsWith('.js')).map(f => d + '/' + f);
require('../src/lang.js');
const L = PSE.lang, OTHERS = L.list.map(l => l.code).filter(c => c !== 'en_us');
require('../lang/en_us.js');
for (const c of OTHERS) { require(`../lang/${c}.js`); require(`../lang/names/${c}.js`); }
const EN = L.texts.en_us, FORM = /\.(zero|one|two|few|many|other)$/;
const plural = k => FORM.test(k) && (k.replace(FORM, '.one') in EN) && (k.replace(FORM, '.other') in EN);
const places = s => (s.match(/%(\d\$)?s/g) || []).length;

test('every language has the texts of English, and no others', () => {
  for (const c of OTHERS) {
    const forms = new Intl.PluralRules(L.list.find(l => l.code === c).tag).resolvedOptions().pluralCategories.filter(f => f !== 'many' || c === 'ar_sa');
    const want = new Set(Object.keys(EN).flatMap(k => (plural(k) ? forms.map(f => k.replace(FORM, '.' + f)) : [k])));
    assert.deepEqual([...want].filter(k => !(k in L.texts[c])), [], c + ' misses these');
    assert.deepEqual(Object.keys(L.texts[c]).filter(k => !want.has(k)), [], c + ' has these too many');
  }
});
test('a text has the same places to fill in, in every language', () => {
  const off = [];
  for (const c of OTHERS) for (const [k, v] of Object.entries(L.texts[c])) {
    assert.ok(v.trim() || !EN[k]?.trim(), c + ' ' + k + ' is empty');
    // One and two can be said without the number.
    if (places(v) !== places(EN[k] ?? EN[k.replace(FORM, '.other')]) && !(c === 'ar_sa' && /\.(one|two)$/.test(k))) off.push(c + ' ' + k);
    if (v.includes('||')) off.push(c + ' ' + k + ' has forms in one line');
    if (/%(?!(\d\$)?[s%])/.test(v)) off.push(c + ' ' + k + ' has a loose %');
  }
  assert.deepEqual(off.filter(k => !/loose/.test(k) || !/%(?!(\d\$)?[s%])/.test(EN[k.split(' ')[1]] || '')), []);
});
test('every language has the same names', () => {
  const names = c => Object.keys(L.names[c]).sort();
  for (const c of OTHERS) assert.deepEqual(names(c), names('fr_fr'), c);
});
test('every name of the game the site can show has its translation', () => {
  const shown = JSON.parse(require('node:child_process').execFileSync(process.execPath, [path.join(ROOT, 'bench/langnames.js')], { encoding: 'utf8' }));
  assert.ok('tnt minecart' in shown && 'Piston head' in shown);
  for (const c of OTHERS) assert.deepEqual(Object.keys(shown).filter(n => !(n in L.names[c])), [], c);
});
test('the code only asks for texts there are, and there are none it does not ask for', () => {
  const code = [...list('src'), ...list('ui')].filter(f => f !== 'src/lang.js').map(read).join('\n') + ['index.html', '404.html', 'privacy.html', 'terms.html'].map(read).join('\n');
  const said = new Set([...code.matchAll(/['"`]([a-z0-9_]+\.[a-z0-9_]+)['"`]/g)].map(m => m[1])), groups = new Set(Object.keys(EN).map(k => k.split('.')[0]));
  const asked = [...code.matchAll(/(?:UI\.|PSE\.|\b)(?:t|tn|parts|partsN)\('([a-z0-9_.]+)'[,)]/g), ...code.matchAll(/data-t(?:-title|-label)?="([^"]+)"/g)].map(m => m[1]);
  assert.deepEqual([...new Set(asked)].filter(k => groups.has(k.split('.')[0]) && !(k in EN) && !(k + '.other' in EN)), []);
  // Some keys are put together: 'gui.' + kind. Those are asked for by their first part.
  const starts = [...code.matchAll(/'([a-z0-9_]+\.[a-z0-9_]*)' \+/g), ...code.matchAll(/`([a-z0-9_]+\.[a-z0-9_]*)\$\{/g)].map(m => m[1]);
  const loose = [...code.matchAll(/'([a-z0-9_ ]+)'/g)].flatMap(m => m[1].split(' ')), words = new Set(loose);
  assert.deepEqual(Object.keys(EN).filter(k => {
    const base = k.replace(FORM, '');
    return !k.startsWith('said.') && !said.has(k) && !said.has(base) && !starts.some(s => k.startsWith(s) && (words.has(base.slice(s.length).replace(/_n$/, '')) || words.has(base.slice(s.length)) || words.has(k.slice(s.length))));
  }), []);
});
test('no text for people is written in the pages\' code', () => {
  const bad = [];
  // What is called the same everywhere, and what goes into a save.
  const same = /^(PS4|HTOS|HTOS Discord|Discord|Legacy Forge|minecraft-schematics\.com|minecraft:diamond_sword|Java|EQQX2|Steps\.txt|Google Drive|X|Y|Z)$/;
  for (const f of list('ui')) for (const [i, line] of read(f).split('\n').entries()) {
    if (/^\s*\/\//.test(line)) continue;
    for (const re of [/\bh\('[a-z0-9]+', (?:\{[^{}]*\}|null), '([^']+)'/g, /(?:toast|confirm|field|button)\('([^']+)'/g, /(?:'aria-label'|title|placeholder|label): '([^']+)'/g, /UI\.screen\('[a-z]+', '([^']+)'/g])
      for (const m of line.matchAll(re)) if (/[A-Za-z]{2}/.test(m[1]) && !same.test(m[1])) bad.push(`${f}:${i + 1} ${m[1]}`);
  }
  assert.deepEqual(bad, []);
});
test('what the code says when something goes wrong is in the language files', async () => {
  // Only for whoever works on the site: something in the code itself is wrong.
  const inside = /^(Unknown (NBT tag|console)|Not an NBT compound|Could not draw the chunk|A worker could not|Block \d|minecraft:|GAMEDATA)/, bad = new Set();
  await L.set('fr_fr');
  for (const f of [...list('src'), ...list('ui')]) for (const [i, line] of read(f).split('\n').entries())
    for (const m of line.matchAll(/(?:new Error\(|return |\? |: )(['"`])([A-Z](?:(?!\1)[^\\]|\\.)+ (?:(?!\1)[^\\]|\\.)*[.!?)])\1/g)) {
      const text = m[2].replace(/\\'/g, "'").replace(/\$\{[^}]*'your save has'[^}]*\}/, 'your save has').replace(/\$\{[^}]*\}/g, '7');
      if (!inside.test(text) && L.said(text) === text && L.name(text) === text) bad.add(`${f}:${i + 1} ${text}`);
    }
  await L.set('en_us');
  assert.deepEqual([...bad], []);
});

// Which letters a font has, from its cmap table.
function letters(file) {
  const b = fs.readFileSync(path.join(ROOT, file)), has = new Set();
  let data = b, at = null;
  if (b.toString('latin1', 0, 4) === 'wOF2') {
    let p = 48, total = 0;
    const num = () => { let n = 0; for (;;) { const x = b[p++]; n = n * 128 + (x & 127); if (!(x & 128)) return n; } };
    for (let i = 0; i < b.readUInt16BE(12); i++) {
      const flag = b[p++], known = flag & 63, tag = known === 63 ? b.toString('latin1', p, p += 4) : known === 0 ? 'cmap' : '', shape = known === 10 || known === 11 || tag === 'glyf' || tag === 'loca';
      const size = num(), stored = shape ? (flag >> 6 !== 3 ? num() : size) : flag >> 6 ? num() : size;
      if (tag === 'cmap') at = total;
      total += stored;
    }
    data = zlib.brotliDecompressSync(b.subarray(p, p + b.readUInt32BE(20)));
  } else for (let i = 0; i < b.readUInt16BE(4); i++) if (b.toString('latin1', 12 + i * 16, 16 + i * 16) === 'cmap') at = b.readUInt32BE(20 + i * 16);
  const c = data.subarray(at);
  for (let i = 0; i < c.readUInt16BE(2); i++) {
    const t = c.subarray(c.readUInt32BE(8 + i * 8));
    if (t.readUInt16BE(0) === 12) for (let g = 0; g < t.readUInt32BE(12); g++) for (let u = t.readUInt32BE(16 + g * 12); u <= t.readUInt32BE(20 + g * 12); u++) has.add(u);
    if (t.readUInt16BE(0) === 4) { const n = t.readUInt16BE(6) / 2; for (let s = 0; s < n; s++) for (let u = t.readUInt16BE(16 + n * 2 + s * 2); u <= t.readUInt16BE(14 + s * 2) && u < 65535; u++) has.add(u); }
  }
  return has;
}
test('the fonts have every letter that is used', () => {
  const has = new Set([...letters('ui/pixel.ttf'), ...letters('ui/unifont-ar.woff2')]), missing = new Set();
  assert.ok(has.has(0x41) && has.has(0xe9) && has.has(0x628));
  for (const l of L.list) for (const v of [...Object.values(L.texts[l.code]), ...Object.values(L.names[l.code] || {}), l.name, l.region]) for (const ch of v) if (ch > ' ' && !/[\u2066-\u2069]/.test(ch) && !has.has(ch.codePointAt(0))) missing.add(ch + ' U+' + ch.codePointAt(0).toString(16) + ' ' + l.code);
  assert.deepEqual([...missing], []);
});
test('from right to left, .zip and /encrypt keep their dot and slash in front', async () => {
  await L.set('ar_sa');
  assert.match(PSE.t('pages.download_my_edited_save_zip'), /\u2066\.zip\u2069/);
  assert.match(PSE.t('pages.in_your_bot_thread_run_encrypt', '0', '0'), /\u2066\/encrypt\u2069/);
  await L.set('en_us');
});

test('the page is put in the language before the other scripts load', () => {
  const html = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'index.html'), 'utf8');
  const at = html.indexOf('PSE.lang.apply()');
  assert.ok(at > html.lastIndexOf('data-t'), 'after the last text of the page');
  assert.ok(at < html.indexOf('<script src="src/nbt.js">'), 'before the first of the other scripts');
});
test('potions of another kind and glass of another colour have another name', () => {
  for (const [code, names] of Object.entries(L.names)) {
    for (const n of Object.keys(names).filter(n => n.startsWith('Lingering '))) assert.notEqual(names[n], names[n.replace('Lingering ', 'Splash ')], `${code}: ${n}`);
    for (const what of ['stained glass', 'stained glass pane', 'glazed terracotta', 'concrete', 'wool']) {
      const all = Object.entries(names).filter(([n]) => n.replace(/^(Light )?\w+ /, '') === what).map(([, v]) => v);
      assert.equal(new Set(all).size, all.length, `${code}: ${what}`);
    }
    for (const [n, v] of Object.entries(names)) assert.equal(v, v.trim(), `${code}: ${n}`);
  }
});
