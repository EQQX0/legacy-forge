# Writes the shapes of the odd blocks into data/blocktex.js, from the game's own model files, and adds the pictures they
# need to the end of the strip (Programmer Art where it has one, else the game's). Run from the repository root:
# python bench/blockmodels.py, then python bench/tileavg.py. A tile that is already there is used again, never renumbered.
import base64, glob, io, json, os, re, zipfile
from PIL import Image

GAME = os.environ['APPDATA'] + '/.minecraft/'
jar = zipfile.ZipFile(GAME + 'versions/26.2/26.2.jar')
classic = None
for f in glob.glob(GAME + 'assets/indexes/*.json'):
    for name, o in json.load(open(f))['objects'].items():
        path = GAME + 'assets/objects/' + o['hash'][:2] + '/' + o['hash']
        if name.endswith('programmer_art.zip') and os.path.exists(path):
            classic = zipfile.ZipFile(path)

COLORS = ['tube', 'brain', 'bubble', 'fire', 'horn']
EGGS = ['turtle_egg', 'two_turtle_eggs', 'three_turtle_eggs', 'four_turtle_eggs']
PICKLES = ['sea_pickle', 'two_sea_pickles', 'three_sea_pickles', 'four_sea_pickles']
MODELS = (['lectern', 'bell_floor', 'bell_ceiling', 'bell_wall', 'bell_between_walls', 'grindstone', 'stonecutter',
           'tripwire_hook', 'tripwire_hook_on', 'tripwire_hook_attached', 'tripwire_hook_attached_on', 'campfire', 'campfire_off',
           'brewing_stand', 'lever', 'lever_on', 'lantern', 'lantern_hanging', 'end_rod', 'hopper', 'hopper_side', 'cauldron',
           'water_cauldron_level1', 'water_cauldron_level2', 'water_cauldron_full', 'composter', 'composter_contents_ready',
           'scaffolding_stable', 'scaffolding_unstable', 'bamboo1_age0', 'bamboo1_age1', 'bamboo_small_leaves',
           'bamboo_large_leaves', 'fire_floor0', 'fire_side0', 'attached_melon_stem', 'attached_pumpkin_stem']
          + ['brewing_stand_%s%d' % (a, i) for a in ('bottle', 'empty') for i in range(3)]
          + ['composter_contents%d' % i for i in range(1, 8)]
          + [dead + c + '_coral' + kind for dead in ('', 'dead_') for c in COLORS for kind in ('_fan', '_wall_fan')]
          + PICKLES + ['dead_sea_pickle'] + [n.replace('sea', 'dead_sea') for n in PICKLES[1:]]
          + EGGS + [n.replace('turtle', crack + 'turtle') for crack in ('slightly_cracked_', 'very_cracked_') for n in EGGS])

def model(name):
    m = json.loads(jar.read('assets/minecraft/models/block/%s.json' % name.split('/')[-1]))
    base = {'textures': {}, 'elements': []}
    parent = m.get('parent', '')
    if parent and 'builtin' not in parent:
        base = model(parent.replace('minecraft:', ''))
    return {'textures': {**base['textures'], **m.get('textures', {})}, 'elements': m.get('elements') or base['elements']}

def picture(name):
    path = 'assets/minecraft/textures/%s.png' % name
    z = classic if classic and path in classic.namelist() else jar
    return Image.open(io.BytesIO(z.read(path))).convert('RGBA')

src = open('data/blocktex.js', encoding='utf-8', newline='').read()
start = src.index('blockTextures = ') + 16
tail = src[len(src.rstrip().rstrip(';')):]
data = json.loads(src[start:].rstrip().rstrip(';'))
strip = Image.open(io.BytesIO(base64.b64decode(data['png']))).convert('RGBA')
old = data['count']
tiles = [strip.crop((0, i * 16, 16, i * 16 + 16)) for i in range(old)]
key = lambda im: b''.join(bytes(p if p[3] else (0, 0, 0, 0)) for p in im.getdata())
index = {}
for i, t in enumerate(tiles):
    index.setdefault(key(t), i)

def tile(im):
    k = key(im)
    if k not in index:
        index[k] = len(tiles)
        tiles.append(im)
    return index[k]

