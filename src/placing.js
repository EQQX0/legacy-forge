// The way a block turns when it is put down by hand, as in the game: by the side that was clicked and the way you look.
(() => {
  const PSE = (globalThis.PSE ||= {});
  const set = s => new Set(s.split(' ').map(Number));
  const STAIRS = set('53 67 108 109 114 128 134 135 136 156 163 164 180 203 291 292 293 323 324 325 326 327 328 329 330 331 332 333 334 335 336');
  const SLABS = set('44 126 182 205 312'), LOGS = set('17 162 170 202 216 295 296 297 298 299 300');
  const TORCH = set('50 75 76'), BUTTON = set('77 143 306 307 308 309 310'), TRAPDOOR = set('96 167 274 275 276 277 278'), RAIL = set('27 28 66 157');
  // Chests, furnaces, ladders and signs on a wall save their side the same way.
  const FRONT = set('54 130 146 61 62 352 355'), ON_WALL = set('65 68 177 342 343 344 345 346');
  // Those with their front to you, and those that point the way you look, of the ones that save south, west, north, east as 0 to 3.
  const TO_YOU = new Set([86, 91, 93, 94, 120, 149, 150, 348, 350, 360, ...Array.from({ length: 16 }, (_, i) => 235 + i)]);
  const AHEAD = set('107 183 184 185 186 187 354 359 361');
  const STANDING = set('63 176 337 338 339 340 341');
  // These can point up and down as well.
  const AIMED = set('23 29 33 137 158 210 211 362'), OBSERVER = 218, OUTWARD = new Set([198, 260, ...Array.from({ length: 16 }, (_, i) => 219 + i)]);
  // The numbers for each way: all six, the four around, stairs, and what hangs on a wall.
  const SIX = { down: 0, up: 1, north: 2, south: 3, west: 4, east: 5 }, FOUR = { south: 0, west: 1, north: 2, east: 3 };
  const RISE = { east: 0, west: 1, south: 2, north: 3 }, HANG = { east: 1, west: 2, south: 3, north: 4 }, TRAP = { north: 0, south: 1, west: 2, east: 3 };
  const BACK = { down: 'up', up: 'down', north: 'south', south: 'north', west: 'east', east: 'west' }, RIGHT = { north: 'east', east: 'south', south: 'west', west: 'north' };
  const flat = ([x, , z]) => (Math.abs(x) > Math.abs(z) ? (x > 0 ? 'east' : 'west') : z > 0 ? 'south' : 'north');
  const way = v => (Math.abs(v[1]) > Math.hypot(v[0], v[2]) ? (v[1] > 0 ? 'up' : 'down') : flat(v));
  // id and data are the block in hand, face the side of the block that was clicked, look the way you look, both as [x, y, z],
  // and high how far up that side it was, 0 to 1. Gives the data to save.
  function data(id, d, face, look, high = 0) {
    const on = face[1] > 0 ? 'up' : face[1] < 0 ? 'down' : face[0] || face[2] ? flat(face) : 'up', wall = on !== 'up' && on !== 'down';
    const ahead = flat(look), upper = on === 'down' || (wall && high > .5), side = wall ? on : BACK[ahead];
    if (STAIRS.has(id)) return RISE[ahead] | (upper ? 4 : 0);
    if (SLABS.has(id)) return (d & 7) | (upper ? 8 : 0);
    if (LOGS.has(id)) return (d & 3) | (!wall ? 0 : on === 'east' || on === 'west' ? 4 : 8);
    if (id === 155) return d < 2 ? d : !wall ? 2 : on === 'east' || on === 'west' ? 3 : 4;
    if (TORCH.has(id)) return wall ? HANG[on] : 5;
    if (BUTTON.has(id)) return wall ? HANG[on] : on === 'up' ? 5 : 0;
    if (id === 69) { const lies = ahead === 'east' || ahead === 'west'; return wall ? HANG[on] : on === 'up' ? (lies ? 6 : 5) : lies ? 0 : 7; }
    if (TRAPDOOR.has(id)) return TRAP[side] | (upper ? 8 : 0);
    if (RAIL.has(id)) return ahead === 'east' || ahead === 'west' ? 1 : 0;
    if (FRONT.has(id)) return SIX[BACK[ahead]];
    if (ON_WALL.has(id)) return SIX[side];
    if (id === 144) return wall ? SIX[on] : 1;
    if (id === 154) return wall ? SIX[BACK[on]] : 0;
    if (AIMED.has(id)) return SIX[BACK[way(look)]];
    if (id === OBSERVER) return SIX[way(look)];
    if (OUTWARD.has(id)) return SIX[on];
    if (TO_YOU.has(id)) return (d & 12) | FOUR[BACK[ahead]];
    if (AHEAD.has(id)) return (d & 12) | FOUR[ahead];
    if (id === 145) return (d & 12) | FOUR[RIGHT[ahead]];
    // A sign or banner on the ground turns in sixteenths, with its front to you.
    if (STANDING.has(id)) return Math.round(Math.atan2(look[0], -look[2]) / Math.PI * 8) & 15;
    if (id === 131) return FOUR[side];
    if (id === 127) return (d & 12) | FOUR[BACK[side]];
    if (id === 106) return 1 << FOUR[BACK[side]];
    return d;
  }
  PSE.placing = { data };
})();
