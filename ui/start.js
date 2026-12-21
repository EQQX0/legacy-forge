// The first page after a save opens: a few big choices, so nobody has to guess which tab does what.
(() => {
  const PSE = globalThis.PSE, UI = PSE.ui, { h } = UI;
  // icon, name, page, and the map tool to open it with
  const CHOICES = [
    ['mob/player', 'Edit a player', 'players'],
    ['golden_apple', 'Spawn loot', 'loot'],
    ['chest', 'Add a building', 'map', 'import'],
    ['filled_map', 'Put a picture on a map', 'maps'],
    ['clock', 'Change time and weather', 'world'],
    ['ender_pearl', 'Convert a world', 'convert'],
    ['emerald', 'Save to my PS4', 'export'],
  ];
  function start() {
    return h('div', {}, h('h1', {}, 'What do you want to do?'),
      h('div', { className: 'start' }, CHOICES.map(([icon, name, page, tool]) =>
        h('a', { className: 'start-card', href: '#' + page, onclick: tool ? () => { UI.mapTool(tool); } : null }, UI.icon(icon), h('span', {}, name)))));
  }
  UI.pages = { start: ['Start', start], ...UI.pages };
})();
