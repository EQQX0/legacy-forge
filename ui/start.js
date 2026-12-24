// The first page after a save opens: a few big choices, so nobody has to guess which tab does what.
(() => {
  const PSE = globalThis.PSE, UI = PSE.ui, { h } = UI;
  // icon, name, page, and the map tool to open it with
  const CHOICES = () => [
    ['mob/player', UI.t('start.edit_a_player'), 'players'],
    ['golden_apple', UI.t('nav.loot'), 'loot'],
    ['chest', UI.t('gui.import_a_build'), 'map', 'import'],
    ['filled_map', UI.t('start.put_a_picture_on_a_map'), 'maps'],
    ['clock', UI.t('start.change_time_and_weather'), 'world'],
    ['ender_pearl', UI.t('gui.convert_a_world'), 'convert'],
  ];
  function start() {
    return h('div', {}, h('h1', {}, UI.t('start.what_do_you_want_to_do')),
      h('div', { className: 'start' }, CHOICES().map(([icon, name, page, tool]) =>
        h('a', { className: 'start-card', href: '#' + page, onclick: tool ? () => { UI.mapTool(tool); } : null }, UI.icon(icon), h('span', {}, name)))));
  }
  UI.pages = { start: ['nav.start', start], ...UI.pages };
})();
