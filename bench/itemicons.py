# Draws the pictures of items that had none of their own, or a wrong one, into data/textures.js. The shapes, pictures and the angle
# are the game's own (Programmer Art where it has one, else the game's). Run from the repository root: python bench/itemicons.py
# Only the pictures named here change, and a second run gives the same file. With a path, it also saves them all on one sheet.
import base64, glob, io, json, os, re, sys, zipfile
import numpy as np
from PIL import Image

GAME = os.environ['APPDATA'] + '/.minecraft/'
jar = zipfile.ZipFile(GAME + 'versions/26.2/26.2.jar')
classic = None
for f in glob.glob(GAME + 'assets/indexes/*.json'):
    for name, o in json.load(open(f))['objects'].items():
        path = GAME + 'assets/objects/' + o['hash'][:2] + '/' + o['hash']
        if name.endswith('programmer_art.zip') and os.path.exists(path):
            classic = zipfile.ZipFile(path)

SIZE = 64
COLORS = 'white orange magenta light_blue yellow lime pink gray light_gray cyan purple blue brown green red black'.split()
WOODS = 'oak spruce birch jungle acacia dark_oak'.split()

# The game's model of each item, by the key of its picture.
BLOCKS = {
    'scaffolding': 'scaffolding_stable', 'pumpkin': 'pumpkin', 'end_rod': 'end_rod', 'lectern': 'lectern',
    'composter': 'composter', 'grindstone': 'grindstone', 'stonecutter2': 'stonecutter',
    'sandstone:3': 'smooth_sandstone', 'red_sandstone:3': 'smooth_red_sandstone', 'quartz_block:3': 'smooth_quartz',
    'stone_slab:0': 'smooth_stone_slab', 'stone_slab_4:1': 'mossy_stone_brick_slab', 'stone_slab_4:4': 'cut_sandstone_slab', 'stone_slab_4:5': 'cut_red_sandstone_slab',
    'stone_slab_4:6': 'end_stone_brick_slab', 'stone_slab_4:2': 'smooth_quartz_slab', 'stone_slab_4:0': 'purpur_slab',
    **{'wood:%d' % (8 + i): 'stripped_%s_wood' % w for i, w in enumerate(WOODS)},
    **{w + '_button': w + '_button_inventory' for w in WOODS[1:]},
    **{'cobblestone_wall:%d' % (i + 2): w + '_wall_inventory' for i, w in enumerate(
        'brick stone_brick mossy_stone_brick andesite diorite granite sandstone red_sandstone nether_brick red_nether_brick end_stone_brick prismarine'.split())},
    **{k + '_stairs': m + '_stairs' for k, m in {**{n: n for n in '''stone cobblestone mossy_cobblestone stone_brick mossy_stone_brick oak spruce birch
        jungle acacia dark_oak sandstone smooth_sandstone red_sandstone smooth_red_sandstone granite diorite andesite brick nether_brick
        red_nether_brick quartz smooth_quartz purpur prismarine dark_prismarine'''.split()}, 'smooth_granite': 'polished_granite',
        'smooth_diorite': 'polished_diorite', 'smooth_andesite': 'polished_andesite', 'end_brick': 'end_stone_brick', 'prismarine_bricks': 'prismarine_brick'}.items()},
}
# Those with a front show it on the left and a plain side on the right, as the furnace and the jack o'lantern do.
FRONTS = {'carved_pumpkin': 'carved_pumpkin', 'blastfurnace': 'blast_furnace', 'smoker': 'smoker', 'loom': 'loom', 'fletching_table': 'fletching_table', 'lit_furnace': 'furnace_on'}
# The green each kind of leaf has in the game when no biome says otherwise. Their pictures are grey.
LEAVES = {'oak': (72, 181, 24), 'spruce': (97, 153, 97), 'birch': (128, 167, 85), 'jungle': (72, 181, 24), 'acacia': (72, 181, 24), 'dark_oak': (72, 181, 24)}
# Blocks no item stands for, that look like this item.
LIKE = {'powered_repeater': 'repeater', 'powered_comparator': 'comparator', 'wall_banner': 'banner:15'}
# Items the game shows as a flat picture.
FLAT = {'sea_pickle': 'item/sea_pickle', 'turtle_egg': 'item/turtle_egg', 'campfire': 'item/campfire', 'bell': 'item/bell',
        'brewing_stand': 'item/brewing_stand', 'lever': 'block/lever', 'red_flower:9': 'block/cornflower', 'red_flower:10': 'block/lily_of_the_valley',
        'dye:16': 'item/black_dye', 'dye:17': 'item/blue_dye', 'dye:18': 'item/brown_dye', 'dye:19': 'item/white_dye'}
