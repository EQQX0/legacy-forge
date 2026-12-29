// The Text tool of the Map page: a word in giant block letters, in a font, size and colors of one's own.
(() => {
  const PSE = globalThis.PSE, UI = PSE.ui, { h } = UI, S = UI.state, T = PSE.blocktext, num = UI.num;
  const M = { text: 'Steve', font: T.FONTS[0], size: 60, colors: 'original', own: null };
  const family = f => 'Block text ' + f.key, css = (f, px) => `${f.key === 'future' ? 900 : 400} ${px}px "${family(f)}"`;
  // The fonts are only loaded once somebody opens this tool.
  let loading = null, ready = false;
  const load = () => (loading ||= Promise.all(T.FONTS.map(async f => {
    const face = new FontFace(family(f), `url(ui/fonts/${f.file}.woff2)`, { weight: f.key === 'future' ? '900' : '400' });
    document.fonts.add(await face.load());
  })).then(() => { ready = true; }, e => { loading = null; throw e; }));

  const pen = () => (pen.g ||= h('canvas').getContext('2d', { willReadFrequently: true }));
  // One letter as T.layout takes it. down moves it by a part of a block. It is drawn large and scaled, for at its own size a font rounds its heights.
  const LARGE = 1024;
  function letter(f, ch, px, down) {
    const g = pen(), k = px / LARGE; g.font = css(f, LARGE);
    const m = g.measureText(ch), left = Math.ceil(m.actualBoundingBoxLeft * k) + 2, up = Math.ceil(m.actualBoundingBoxAscent * k) + 2;
    const w = left + Math.ceil(m.actualBoundingBoxRight * k) + 2, tall = up + Math.ceil(m.actualBoundingBoxDescent * k) + 2;
    if (!ch.trim() || w < 5 || tall < 5) return { w: 0, h: 0, adv: m.width * k };
    if (g.canvas.width < w) g.canvas.width = w;
    if (g.canvas.height < tall) g.canvas.height = tall;
    g.clearRect(0, 0, w, tall); g.font = css(f, LARGE);
    g.setTransform(k, 0, 0, k, left, up + down); g.fillText(ch, 0, 0); g.resetTransform();
    const px4 = g.getImageData(0, 0, w, tall).data, on = new Uint8Array(w * tall);
    for (let i = 0; i < on.length; i++) on[i] = px4[i * 4 + 3] > 127 ? 1 : 0;
    return { x: -left, y: -up, w, h: tall, g: on, adv: m.width * k };
  }
  // The word, as high as asked for. Small letters alone are as high as they would be beside a capital.
  function word(f, text, size) {
    const g = pen(), chars = [...text]; g.font = css(f, LARGE);
    const all = [...chars.filter(c => c.trim()), 'H'].map(c => g.measureText(c)), whole = Math.max(...all.map(m => m.actualBoundingBoxAscent)) + Math.max(...all.map(m => m.actualBoundingBoxDescent));
    const cap = g.measureText('H').actualBoundingBoxAscent, gap = Math.max(1, Math.round(size * .045));
    const make = (px, down = 0) => { const drawn = new Map(chars.map(c => [c, null])); for (const c of drawn.keys()) drawn.set(c, letter(f, c, px, down)); return T.layout(chars.map(c => drawn.get(c)), gap); };
    if (f.squares) {
      const high = Math.max(1, Math.round(whole / LARGE * f.squares));
      return make(f.squares * Math.max(1, Math.min(Math.floor(T.MAX / high), Math.round(size / high))));
    }
    let px = size * LARGE / whole, best = make(px);
    // Rounding makes it a block too high or too low, so the size of the font is closed in on. A word of only low letters cannot be measured this way.
    const fills = whole > cap + 1 || chars.some(c => g.measureText(c).actualBoundingBoxAscent >= cap * .95);
    if (!best || best.h === size) return best;
    if (!fills) { while (best.h > size) best = make(px *= .995); return best; }
    let low = px * .8, high = px * 1.2; best = null;
    for (let i = 0; i < 9; i++) {
      const two = [make(px), make(px, .5)], m = two.find(x => x.h === size) || two[0];
      if (m.h <= size && (!best || m.h > best.h)) best = m;
      if (m.h === size) break;
      if (m.h < size) low = px; else high = px;
      px = (low + high) / 2;
    }
    return best;
  }

  const colors = () => (M.colors === 'own' ? M.own : T.COLOURS[M.colors] || M.font.own);
  const rgb = b => (b.id ? `rgb(${PSE.blockColor(b.id, b.data).join()})` : 'transparent');
  // In blocks from side to side, or 0 when the save does not say.
  const worldWide = () => (PSE.world.readLevel(S.session.archive.get('level.dat')).XZSize || 0) * 16;

  // shared.see3d turns the 3D view on. done gets the building and its name.
  UI.textPage = (shared, done) => {
    const names = { poster: UI.t('blocktext.poster'), stencil: UI.t('blocktext.stencil'), street: UI.t('blocktext.street'), future: UI.t('blocktext.future'), graffiti: UI.t('blocktext.graffiti'), gothic: UI.t('blocktext.gothic'), pixel: UI.t('blocktext.pixel'), western: UI.t('blocktext.western') };
    const cv = h('canvas', { className: 'b-art-view', role: 'img', 'aria-label': UI.t('blocktext.preview') }), info = h('p', { role: 'status' }), note = h('p', { className: 'note', role: 'status', hidden: true });
    const room = h('div', {}, cv), wide = worldWide();
    let shape = null, made = null, soon = 0, later = 0;
    const building = () => (made ||= T.build(shape, colors(), M.size, !!M.font.squares));
    const place = h('button', { type: 'button', className: 'primary', onclick: () => done(building(), T.clean(M.text).trim()) }, UI.t('buildings.place_it_in_my_world'));
    const see = h('button', { type: 'button', onclick: () => { shared.see3d = !shared.see3d; UI.render(); } }, UI.t(shared.see3d ? 'blocktext.close_3d' : 'gui.3d_view'));
    // One view for every word: making a new one each time fills the graphics card until the browser gives up. The camera moves only when the size changed.
    const show3 = () => {
      if (!shared.see3d) return;
      if (place.disabled) return room.replaceChildren(cv);
      const s = building(), at = [s.w / 2, 1 + s.h / 2, s.l / 2], dist = Math.max(30, Math.max(s.w, s.h) * 1.3);
      const sized = [s.w, s.h, s.l].join(), look = M.shown !== sized && [...at, dist]; M.shown = sized;
      room.replaceChildren(UI.world3d(PSE.schematic.asWorld(s), 0, at, { slot: 'building', owner: M, key: JSON.stringify([M.text, M.font.key, M.size, colors()]), dist, look }));
    };
    const paint = () => {
      if (!ready) return;
      const text = T.clean(M.text), none = T.lacks(M.font, text), can = [...text].filter(c => !none.includes(c)).join('');
      shape = can.trim() ? word(M.font, can, M.size) : null; made = null;
      const deep = T.look(M.size).deep, tooWide = shape && wide && shape.w > wide, tooBig = shape && shape.w * shape.h * deep > PSE.schematic.MAX;
      cv.hidden = !shape; place.disabled = see.disabled = !shape || tooWide || tooBig;
      if (shape) {
        const cells = T.front(shape, M.size, !!M.font.squares), c = colors(), of = [null, ...c.face, c.edge].map(b => (b?.id ? [...PSE.blockColor(b.id, b.data), 255] : [0, 0, 0, 0]));
        cv.width = shape.w; cv.height = shape.h;
        const g = cv.getContext('2d'), img = g.createImageData(shape.w, shape.h);
        for (let i = 0; i < cells.length; i++) if (cells[i]) img.data.set(of[cells[i]], i * 4);
        g.putImageData(img, 0, 0);
        info.textContent = UI.t('blocktext.size_now', num(shape.w), num(shape.h), num(deep), num(T.count(cells, M.size)));
      } else info.textContent = UI.t('blocktext.type_something');
      const says = [none.length && UI.t('blocktext.font_lacks', none.join(' ')), tooWide ? UI.t('blocktext.too_wide', num(wide)) : tooBig && UI.t('buildings.build_too_big', num(shape.w * shape.h * deep), num(PSE.schematic.MAX))].filter(Boolean);
      note.textContent = says.join(' '); note.hidden = !says.length;
      clearTimeout(later); later = setTimeout(show3, 250);
    };
    const change = () => { cancelAnimationFrame(soon); soon = requestAnimationFrame(paint); };

    const text = h('input', { type: 'text', maxLength: T.LONGEST, value: M.text, 'aria-label': UI.t('gui.text'), autocomplete: 'off', spellcheck: false, dir: 'auto' });
    text.oninput = () => { M.text = text.value; label(); change(); };
    const fonts = h('div', { className: 'bt-picks bt-fonts', role: 'group', 'aria-label': UI.t('blocktext.font') }, T.FONTS.map(f => {
      const el = h('button', { type: 'button', 'aria-label': names[f.key], title: names[f.key], style: `font-family:"${family(f)}"${f.squares ? ';font-size:16px' : ''}`, onclick: () => { M.font = f; press(); change(); } });
      return el;
    }));
    // Each button shows the start of the word in its own font.
    const label = () => { const word = [...T.clean(M.text).trim()].slice(0, 5).join('') || 'Abc'; T.FONTS.forEach((f, i) => { fonts.children[i].textContent = T.lacks(f, word).length ? 'Abc' : word; }); };
    const SETS = [['original', UI.t('blocktext.original')], ['red', UI.nm('Red')], ['blue', UI.nm('Blue')], ['gold', UI.t('blocktext.black_and_gold')], ['own', UI.t('blocktext.own')]];
    const swatches = SETS.map(() => h('i', { 'aria-hidden': 'true' }));
    const sets = h('div', { className: 'bt-picks bt-colors', role: 'group', 'aria-label': UI.t('gui.color') }, SETS.map(([key, name], i) =>
      h('button', { type: 'button', onclick: () => { if (key === 'own') M.own ||= structuredClone(colors()); M.colors = key; press(); change(); } }, swatches[i], name)));
    const own = h('div', { className: 'bt-own' });
    const pick = (title, now, set) => h('div', { className: 'f' }, title, UI.blockPick(title, now, to => { set(to); press(); change(); }));
    const press = () => {
      T.FONTS.forEach((f, i) => fonts.children[i].setAttribute('aria-pressed', String(f === M.font)));
      SETS.forEach(([key], i) => {
        sets.children[i].setAttribute('aria-pressed', String(key === M.colors));
        const c = key === 'own' ? M.own || colors() : T.COLOURS[key] || M.font.own, [low, mid, top] = c.face.map(rgb);
        swatches[i].style.background = `linear-gradient(${top} 33%,${mid} 33% 66%,${low} 66%)`; swatches[i].style.borderColor = rgb(c.edge);
      });
      own.hidden = M.colors !== 'own';
      own.replaceChildren(...(own.hidden ? [] : [
        pick(UI.t('blocktext.top'), M.own.face[2], b => { M.own.face[2] = b; }), pick(UI.t('blocktext.middle'), M.own.face[1], b => { M.own.face[1] = b; }), pick(UI.t('blocktext.bottom'), M.own.face[0], b => { M.own.face[0] = b; }),
        pick(UI.t('blocktext.edge'), M.own.edge, b => { M.own.edge = b; }), pick(UI.t('blocktext.sides'), M.own.side, b => { M.own.side = b; })]));
    };
    const size = h('input', { type: 'number', min: T.MIN, max: T.MAX, step: 1, value: M.size });
    const tall = UI.slide(size, T.MAX, UI.t('blocktext.height'));
    const sized = () => { const n = Math.round(+size.value); if (n >= T.MIN && n <= T.MAX) { M.size = n; change(); } };
    size.addEventListener('input', sized); tall.querySelector('[type=range]').addEventListener('input', sized);

    label(); press(); place.disabled = see.disabled = !ready;
    if (ready) paint();
    else { info.textContent = UI.t('page.loading'); load().then(paint, () => { info.textContent = ''; UI.toast(UI.t('blocktext.fonts_did_not_load'), 'bad'); }); }
    const panel = h('div', { className: 'card b-art' }, h('h2', {}, UI.t('gui.text')), text, h('div', { className: 'f' }, UI.t('blocktext.font')), fonts, h('div', { className: 'f' }, UI.t('gui.color')), sets, own,
      h('div', { className: 'f' }, UI.t('blocktext.height'), tall), info, note, h('div', { className: 'row' }, place, see));
    return h('div', { className: 'wm bt' }, room, panel);
  };
})();
