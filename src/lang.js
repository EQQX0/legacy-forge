// The languages of the site, the way Minecraft Java does them: one file of key and text per language, English under it, and %s where something is filled in.
// The files are scripts in lang/, because the page may not fetch. lang/names/ has the game's own names, by the English name the site uses.
(() => {
  const PSE = (globalThis.PSE ||= {});
  // As the game lists them: name, region, and whether the text runs from right to left. tag is what browsers call the language.
  const LIST = [
    { code: 'en_us', tag: 'en', name: 'English', region: 'US' },
    { code: 'fr_fr', tag: 'fr', name: 'Français', region: 'France' },
    { code: 'es_es', tag: 'es', name: 'Español', region: 'España' },
    { code: 'de_de', tag: 'de', name: 'Deutsch', region: 'Deutschland' },
    { code: 'ar_sa', tag: 'ar', name: 'العربية', region: 'العالم العربي', rtl: true },
  ];
  const texts = {}, names = {}, BASE = 'en_us', KEY = 'language', page = globalThis.document;
  const known = code => LIST.find(l => l.code === code);
  let now = LIST[0], plural = new Intl.PluralRules('en'), errors = null;
  const has = key => texts[now.code]?.[key] ?? texts[BASE]?.[key];

  // In a language from right to left, what is filled in keeps its own direction, and a text that begins with a Latin word still runs from the right.
  const alone = v => (now.rtl ? '\u2068' + v + '\u2069' : String(v));
  const LATIN_FIRST = /^[^\p{L}]*(?!\p{Script=Arabic})\p{L}/u;
  const turn = text => (now.rtl && (LATIN_FIRST.test(text) || /^[^\p{L}%]*%/u.test(text)) ? '\u200f' + text : text);
  // .zip, /encrypt, 1-9 and Latin words in quotes stay the way they are written.
  const latin = text => (now.rtl ? text.replace(/(?<=«)[\x20-\x7e]+(?=»)|(?<![\w%$])[./][\w%$./]*[\w$]|(?<![\w-])\d+-\d+(?![\w-])/g, '\u2066$&\u2069') : text);
  // The text cut at its places: strings, and the number of what goes in between.
  function cut(key) {
    const text = latin(turn(String(has(key) ?? key))), out = [];
    let at = 0, next = 0;
    for (const m of text.matchAll(/%(?:(\d+)\$)?([s%])/g)) {
      out.push(text.slice(at, m.index));
      if (m[2] === '%') out.push('%'); else out.push(m[1] ? m[1] - 1 : next++);
      at = m.index + m[0].length;
    }
    out.push(text.slice(at));
    return out;
  }
  const t = (key, ...args) => cut(key).map(p => (typeof p === 'number' ? (args[p] == null ? '' : alone(args[p])) : p)).join('');
  // The same for a text with elements in it: a list for UI.h.
  const parts = (key, ...args) => cut(key).map(p => (typeof p === 'number' ? (typeof args[p] === 'object' ? args[p] : alone(args[p])) : p)).filter(p => p !== '');
  // A text about a number of things. The number itself is its first %s, unless other is given in its place.
  const form = (key, n) => { const kind = key + '.' + plural.select(+String(n).replace(/,/g, '')); return has(kind) != null ? kind : key + '.other'; };
  const tn = (key, n, ...args) => t(form(key, n), n, ...args);
  // The two together: a text with elements in it, in the form for this many. The number is only in it when it is one of the elements.
  const partsN = (key, n, ...args) => parts(form(key, n), ...args);
  // One of the game's names, or what it is made of, from the English one.
  const name = text => names[now.code]?.[text] ?? text;

  // A name or a line on an item that this site made, such as those of the ready kits. In the save it is English, on the page it reads like the rest.
  const own = text => names[now.code]?.['kit:' + text] ?? (/^(Generator: |[\d.]+ items per second)/.test(text) ? said(text) : text);

  // src/ speaks English, because it also runs without a page. What it says is found again here among the texts that start with "said.".
  const escape = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // What is filled in may be a name as well, written small, and with a number before it.
  const word = s => { const [, n, rest] = /^(\d+ )?([^]*)$/.exec(s), big = rest.charAt(0).toUpperCase() + rest.slice(1); return (n || '') + (names[now.code]?.[rest] ?? names[now.code]?.[big] ?? rest); };
  function said(message) {
    const text = String(message ?? '');
    if (now.code === BASE) return text;
    errors ||= Object.entries(texts[BASE] || {}).filter(([k]) => k.startsWith('said.')).map(([k, v]) => [k, new RegExp('^' + v.split('%s').map(s => escape(s.replace(/%%/g, '%'))).join('([^]*?)') + '$'), v.length]).sort((a, b) => b[2] - a[2]);
    for (const [key, what] of errors) { const m = what.exec(text); if (m) return t(key, ...m.slice(1).map(word)); }
    return text;
  }

  function put(code, list) { texts[code] = { ...texts[code], ...list }; errors = null; }
  function use(code) { now = known(code) || LIST[0]; plural = new Intl.PluralRules(now.tag); }
  const remembered = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
  // What was picked here before, or else the first language of the browser that there is.
  const first = (picked, wanted = []) => known(picked)?.code || wanted.map(w => LIST.find(l => l.tag === String(w).toLowerCase().split('-')[0])?.code).find(Boolean) || BASE;
  // The files of a language that are not here yet.
  const files = code => (code === BASE ? [] : [texts[code] ? null : `lang/${code}.js`, names[code] ? null : `lang/names/${code}.js`].filter(Boolean));

  // What is written in the page itself: data-t is its text, data-t-title and data-t-label its tooltip and its name for screen readers.
  function apply() {
    page.documentElement.lang = now.tag;
    // Elements in it go where its %s are.
    for (const el of page.querySelectorAll('[data-t]')) { kids.has(el) || kids.set(el, [...el.children]); el.replaceChildren(...parts(el.dataset.t, ...kids.get(el))); }
    for (const el of page.querySelectorAll('[data-t-title]')) el.title = t(el.dataset.tTitle);
    for (const el of page.querySelectorAll('[data-t-label]')) el.setAttribute('aria-label', t(el.dataset.tLabel));
  }
  const kids = new WeakMap();
  const load = src => new Promise((done, fail) => { const s = page.createElement('script'); s.src = src; s.onload = done; s.onerror = () => { s.remove(); fail(new Error(src)); }; page.head.append(s); });
  // Another language, at once. The page is drawn again by whoever listens for "language".
  // When another one is picked while the files of this one still load, the last pick counts.
  let latest = 0;
  async function set(code) {
    const mine = ++latest;
    if (page) try { await Promise.all(files(code).map(load)); } catch (e) { if (mine === latest) throw e; }
    if (mine !== latest) return;
    use(code);
    if (!page) return;
    try { localStorage.setItem(KEY, code); } catch { /* it is only not remembered */ }
    apply();
    dispatchEvent(new Event('language'));
  }

  // A file name from a save or a computer. Between two marks, so that the line it starts keeps its own direction.
  const file = text => (now.rtl ? `\u2066${text}\u2069` : text);

  PSE.t = t; PSE.tn = tn;
  PSE.lang = {
    list: LIST, put, set, name, own, said, file, parts, partsN, first, apply, texts, names,
    putNames: (code, list) => { names[code] = { ...names[code], ...list }; },
    get now() { return now; },
    // For dates. The digits stay the ones of the game.
    get locale() { return now.rtl ? now.tag + '-u-nu-latn' : now.tag; },
  };
  if (!page?.currentScript) return;
  use(first(remembered(), navigator.languages));
  // Written into the page while it is being read, so the texts are there before anything is drawn.
  const from = page.currentScript.getAttribute('src').replace('src/lang.js', '');
  for (const f of [`lang/${BASE}.js`, ...files(now.code)]) page.write(`<script src="${from}${f}"></` + 'script>');
})();