LEATHER = (160, 101, 64)
# A bed is two blocks long, so it is drawn smaller: its foot in front and the pillow at the back.
BED = {'rotation': [30, 315, 0], 'scale': [.43] * 3}

def model(name):
    m = json.loads(jar.read('assets/minecraft/models/block/%s.json' % name.split('/')[-1]))
    base = {'textures': {}, 'elements': [], 'display': {}}
    parent = m.get('parent', '')
    if parent and 'builtin' not in parent:
        base = model(parent.replace('minecraft:', ''))
    return {'textures': {**base['textures'], **m.get('textures', {})}, 'elements': m.get('elements') or base['elements'], 'display': {**base['display'], **m.get('display', {})}}

def picture(name):
    path = 'assets/minecraft/textures/%s.png' % name
    z = classic if classic and path in classic.namelist() else jar
    return Image.open(io.BytesIO(z.read(path))).convert('RGBA')

def turn(axis, degrees):
    a = np.radians(degrees)
    c, s = np.cos(a), np.sin(a)
    return np.array({'x': [[1, 0, 0], [0, c, -s], [0, s, c]], 'y': [[c, 0, s], [0, 1, 0], [-s, 0, c]], 'z': [[c, -s, 0], [s, c, 0], [0, 0, 1]]}[axis])

# The corners of a face, seen from outside: top left, top right, bottom right, bottom left of its picture.
def corners(side, a, b):
    (x0, y0, z0), (x1, y1, z1) = a, b
    return np.array({'up': [(x0, y1, z0), (x1, y1, z0), (x1, y1, z1), (x0, y1, z1)], 'down': [(x0, y0, z1), (x1, y0, z1), (x1, y0, z0), (x0, y0, z0)],
                     'north': [(x1, y1, z0), (x0, y1, z0), (x0, y0, z0), (x1, y0, z0)], 'south': [(x0, y1, z1), (x1, y1, z1), (x1, y0, z1), (x0, y0, z1)],
                     'west': [(x0, y1, z0), (x0, y1, z1), (x0, y0, z1), (x0, y0, z0)], 'east': [(x1, y1, z1), (x1, y1, z0), (x1, y0, z0), (x1, y0, z1)]}[side], float)

def plain_uv(side, a, b):
    (x0, y0, z0), (x1, y1, z1) = a, b
    return {'down': [x0, 16 - z1, x1, 16 - z0], 'up': [x0, z0, x1, z1], 'north': [16 - x1, 16 - y1, 16 - x0, 16 - y0], 'south': [x0, 16 - y1, x1, 16 - y0],
            'west': [z0, 16 - y1, z1, 16 - y0], 'east': [16 - z1, 16 - y1, 16 - z0, 16 - y0]}[side]

# The faces of a model as (corners, picture, uv of each corner in pixels), moved by "shift".
def faces(name, shift=(0, 0, 0)):
    m, out = model(name), []
    for e in m['elements']:
        for side, f in e['faces'].items():
            v = f['texture']
            while isinstance(v, str) and v.startswith('#'):
                v = m['textures'][v[1:]]
            im = picture((v['sprite'] if isinstance(v, dict) else v).replace('minecraft:', ''))
            u0, v0, u1, v1 = [n * im.width / 16 for n in f.get('uv') or plain_uv(side, e['from'], e['to'])]
            uv = [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]
            q = f.get('rotation', 0) // 90
            uv = uv[-q:] + uv[:-q] if q else uv
            p, r = corners(side, e['from'], e['to']), e.get('rotation')
            for axis, angle in ([(r['axis'], r['angle'])] if 'axis' in r else [(a, r[a]) for a in 'xyz' if r.get(a)]) if r else []:
                o = np.array(r['origin'], float)
                p = (p - o) @ turn(axis, angle).T
                if r.get('rescale'):
                    p *= [1 if a == axis else 1 / np.cos(np.radians(angle)) for a in 'xyz']
                p += o
            out.append((p + np.array(shift, float), im, uv))
    return out, m['display']['gui']

# A box cut out of a picture the way the game's mob models are: top and bottom in the first row, the four sides under them.
def crate(a, b, im):
    w, h, d = [int(q - p) for p, q in zip(a, b)]
    at = {'up': (d, 0, w, d), 'down': (d + w, 0, w, d), 'west': (0, d, d, h), 'south': (d, d, w, h), 'east': (d + w, d, d, h), 'north': (2 * d + w, d, w, h)}
    return [(corners(s, a, b), im, [(x, y), (x + l, y), (x + l, y + t), (x, y + t)]) for s, (x, y, l, t) in at.items()]

