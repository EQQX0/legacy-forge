(() => {
  // Map colors by block id, and the blocks offered in the block tool.
  const colors = {
    1: '#7d7d7d', 2: '#5d9b3c', 3: '#86603f', 4: '#777', 5: '#a2824e', 6: '#4f7a28', 7: '#444', 8: '#3457d5', 9: '#3457d5', 10: '#e8701a', 11: '#e8701a',
    12: '#dbcf9b', 13: '#857e7b', 14: '#c9b95a', 15: '#b59a89', 16: '#555', 17: '#66512f', 18: '#3f7a24', 19: '#c2c04a', 20: '#c6e4e8', 21: '#4a64a8', 22: '#2548a0',
    23: '#6e6e6e', 24: '#d8cf9b', 25: '#6b4533', 26: '#a12722', 29: '#8a9a6a', 30: '#e4e4e4', 31: '#6aa744', 32: '#8a6a2c', 33: '#a2824e', 35: '#e9ecec',
    37: '#f2d91c', 38: '#d5281e', 41: '#f8d93d', 42: '#dcdcdc', 43: '#9b9b9b', 44: '#9b9b9b', 45: '#96553f', 46: '#c33b25', 47: '#8b6b3b', 48: '#667d5a',
    49: '#1b1429', 50: '#ffd800', 51: '#ff8c00', 52: '#26343f', 53: '#a2824e', 54: '#a06f23', 55: '#a01010', 56: '#7ecfca', 57: '#62e4dc', 58: '#8a5a33',
    60: '#6b4a2b', 61: '#6e6e6e', 63: '#a2824e', 64: '#8f7140', 65: '#8f7140', 66: '#8a7b63', 67: '#777', 68: '#a2824e', 69: '#6b5b3b', 70: '#7d7d7d',
    72: '#a2824e', 73: '#8a4a4a', 77: '#7d7d7d', 78: '#f4fbfb', 79: '#91b7fd', 80: '#f4fbfb', 81: '#0f7a1c', 82: '#9ea4b0', 84: '#6b4533', 85: '#a2824e',
    86: '#d87f1c', 87: '#6f3634', 88: '#544033', 89: '#f9d49c', 91: '#e8a21c', 93: '#a09a9a', 94: '#c09a9a', 95: '#b8c8e0', 96: '#8f7140', 98: '#7a7a7a',
    101: '#8c8c8c', 102: '#c6e4e8', 103: '#8f9a24', 106: '#3f7a24', 107: '#a2824e', 108: '#96553f', 109: '#7a7a7a', 110: '#6f6369', 111: '#208030',
    112: '#2c161a', 113: '#2c161a', 114: '#2c161a', 116: '#8a2b2b', 117: '#c8b040', 118: '#4a4a4a', 120: '#4f7a68', 121: '#dddfa5', 122: '#14091c',
    123: '#6b4a2b', 124: '#f9d49c', 125: '#a2824e', 126: '#a2824e', 128: '#d8cf9b', 129: '#4ac77a', 130: '#2b3b3d', 133: '#2bc85a', 134: '#72542f',
    135: '#c0af79', 136: '#a07350', 137: '#b08a6a', 138: '#8ee0dc', 139: '#777', 143: '#a2824e', 145: '#484848', 146: '#a06f23', 152: '#af1805',
    154: '#4a4a4a', 155: '#ece9e2', 156: '#ece9e2', 158: '#6e6e6e', 159: '#b08070', 160: '#b8c8e0', 161: '#4f7a24', 162: '#66512f', 163: '#a85a32', 164: '#432b14',
    165: '#7cc267', 167: '#cfcfcf', 168: '#639c97', 169: '#cfe0d8', 170: '#b5970c', 171: '#d8dcdc', 172: '#985e43', 173: '#191919', 174: '#a5c2f5',
    179: '#b5621f', 180: '#b5621f', 181: '#b5621f', 182: '#b5621f', 198: '#e8dcd0', 201: '#a97da9', 202: '#a97da9', 203: '#a97da9', 205: '#a97da9', 206: '#dde0a5',
    208: '#94793f', 213: '#8e3f1f', 214: '#720202', 215: '#450709', 216: '#e3dfc8', 218: '#6e6e6e', 251: '#cfd5d6', 252: '#e3e4e4',
  };
  const dyes = [['White', '#e9ecec'], ['Orange', '#f07613'], ['Magenta', '#bd44b3'], ['Light blue', '#3aafd9'], ['Yellow', '#f8c627'], ['Lime', '#70b919'], ['Pink', '#ed8dac'], ['Gray', '#3e4447'],
    ['Light gray', '#8e8e86'], ['Cyan', '#158991'], ['Purple', '#792aac'], ['Blue', '#35399d'], ['Brown', '#724728'], ['Green', '#546d1b'], ['Red', '#a12722'], ['Black', '#141519']];
  const plain = [[2, 'Grass'], [3, 'Dirt'], [1, 'Stone'], [4, 'Cobblestone'], [98, 'Stone bricks'], [45, 'Bricks'], [5, 'Oak planks'], [17, 'Oak log'], [18, 'Oak leaves', 4], [20, 'Glass'],
    [12, 'Sand'], [24, 'Sandstone'], [13, 'Gravel'], [9, 'Water'], [11, 'Lava'], [7, 'Bedrock'], [49, 'Obsidian'], [46, 'TNT'], [47, 'Bookshelf'], [89, 'Glowstone'], [169, 'Sea lantern'],
    [57, 'Diamond block'], [41, 'Gold block'], [42, 'Iron block'], [133, 'Emerald block'], [22, 'Lapis block'], [152, 'Redstone block'], [173, 'Coal block'], [155, 'Quartz block'],
    [79, 'Ice'], [174, 'Packed ice'], [80, 'Snow block'], [87, 'Netherrack'], [88, 'Soul sand'], [121, 'End stone'], [165, 'Slime block'], [19, 'Sponge'], [58, 'Crafting table'],
    [86, 'Pumpkin'], [103, 'Melon'], [170, 'Hay bale'], [30, 'Cobweb'], [166, 'Barrier (invisible)'], [120, 'End portal frame']];
  const list = plain.map(([id, name, data = 0]) => ({ id, data, name }));
  for (const [kind, id] of [['wool', 35], ['concrete', 251], ['stained glass', 95], ['terracotta', 159]]) dyes.forEach(([c], data) => list.push({ id, data, name: `${c} ${kind}` }));
  const names = { 209: 'Teleport block' };
  colors[209] = '#e040ff';
  for (const b of list) names[b.id] ||= b.id === 35 ? 'Wool' : b.id === 251 ? 'Concrete' : b.id === 95 ? 'Stained glass' : b.id === 159 ? 'Terracotta' : b.name;
  PSE.blockInfo = { colors, list, name: id => names[id] || (id ? `Block ${id}` : 'Air') };
})();
