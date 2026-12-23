// What a block's data number says beyond which block it is: which way it faces, whether it is open, how grown or how deep.
(() => {
  const PSE = (globalThis.PSE ||= {});
  const SIDES4 = ['south', 'west', 'north', 'east'], DIRS6 = ['down', 'up', 'north', 'south', 'west', 'east'], WALL = ['', 'east', 'west', 'south', 'north'];
  const ids = s => new Set(s.split(' ').map(Number));
  const STAIRS = ids('53 67 108 109 114 128 134 135 136 156 163 164 180 203 291 292 293 323 324 325 326 327 328 329 330 331 332 333 334 335 336');
  const SLABS = ids('44 126 182 205 312'), LOGS = ids('17 162'), CROPS = ids('59 141 142 244');
  const DOORS = ids('64 71 193 194 195 196 197'), GATES = ids('107 183 184 185 186 187'), TRAPDOORS = ids('96 167');
  const FACING6 = ids('23 158 29 33 154'), FACING4_CHEST = ids('54 130 146 61 62 65 68');
  const STAIR_DIRS = ['east', 'west', 'south', 'north'];
  const open = d => (d & 4 ? 'open' : 'closed');
  // Short words for the part of the data that is not the variant. An empty string says there is nothing more to tell.
  function describe(id, d = 0) {
    const out = [];
    if (STAIRS.has(id)) out.push(`rising to the ${STAIR_DIRS[d & 3]}`, d & 4 ? 'upside down' : null);
    else if (SLABS.has(id)) out.push(d & 8 ? 'top half' : 'bottom half');
    else if (LOGS.has(id)) { const a = (d >> 2) & 3; out.push(['upright', 'east to west', 'north to south', 'bark on every side'][a]); }
    else if (id === 8 || id === 9 || id === 10 || id === 11) out.push((d & 7) === 0 && id % 2 ? 'source' : `flowing, level ${d & 7}`, d & 8 ? 'falling' : null);
    else if (id === 60) out.push(d > 0 ? 'wet' : 'dry');
    else if (CROPS.has(id)) out.push(`growth ${d} of 7`);
    else if (id === 78) out.push(`${(d & 7) + 1} ${(d & 7) ? 'layers' : 'layer'}`);
    else if (id === 81 || id === 83 || id === 127) out.push(`age ${d}`);
    else if (id === 50 || id === 75 || id === 76) out.push(d === 5 || !d ? 'standing' : `on the ${WALL[d] || '?'} wall`);
    else if (FACING6.has(id)) out.push(`facing ${DIRS6[d & 7] || '?'}`, d & 8 ? 'powered or extended' : null);
    else if (FACING4_CHEST.has(id)) out.push(`facing ${DIRS6[d & 7] || '?'}`);
    else if (id === 86 || id === 91) out.push(`facing ${SIDES4[d & 3]}`);
    else if (DOORS.has(id)) out.push(d & 8 ? 'upper half' : `${['east', 'south', 'west', 'north'][d & 3]}, ${open(d)}`);
    else if (GATES.has(id)) out.push(`facing ${SIDES4[d & 3]}`, open(d));
    else if (TRAPDOORS.has(id)) out.push(['north', 'south', 'west', 'east'][d & 3], open(d), d & 8 ? 'top' : 'bottom');
    else if (id === 77 || id === 143) out.push(`on the ${WALL[d & 7] || (d & 7 ? 'ceiling' : 'floor')}`, d & 8 ? 'pressed' : null);
    else if (id === 93 || id === 94 || id === 149 || id === 150) out.push(`facing ${SIDES4[d & 3]}`, id < 100 ? `delay ${(d >> 2) + 1}` : null);
    else if (id === 55) out.push(`power ${d}`);
    else if (id === 63 || id === 176) out.push(`turned ${d} of 16`);
    else if (id === 145) out.push(['', 'slightly damaged', 'very damaged', ''][d >> 2] || null, `facing ${SIDES4[d & 3]}`);
    else if (id === 26) out.push(d & 8 ? 'head' : 'foot', `facing ${SIDES4[d & 3]}`);
    return out.filter(Boolean).join(', ');
  }
  // The name that goes with the variant, such as "Spruce planks" for planks with data 1.
  function variant(id, d = 0) {
    const B = PSE.blockInfo;
    if (!B) return '';
    const bits = B.mask(id), hit = B.list.find(v => v.id === id && (bits ? v.data === (d & bits) : true));
    return hit ? hit.name : B.name(id);
  }
  PSE.blockState = { describe, variant };
})();