def draw(parts, gui, middle=(8, 8, 8)):
    n = SIZE
    out, depth = np.zeros((n, n, 4)), np.full((n, n), -1e9)
    R = turn('x', gui['rotation'][0]) @ turn('y', gui['rotation'][1]) @ turn('z', gui['rotation'][2])
    for p, im, uv in parts:
        q = (p - np.array(middle, float)) @ R.T * np.array(gui['scale']) + np.array(gui.get('translation', (0, 0, 0)))
        flat, across = np.cross(p[1] - p[0], p[3] - p[0]), np.cross(q[1] - q[0], q[3] - q[0])
        if across[2] >= -1e-9:  # Seen from behind, or on its edge. Pictures run downward, so facing the eye is below zero.
            continue
        up = (flat / np.linalg.norm(flat))[1] ** 2
        light = up + (1 - up) * (.8 if across[0] > 0 else .6)
        x, y = (q[:, 0] / 16 + .5) * n, (.5 - q[:, 1] / 16) * n
        A = np.array([[x[1] - x[0], x[3] - x[0]], [y[1] - y[0], y[3] - y[0]]])
        gx, gy = np.meshgrid(np.arange(n) + .5, np.arange(n) + .5)
        s, t = np.tensordot(np.linalg.inv(A), np.stack([gx - x[0], gy - y[0]]), 1)
        z = q[0, 2] + s * (q[1, 2] - q[0, 2]) + t * (q[3, 2] - q[0, 2])
        uv_, tex = np.array(uv, float), np.asarray(im, float)
        at = uv_[0][:, None, None] + s * (uv_[1] - uv_[0])[:, None, None] + t * (uv_[3] - uv_[0])[:, None, None]
        c = tex[np.clip(np.floor(at[1]), 0, tex.shape[0] - 1).astype(int), np.clip(np.floor(at[0]), 0, tex.shape[1] - 1).astype(int)]
        seen = (s >= 0) & (s <= 1) & (t >= 0) & (t <= 1) & (z > depth) & (c[..., 3] > 25)
        depth[seen] = z[seen]
        out[seen] = np.concatenate([c[seen][:, :3] * light, np.full((seen.sum(), 1), 255.)], 1)
    return Image.fromarray(np.round(out).astype('uint8'), 'RGBA')

def tinted(im, color):
    r, g, b, a = im.split()
    return Image.merge('RGBA', [c.point(lambda v, k=k: round(v * k / 255)) for c, k in zip((r, g, b), color)] + [a])

made = {key: draw(*faces(name)) for key, name in BLOCKS.items()}
for i, c in enumerate(COLORS):
    head, foot = faces(c + '_bed_head')[0], faces(c + '_bed_foot', (0, 0, 16))[0]
    made['bed:%d' % i] = draw(head + foot, BED, (8, 4.5, 16))
for key, name in FRONTS.items():
    made[key] = draw(faces(name)[0], {'rotation': [30, 135, 0], 'scale': [.625] * 3})
for wood, green in LEAVES.items():
    parts, gui = faces(wood + '_leaves')
    made[wood + '_leaves'] = draw([(p, tinted(im, green), uv) for p, im, uv in parts], gui)
made['conduit'] = draw(crate((5, 5, 5), (11, 11, 11), picture('entity/conduit/base')), {'rotation': [30, 45, 0], 'scale': [1, 1, 1]})
for key, name in FLAT.items():
    im = picture(name)
    made[key] = im.crop((0, 0, im.width, im.width))
made['leather_horse_armor'] = Image.alpha_composite(tinted(picture('item/leather_horse_armor'), LEATHER), picture('item/leather_horse_armor_overlay'))

src = open('data/textures.js', encoding='utf-8', newline='').read()
start = src.index('.textures = ') + 12
data, end = json.JSONDecoder().raw_decode(src[start:])
for key, item in LIKE.items():
    data['icons'][key] = data['icons'][item]
for key, im in made.items():
    png = io.BytesIO()
    im.save(png, 'PNG', optimize=True)
    data['icons'][key] = base64.b64encode(png.getvalue()).decode()
open('data/textures.js', 'w', encoding='utf-8', newline='').write(src[:start] + json.dumps(data, separators=(',', ':'), ensure_ascii=False) + src[start + end:])
print(len(made), 'pictures')

if len(sys.argv) > 1:
    wide = 12
    sheet = Image.new('RGBA', (wide * 76, -(-len(made) // wide) * 76), (139, 139, 139, 255))
    for i, im in enumerate(made.values()):
        im = im.resize((64, 64), Image.NEAREST)
        sheet.alpha_composite(im, (i % wide * 76 + 6, i // wide * 76 + 6))
    sheet.save(sys.argv[1])