# A bent stem's pictures are grey: the game colors them this yellow.
STEM = (224, 199, 28)

def named(name, tint=None):
    # Animated pictures are strips of frames: the first one is taken. The cauldron's water is the water already there.
    if name == 'block/water_still':
        return data['map']['9'][0]
    im = picture(name).crop((0, 0, 16, 16))
    if tint:
        r, g, b, a = im.split()
        im = Image.merge('RGBA', [c.point(lambda v, k=k: round(v * k / 255)) for c, k in zip((r, g, b), tint)] + [a])
    return tile(im)

# Faces in the order the mesh uses: up, east, west, south, north, down.
FACES = ['up', 'east', 'west', 'south', 'north', 'down']

def plain_uv(face, a, b):
    x0, y0, z0 = a
    x1, y1, z1 = b
    return {'down': [x0, 16 - z1, x1, 16 - z0], 'up': [x0, z0, x1, z1], 'north': [16 - x1, 16 - y1, 16 - x0, 16 - y0],
            'south': [x0, 16 - y1, x1, 16 - y0], 'west': [z0, 16 - y1, z1, 16 - y0], 'east': [16 - z1, 16 - y1, 16 - z0, 16 - y0]}[face]

def elements(name):
    m = model(name)
    out = []
    for e in m['elements']:
        faces = [0] * 6
        for side, f in e['faces'].items():
            v, hops = f['texture'], 0
            while isinstance(v, str) and v.startswith('#') and hops < 9:
                v, hops = m['textures'].get(v[1:], ''), hops + 1
            v = v.get('sprite', '') if isinstance(v, dict) else v
            if not v or v.startswith('#'):
                continue
            uv = f.get('uv') or plain_uv(side, e['from'], e['to'])
            faces[FACES.index(side)] = [named(v.replace('minecraft:', ''), STEM if name.startswith('attached_') else None)] + uv + ([f['rotation'] // 90] if f.get('rotation') else [])
        row = [e['from'] + e['to'], faces]
        r = e.get('rotation')
        if r:
            turns = [(r['axis'], r['angle'])] if 'axis' in r else [(a, r[a]) for a in 'xyz' if r.get(a)]
            if turns:
                axis, angle = turns[0]
                row.append(['xyz'.index(axis), angle] + r['origin'] + ([1] if r.get('rescale') else []))
        out.append(row)
    return out

shapes = {name: elements(name) for name in MODELS}

# The bell and the conduit are drawn by the game from pictures of their own, cut up here into one tile each.
def cut(sheet, pieces):
    im = Image.new('RGBA', (16, 16))
    for box, at in pieces:
        im.paste(sheet.crop(box), at)
    return tile(im)

def box(corners, t, side, top):
    face = lambda uv: [t] + uv
    return [corners, [face(top), face(side), face(side), face(side), face(side), face(top)]]

bell = cut(picture('entity/bell/bell_body'), [((0, 6, 6, 13), (0, 0)), ((6, 0, 12, 6), (8, 0)), ((0, 21, 8, 23), (0, 8)), ((8, 13, 16, 21), (8, 8))])
shapes['bell_body'] = [box([5, 6, 5, 11, 13, 11], bell, [0, 0, 6, 7], [8, 0, 14, 6]), box([4, 4, 4, 12, 6, 12], bell, [0, 8, 8, 10], [8, 8, 16, 16])]
conduit = cut(picture('entity/conduit/base'), [((0, 6, 6, 12), (0, 0)), ((6, 0, 12, 6), (8, 0))])
shapes['conduit'] = [box([5, 5, 5, 11, 11, 11], conduit, [0, 0, 6, 6], [8, 0, 14, 6])]

out = Image.new('RGBA', (16, 16 * len(tiles)))
for i, t in enumerate(tiles):
    out.paste(t, (0, i * 16))
png = io.BytesIO()
out.save(png, 'PNG', optimize=True)
data['png'] = base64.b64encode(png.getvalue()).decode()
data['count'] = len(tiles)
data['models'] = shapes
open('data/blocktex.js', 'w', encoding='utf-8', newline='').write(src[:start] + json.dumps(data, separators=(',', ':')) + tail)
print(len(shapes), 'models,', old, '->', len(tiles), 'tiles')
