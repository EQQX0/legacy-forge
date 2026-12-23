(() => {
  // Map colors by block id, and the blocks offered in the block tool.
  const colors = {
    1: '#7d7d7d', 2: '#5d9b3c', 3: '#86603f', 4: '#777', 5: '#a2824e', 6: '#4f7a28', 7: '#444', 8: '#3457d5', 9: '#3457d5', 10: '#e8701a', 11: '#e8701a',
    12: '#dbcf9b', 13: '#857e7b', 14: '#c9b95a', 15: '#b59a89', 16: '#555', 17: '#9b7d4d', 18: '#3f7a24', 19: '#c2c04a', 20: '#c6e4e8', 21: '#4a64a8', 22: '#2548a0',
    23: '#6e6e6e', 24: '#d8cf9b', 25: '#6b4533', 26: '#a12722', 29: '#8a9a6a', 30: '#e4e4e4', 31: '#6aa744', 32: '#8a6a2c', 33: '#a2824e', 35: '#e9ecec',
    37: '#f2d91c', 38: '#d5281e', 41: '#f8d93d', 42: '#dcdcdc', 43: '#9b9b9b', 44: '#9b9b9b', 45: '#96553f', 46: '#82412f', 47: '#8b6b3b', 48: '#667d5a',
    49: '#1b1429', 50: '#ffd800', 51: '#ff8c00', 52: '#26343f', 53: '#a2824e', 54: '#a06f23', 55: '#a01010', 56: '#7ecfca', 57: '#62e4dc', 58: '#8a5a33',
    60: '#6b4a2b', 61: '#6e6e6e', 63: '#a2824e', 64: '#8f7140', 65: '#8f7140', 66: '#8a7b63', 67: '#777', 68: '#a2824e', 69: '#6b5b3b', 70: '#7d7d7d',
    72: '#a2824e', 73: '#8a4a4a', 77: '#7d7d7d', 78: '#f4fbfb', 79: '#91b7fd', 80: '#f4fbfb', 81: '#0f7a1c', 82: '#9ea4b0', 84: '#6b4533', 85: '#a2824e',
    86: '#d87f1c', 87: '#6f3634', 88: '#544033', 89: '#907646', 91: '#c17615', 93: '#a09a9a', 94: '#c09a9a', 95: '#b8c8e0', 96: '#8f7140', 98: '#7a7a7a',
    101: '#8c8c8c', 102: '#c6e4e8', 103: '#8f9a24', 106: '#3f7a24', 107: '#a2824e', 108: '#96553f', 109: '#7a7a7a', 110: '#6f6369', 111: '#208030',
    112: '#2c161a', 113: '#2c161a', 114: '#2c161a', 116: '#8a2b2b', 117: '#7d6752', 118: '#4a4a4a', 120: '#4f7a68', 121: '#dddfa5', 122: '#14091c',
    123: '#462b1b', 124: '#775937', 125: '#a2824e', 126: '#a2824e', 128: '#d8cf9b', 129: '#4ac77a', 130: '#2b3b3d', 133: '#51d975', 134: '#72542f',
    135: '#c0af79', 136: '#a07350', 137: '#b08a6a', 138: '#8ee0dc', 139: '#777', 143: '#a2824e', 145: '#484848', 146: '#a06f23', 152: '#af1805',
    154: '#4a4a4a', 155: '#ece9e2', 156: '#ece9e2', 158: '#6e6e6e', 159: '#b08070', 160: '#b8c8e0', 161: '#2f5c19', 162: '#9a5b40', 163: '#a85a32', 164: '#432b14',
    165: '#7cc267', 167: '#cfcfcf', 168: '#639c97', 169: '#acc8bf', 170: '#b5970c', 171: '#d8dcdc', 172: '#985e43', 173: '#191919', 174: '#a5c2f5',
    179: '#b5621f', 180: '#b5621f', 181: '#b5621f', 182: '#b5621f', 198: '#e8dcd0', 201: '#a97da9', 202: '#a97da9', 203: '#a97da9', 205: '#a97da9', 206: '#dde0a5',
    208: '#94793f', 213: '#8e3f1f', 214: '#720202', 215: '#450709', 216: '#e3dfc8', 218: '#6e6e6e', 251: '#cfd5d6', 252: '#e3e4e4',
  };
  // Colours taken from the tops of the pictures, for the blocks above the dyes miss.
  Object.assign(colors, {
    27: '#846c48', 28: '#786559', 34: '#9a825a', 39: '#8a6a54', 40: '#c33638', 59: '#576608', 62: '#6e6e6e', 71: '#bbbbbb', 83: '#95c165', 90: '#590cc0',
    92: '#e5cecf', 97: '#7d7d7d', 99: '#8e6b53', 100: '#b72624', 104: '#6a8a2a', 105: '#6a8a2a', 115: '#701311', 119: '#0d151c', 127: '#92511f',
    131: '#8b8172', 132: '#818181', 140: '#774233', 141: '#158002', 142: '#23ab24', 144: '#b4b4b4', 147: '#f9ec4f', 148: '#dbdbdb', 149: '#9c9796',
    150: '#a69594', 151: '#83745f', 157: '#685347', 175: '#eac622', 176: '#eaeced', 177: '#eaeced', 178: '#6a6d71', 183: '#684e2f', 184: '#c4b37b',
    185: '#9a6e4d', 186: '#3d2812', 187: '#a95c33', 188: '#684e2f', 189: '#c4b37b', 190: '#9a6e4d', 191: '#3d2812', 192: '#a95c33', 193: '#604b31',
    194: '#dad2b0', 195: '#9d7355', 196: '#a15d3a', 197: '#463019', 199: '#603c60', 200: '#866886', 204: '#aa7eaa', 207: '#517136', 210: '#7c6bac',
    211: '#829f93', 212: '#7dadff', 219: '#d8dddd', 220: '#ea6a09', 221: '#ae36a4', 222: '#31a4d4', 223: '#f8bd1d', 224: '#64ad17', 225: '#e67a9e',
    226: '#373b3e', 227: '#7c7c73', 228: '#147987', 229: '#8b618b', 230: '#2c2e8c', 231: '#6a4224', 232: '#4f6520', 233: '#8c1f1e', 234: '#19191e',
    235: '#bcd4cb', 236: '#9b935c', 237: '#d064c0', 238: '#5fa5d1', 239: '#eac059', 240: '#a3c637', 241: '#eb9bb6', 242: '#535a5e', 243: '#90a6a8',
    244: '#34777d', 245: '#6e3098', 246: '#2f418b', 247: '#786a56', 248: '#758e43', 249: '#b63c35', 250: '#441e20', 255: '#594a5a', 256: '#a08c71',
    257: '#c67718', 258: '#588e2d', 259: '#3157cf', 260: '#8b618b', 263: '#3053c5', 264: '#335cd1', 265: '#807a76', 266: '#335cd1', 267: '#a0219f',
    268: '#ceb73d', 269: '#323b27', 270: '#337e09', 271: '#5a6128', 272: '#0b1fda', 273: '#74a8fd', 274: '#684f30', 275: '#cfc29d', 276: '#996e4d',
    277: '#9d5733', 278: '#4b3217', 279: '#e4e3c0', 291: '#62a292', 292: '#63ac9e', 293: '#345c4c', 295: '#6a502f', 296: '#bfac74', 297: '#a67b52',
    298: '#a65b34', 299: '#422c17', 300: '#a0824d', 301: '#a85a32', 302: '#c0af79', 303: '#432b14', 304: '#a07351', 305: '#735531', 306: '#a85a32',
    307: '#c0af79', 308: '#432b14', 309: '#a07351', 310: '#735531', 311: '#62a292', 312: '#62a292', 313: '#6d5533', 314: '#d9d7d2', 315: '#554419',
    316: '#676157', 317: '#3c2f1a', 318: '#6d5533', 319: '#5e9014', 320: '#aa8449', 321: '#5c5924', 323: '#7e7e7e', 324: '#6e765f', 325: '#888889',
    326: '#bdbcbd', 327: '#956756', 328: '#848786', 329: '#c1c1c3', 330: '#9a6b59', 331: '#ede6e0', 332: '#737969', 333: '#e0d6aa', 334: '#b5621f',
    335: '#460709', 336: '#dae0a2', 337: '#735531', 338: '#c0af79', 339: '#a85a32', 340: '#a07351', 341: '#432b14', 342: '#735531', 343: '#c0af79',
    344: '#a85a32', 345: '#a07351', 346: '#432b14', 348: '#ae8a53', 350: '#8e775c', 351: '#996334', 352: '#515051', 354: '#f6d03e', 355: '#555451',
    357: '#c5b485', 358: '#393b47', 359: '#8c8c8c', 360: '#7b776f', 361: '#4f4b44', 362: '#87653a', 363: '#444e33', 364: '#675743',
  });
  const dyes = [['White', '#e9ecec'], ['Orange', '#f07613'], ['Magenta', '#bd44b3'], ['Light blue', '#3aafd9'], ['Yellow', '#f8c627'], ['Lime', '#70b919'], ['Pink', '#ed8dac'], ['Gray', '#3e4447'],
    ['Light gray', '#8e8e86'], ['Cyan', '#158991'], ['Purple', '#792aac'], ['Blue', '#35399d'], ['Brown', '#724728'], ['Green', '#546d1b'], ['Red', '#a12722'], ['Black', '#141519']];
  const names = { 209: 'Teleport block' };
  // Every block id from 1 to 252, in order, for counts and lists.
  'stone,grass,dirt,cobblestone,planks,sapling,bedrock,flowing water,water,flowing lava,lava,sand,gravel,gold ore,iron ore,coal ore,log,leaves,sponge,glass,lapis ore,lapis block,dispenser,sandstone,note block,bed,powered rail,detector rail,sticky piston,cobweb,tall grass,dead bush,piston,piston head,wool,moving piston,dandelion,flower,brown mushroom,red mushroom,gold block,iron block,double stone slab,stone slab,bricks,TNT,bookshelf,mossy cobblestone,obsidian,torch,fire,monster spawner,oak stairs,chest,redstone wire,diamond ore,diamond block,crafting table,wheat,farmland,furnace,lit furnace,standing sign,oak door,ladder,rail,cobblestone stairs,wall sign,lever,stone pressure plate,iron door,wooden pressure plate,redstone ore,lit redstone ore,unlit redstone torch,redstone torch,stone button,snow layer,ice,snow block,cactus,clay,sugar cane,jukebox,oak fence,pumpkin,netherrack,soul sand,glowstone,nether portal,jack o\'lantern,cake,repeater,powered repeater,stained glass,trapdoor,monster egg,stone bricks,brown mushroom block,red mushroom block,iron bars,glass pane,melon,pumpkin stem,melon stem,vines,oak fence gate,brick stairs,stone brick stairs,mycelium,lily pad,nether bricks,nether brick fence,nether brick stairs,nether wart,enchanting table,brewing stand,cauldron,end portal,end portal frame,end stone,dragon egg,redstone lamp,lit redstone lamp,double wooden slab,wooden slab,cocoa,sandstone stairs,emerald ore,ender chest,tripwire hook,tripwire,emerald block,spruce stairs,birch stairs,jungle stairs,command block,beacon,cobblestone wall,flower pot,carrots,potatoes,wooden button,head,anvil,trapped chest,gold pressure plate,iron pressure plate,comparator,powered comparator,daylight sensor,redstone block,quartz ore,hopper,quartz block,quartz stairs,activator rail,dropper,terracotta,stained glass pane,leaves,log,acacia stairs,dark oak stairs,slime block,barrier,iron trapdoor,prismarine,sea lantern,hay bale,carpet,hardened clay,coal block,packed ice,tall flower,standing banner,wall banner,inverted daylight sensor,red sandstone,red sandstone stairs,double red sandstone slab,red sandstone slab,spruce fence gate,birch fence gate,jungle fence gate,dark oak fence gate,acacia fence gate,spruce fence,birch fence,jungle fence,dark oak fence,acacia fence,spruce door,birch door,jungle door,acacia door,dark oak door,end rod,chorus plant,chorus flower,purpur block,purpur pillar,purpur stairs,double purpur slab,purpur slab,end stone bricks,beetroot,grass path,end gateway,repeating command block,chain command block,frosted ice,magma block,nether wart block,red nether bricks,bone block,structure void,observer,white shulker box,orange shulker box,magenta shulker box,light blue shulker box,yellow shulker box,lime shulker box,pink shulker box,gray shulker box,light gray shulker box,cyan shulker box,shulker box,blue shulker box,brown shulker box,green shulker box,red shulker box,black shulker box,white glazed terracotta,orange glazed terracotta,magenta glazed terracotta,light blue glazed terracotta,yellow glazed terracotta,lime glazed terracotta,pink glazed terracotta,gray glazed terracotta,light gray glazed terracotta,cyan glazed terracotta,purple glazed terracotta,blue glazed terracotta,brown glazed terracotta,green glazed terracotta,red glazed terracotta,black glazed terracotta,concrete,concrete powder'.split(',').forEach((n, i) => { names[i + 1] ||= n[0].toUpperCase() + n.slice(1); });
  names[255] ||= 'Structure block';
  // Ids past 252, from the Aquatic update on. A blank entry is a number the game does not use.
  const newer = {
    256: 'conduit,uncarved pumpkin,kelp,coral block,purple shulker box', 263: 'coral,coral fan,dead coral fan,coral wall fan,coral wall fan,coral wall fan,dried kelp block,seagrass,sea pickle,bubble column,blue ice,spruce trapdoor,birch trapdoor,jungle trapdoor,acacia trapdoor,dark oak trapdoor,turtle egg',
    291: 'prismarine stairs,prismarine brick stairs,dark prismarine stairs', 295: 'stripped spruce log,stripped birch log,stripped jungle log,stripped acacia log,stripped dark oak log,stripped oak log,acacia pressure plate,birch pressure plate,dark oak pressure plate,jungle pressure plate,spruce pressure plate,acacia button,birch button,dark oak button,jungle button,spruce button,double prismarine slab,prismarine slab,wood,birch wood,jungle wood,acacia wood,dark oak wood,oak wood,bamboo,scaffolding,bamboo sapling',
    323: 'stone stairs,mossy cobblestone stairs,andesite stairs,diorite stairs,granite stairs,polished andesite stairs,polished diorite stairs,polished granite stairs,smooth quartz stairs,mossy stone brick stairs,smooth sandstone stairs,smooth red sandstone stairs,red nether brick stairs,end stone brick stairs,spruce sign,birch sign,acacia sign,jungle sign,dark oak sign,spruce wall sign,birch wall sign,acacia wall sign,jungle wall sign,dark oak wall sign',
    348: 'lectern,lantern,loom,composter,blast furnace', 354: 'bell,smoker', 357: 'fletching table,smithing table,grindstone,stonecutter,campfire,barrel,sweet berry bush,cartography table',
  };
  for (const [from, text] of Object.entries(newer)) text.split(',').forEach((n, i) => { names[+from + i] ||= n[0].toUpperCase() + n.slice(1); });
  // The blocks offered for building, grouped: one choice in the first box, its variants in the second.
  const woods = ['Oak', 'Spruce', 'Birch', 'Jungle', 'Acacia', 'Dark oak'];
  const cap = n => n[0].toUpperCase() + n.slice(1);
  // Variants that share one id and differ by data.
  const data = (id, text) => text.split(',').map((n, i) => [n, id, i]).filter(v => v[0]);
  // Variants that each have their own id.
  const ids = (...list) => list.map(id => [names[id], id, 0]);
  const named = pairs => pairs.map(([name, id, d = 0]) => [name, id, d]);
  const dyed = (id, kind) => dyes.map(([c], d) => [`${c} ${kind}`, id, d]);
  const woodBy = (kind, list) => list.map((id, i) => [`${woods[i]} ${kind}`, id, 0]);
  const slabs = (old, red, purpur, sea, prefix) => [
    ...data(old, 'stone,sandstone,old oak,cobblestone,brick,stone brick,nether brick,quartz').map(([n, id, d]) => [cap(`${prefix}${n} slab`), id, d]),
    ...data(red, 'red sandstone,smooth red sandstone,polished andesite,andesite,diorite,polished diorite,granite,polished granite').map(([n, id, d]) => [cap(`${prefix}${n} slab`), id, d]),
    ...data(purpur, `purpur,mossy stone brick,smooth quartz,${prefix ? 'smooth stone' : ''},cut sandstone,cut red sandstone,end stone brick`).map(([n, id, d]) => [cap(`${prefix}${n} slab`), id, d]),
    ...data(sea, 'prismarine,prismarine brick,dark prismarine,mossy cobblestone,smooth sandstone,red nether brick').map(([n, id, d]) => [cap(`${prefix}${n} slab`), id, d]),
  ];
  const coral = (id, what) => ['tube', 'brain', 'bubble', 'fire', 'horn'].flatMap((n, i) => [[cap(`${n} ${what}`), id, i], [`Dead ${n} ${what}`, id, i + 8]]);
  const groups = [
    ['Grass', named([['Grass', 2]])],
    ['Dirt', data(3, 'Dirt,Coarse dirt,Podzol')],
    ['Stone', data(1, 'Stone,Granite,Polished granite,Diorite,Polished diorite,Andesite,Polished andesite')],
    ['Cobblestone', named([['Cobblestone', 4], ['Mossy cobblestone', 48]])],
    ['Stone bricks', data(98, 'Stone bricks,Mossy stone bricks,Cracked stone bricks,Chiseled stone bricks')],
    ['Bricks', named([['Bricks', 45]])],
    ['Planks', woods.map((w, d) => [`${w} planks`, 5, d])],
    ['Log', [...woods.slice(0, 4).map((w, d) => [`${w} log`, 17, d]), ['Acacia log', 162, 0], ['Dark oak log', 162, 1]]],
    ['Stripped log', woodBy('stripped log', [300, 295, 296, 297, 298, 299]).map(([n, id]) => [`Stripped ${n.replace(' stripped log', '').toLowerCase()} log`, id, 0])],
    ['Wood', woods.map((w, d) => [`${w} wood`, 313, d])],
    ['Leaves', [...woods.slice(0, 4).map((w, d) => [`${w} leaves`, 18, d + 4]), ['Acacia leaves', 161, 4], ['Dark oak leaves', 161, 5]]],
    ['Sapling', woods.map((w, d) => [`${w} sapling`, 6, d])],
    ['Glass', [['Glass', 20, 0], ...dyed(95, 'stained glass')]],
    ['Glass pane', [['Glass pane', 102, 0], ...dyed(160, 'stained glass pane')]],
    ['Wool', dyed(35, 'wool')],
    ['Carpet', dyed(171, 'carpet')],
    ['Concrete', dyed(251, 'concrete')],
    ['Concrete powder', dyed(252, 'concrete powder')],
    ['Terracotta', [['Terracotta', 172, 0], ...dyed(159, 'terracotta')]],
    ['Glazed terracotta', dyes.map(([c], i) => [`${c} glazed terracotta`, 235 + i, 0])],
    ['Shulker box', [['Shulker box', 229, 0], ...dyes.map(([c], i) => [`${c} shulker box`, i === 10 ? 260 : 219 + i, 0])]],
    ['Sand', data(12, 'Sand,Red sand')],
    ['Sandstone', data(24, 'Sandstone,Chiseled sandstone,Smooth sandstone')],
    ['Red sandstone', data(179, 'Red sandstone,Chiseled red sandstone,Smooth red sandstone')],
    ['Quartz', [['Quartz block', 155, 0], ['Chiseled quartz', 155, 1], ['Quartz pillar', 155, 2]]],
    ['Prismarine', data(168, 'Prismarine,Prismarine bricks,Dark prismarine')],
    ['Purpur', named([['Purpur block', 201], ['Purpur pillar', 202]])],
    ['Nether bricks', named([['Nether bricks', 112], ['Red nether bricks', 215]])],
    ['Ice', named([['Ice', 79], ['Packed ice', 174], ['Frosted ice', 212], ['Blue ice', 273]])],
    ['Snow', named([['Snow block', 80], ['Snow layer', 78]])],
    ['Sponge', data(19, 'Sponge,Wet sponge')],
    ['Slab', slabs(44, 182, 205, 312, '')],
    ['Double slab', slabs(43, 181, 204, 311, 'double ')],
    ['Wooden slab', woods.map((w, d) => [`${w} slab`, 126, d])],
    ['Double wooden slab', woods.map((w, d) => [`Double ${w.toLowerCase()} slab`, 125, d])],
    ['Stairs', ids(53, 134, 135, 136, 163, 164, 67, 108, 109, 114, 128, 180, 156, 203, 291, 292, 293, 323, 324, 325, 326, 327, 328, 329, 330, 331, 332, 333, 334, 335, 336)],
    ['Fence', [['Oak fence', 85, 0], ...woodBy('fence', [85, 188, 189, 190, 192, 191]).slice(1), ['Nether brick fence', 113, 0]]],
    ['Fence gate', woodBy('fence gate', [107, 183, 184, 185, 187, 186])],
    ['Wall', data(139, 'cobblestone,mossy cobblestone,brick,stone brick,mossy stone brick,andesite,diorite,granite,sandstone,red sandstone,nether brick,red nether brick,end stone brick,prismarine').map(([n, id, d]) => [cap(`${n} wall`), id, d])],
    ['Door', [...woodBy('door', [64, 193, 194, 195, 196, 197]), ['Iron door', 71, 0]]],
    ['Trapdoor', [['Oak trapdoor', 96, 0], ...woodBy('trapdoor', [96, 274, 275, 276, 277, 278]).slice(1), ['Iron trapdoor', 167, 0]]],
    ['Pressure plate', [['Stone pressure plate', 70, 0], ['Oak pressure plate', 72, 0], ['Spruce pressure plate', 305, 0], ['Birch pressure plate', 302, 0], ['Jungle pressure plate', 304, 0], ['Acacia pressure plate', 301, 0], ['Dark oak pressure plate', 303, 0], ['Gold pressure plate', 147, 0], ['Iron pressure plate', 148, 0]]],
    ['Button', [['Stone button', 77, 5], ['Oak button', 143, 5], ['Spruce button', 310, 5], ['Birch button', 307, 5], ['Jungle button', 309, 5], ['Acacia button', 306, 5], ['Dark oak button', 308, 5]]],
    ['Sign', [['Oak sign', 63, 0], ['Spruce sign', 337, 0], ['Birch sign', 338, 0], ['Jungle sign', 340, 0], ['Acacia sign', 339, 0], ['Dark oak sign', 341, 0]]],
    ['Wall sign', [['Oak wall sign', 68, 2], ['Spruce wall sign', 342, 2], ['Birch wall sign', 343, 2], ['Jungle wall sign', 345, 2], ['Acacia wall sign', 344, 2], ['Dark oak wall sign', 346, 2]]],
    ['Tall grass', data(31, 'Dead shrub,Short grass,Fern')],
    ['Flower', [['Dandelion', 37, 0], ...data(38, 'Poppy,Blue orchid,Allium,Azure bluet,Red tulip,Orange tulip,White tulip,Pink tulip,Oxeye daisy,Cornflower,Lily of the valley')]],
    ['Tall flower', data(175, 'Sunflower,Lilac,Double tallgrass,Large fern,Rose bush,Peony')],
    ['Mushroom', named([['Brown mushroom', 39], ['Red mushroom', 40], ['Brown mushroom block', 99], ['Red mushroom block', 100]])],
    ['Infested block', data(97, 'stone,cobblestone,stone bricks,mossy stone bricks,cracked stone bricks,chiseled stone bricks').map(([n, id, d]) => [`Infested ${n}`, id, d])],
    ['Torch', named([['Torch', 50, 5], ['Redstone torch', 76, 5], ['Unlit redstone torch', 75, 5]])],
    ['Rail', named([['Rail', 66], ['Powered rail', 27], ['Detector rail', 28], ['Activator rail', 157]])],
    ['Anvil', [['Anvil', 145, 0], ['Chipped anvil', 145, 4], ['Damaged anvil', 145, 8]]],
    ['Water', named([['Water', 9], ['Flowing water', 8]])],
    ['Lava', named([['Lava', 11], ['Flowing lava', 10]])],
    ['Coral block', coral(259, 'coral block')],
    ['Coral', coral(263, 'coral')],
    ['Coral fan', [...coral(264, 'coral fan').filter(v => v[2] < 8), ...['tube', 'brain', 'bubble', 'fire', 'horn'].map((n, i) => [`Dead ${n} coral fan`, 265, i])]],
    // Two kinds to a number: data 1 is the second kind, 2 is dead.
    ['Coral wall fan', [['tube', 266], ['brain', 266], ['bubble', 267], ['fire', 267], ['horn', 268]].flatMap(([n, id], i) => [[cap(`${n} coral wall fan`), id, i & 1], [`Dead ${n} coral wall fan`, id, (i & 1) + 2]])],
  ];
  // Every other block stands on its own. 34 and 36 are the insides of a piston; 314 to 318 repeat blocks above.
  const covered = new Set([34, 36, 314, 315, 316, 317, 318, ...groups.flatMap(g => g[1].map(v => v[1]))]);
  const start = { 54: 2, 61: 2, 62: 2, 65: 2, 69: 5, 106: 1, 144: 1, 146: 2, 177: 2 };
  for (const id of Object.keys(names).map(Number).sort((p, q) => p - q)) {
    if (covered.has(id)) continue;
    const name = id === 166 ? 'Barrier (invisible)' : names[id];
    groups.push([name, [[name, id, start[id] || 0]]]);
  }
  const families = groups.map(([name, variants]) => ({ name, variants: variants.map(([n, id, d]) => ({ id, data: d, name: n })) }));
  const list = families.flatMap(f => f.variants);
  colors[209] = '#e040ff';
  // Which bits of the data pick the variant. The others say which way the block is turned.
  const mask = {};
  for (const [bits, group] of [[3, [17, 18, 161, 162, 266, 267, 268]], [7, [5, 6, 44, 125, 126, 175, 182, 205, 312]], [12, [145]],
    [15, [1, 3, 12, 19, 24, 31, 35, 38, 43, 95, 97, 98, 139, 155, 159, 160, 168, 171, 179, 181, 204, 251, 252, 259, 263, 264, 265, 311, 313]]]) for (const id of group) mask[id] = bits;
  const kind = (id, d) => (mask[id] ? d & mask[id] : null);
  // Stained terracotta is duller than the dye it is named for.
  const clay = '#d2b2a1 #a25426 #96586d #716d8a #ba8523 #687635 #a24e4f #3a2a24 #876b62 #575b5b #764656 #4a3c5b #4d3324 #4c532a #8f3d2f #251710'.split(' ');
  const colorOf = (id, data) => (id === 159 ? clay[data] : [35, 95, 160, 171, 251, 252].includes(id) ? dyes[data][1] : colors[id]);
  // What someone typed, as one of the options: the whole name, or else a part of just one name.
  function find(options, text) {
    const q = text.trim().toLowerCase();
    if (!q) return null;
    const exact = options.find(o => o.name.toLowerCase() === q);
    if (exact) return exact;
    const some = options.filter(o => o.name.toLowerCase().includes(q));
    return some.length === 1 ? some[0] : null;
  }
  // The same as three numbers, for blocks the 3D view has no texture for. Plain grey-brown when the block has no color.
  const rgb = {};
  PSE.blockColor = (id, data) => (rgb[id * 16 + data] ||= (colorOf(id, data) || '#9a8f7f').replace(/^#(.)(.)(.)$/, '#$1$1$2$2$3$3').match(/[0-9a-f]{2}/gi).map(x => parseInt(x, 16)));
  // Every kind of block stands in one tab. What is in none of these is decoration.
  const inTab = text => new Set(text.split(', '));
  const tabs = [
    ['Building', '45:0', inTab('Stone, Cobblestone, Stone bricks, Bricks, Planks, Log, Stripped log, Wood, Sandstone, Red sandstone, Quartz, Prismarine, Purpur, Nether bricks, Slab, Double slab, Wooden slab, Double wooden slab, Stairs, Fence, Wall, Infested block, Lapis block, Gold block, Iron block, Diamond block, Emerald block, Coal block, Bookshelf, Obsidian, Glowstone, Sea lantern, End stone, End stone bricks, Hay bale, Bone block, Magma block, Nether wart block, Dried kelp block, Iron bars, Bedrock, Jack o\'lantern')],
    ['Colored', '35:14', inTab('Glass, Glass pane, Wool, Carpet, Concrete, Concrete powder, Terracotta, Glazed terracotta, Shulker box, Bed, Standing banner, Wall banner')],
    ['Nature', '2:0', inTab('Grass, Dirt, Leaves, Sapling, Sand, Gravel, Clay, Ice, Snow, Sponge, Tall grass, Flower, Tall flower, Mushroom, Water, Lava, Coral block, Coral, Coral fan, Coral wall fan, Gold ore, Iron ore, Coal ore, Lapis ore, Diamond ore, Redstone ore, Lit redstone ore, Emerald ore, Quartz ore, Cobweb, Dead bush, Wheat, Farmland, Cactus, Sugar cane, Pumpkin, Uncarved pumpkin, Netherrack, Soul sand, Melon, Pumpkin stem, Melon stem, Vines, Mycelium, Lily pad, Nether wart, Cocoa, Carrots, Potatoes, Chorus plant, Chorus flower, Beetroot, Grass path, Kelp, Seagrass, Sea pickle, Bubble column, Turtle egg, Bamboo, Bamboo sapling, Sweet berry bush, Fire')],
    ['Decoration', '58:0', null],
    ['Redstone', '152:0', inTab('Fence gate, Door, Trapdoor, Pressure plate, Button, Rail, Dispenser, Note block, Sticky piston, Piston, TNT, Redstone wire, Lever, Repeater, Powered repeater, Redstone lamp, Lit redstone lamp, Tripwire hook, Tripwire, Trapped chest, Comparator, Powered comparator, Daylight sensor, Inverted daylight sensor, Redstone block, Hopper, Dropper, Slime block, Observer, Lectern')],
    ['Other', '137:0', inTab('Command block, Repeating command block, Chain command block, Barrier, Barrier (invisible), Structure block, Monster spawner, Teleport block')],
  ];
  const tabOf = f => { const i = tabs.findIndex(t => t[2]?.has(f.name)); return i < 0 ? 3 : i; };
  PSE.blockInfo = { colors, list, families, tabs, tabOf, kind, mask: id => mask[id], colorOf, find, name: id => names[id] || (id ? `Block ${id}` : 'Air') };
})();
