"""Finds the names the site shows in the game's own language files and writes lang/names/<code>.js, by the English name.

Usage: python bench/langnames.py <path to the .minecraft folder> <version, such as 26.3> <asset index, such as 34>
Prints the names the game no longer has. Those are translated by hand, in lang/<code>.js.
"""
import json, os, subprocess, sys, zipfile

home, version, index = sys.argv[1:4]
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
objects = json.load(open(f'{home}/assets/indexes/{index}.json'))['objects']
en = json.loads(zipfile.ZipFile(f'{home}/versions/{version}/{version}.jar').read('assets/minecraft/lang/en_us.json'))


def game(code):
    h = objects[f'minecraft/lang/{code}.json']['hash']
    return json.load(open(f'{home}/assets/objects/{h[:2]}/{h}', encoding='utf-8'))


# Where to look first for each kind of name.
LOOK = {'item': ['item.minecraft.', 'block.minecraft.'], 'block': ['block.minecraft.', 'item.minecraft.'], 'egg': ['item.minecraft.'], 'brew': ['item.minecraft.'], 'biome': ['biome.minecraft.'],
        'enchants': ['enchantment.minecraft.'], 'effects': ['effect.minecraft.'], 'mob': ['entity.minecraft.'], 'tab': ['itemGroup.'], 'attribute': ['attribute.name.'], 'kind': ['color.minecraft.', 'block.minecraft.', 'item.minecraft.'],
        'family': ['block.minecraft.', 'item.minecraft.'], 'variant': ['block.minecraft.', 'color.minecraft.', 'item.minecraft.']}
# What the game calls it now, where that is the same thing under another name.
NOW = {'villager golem': 'Iron Golem', 'snowman': 'Snow Golem', 'evocation illager': 'Evoker', 'vindication illager': 'Vindicator', 'ender crystal': 'End Crystal', 'Grass path': 'Dirt Path',
       'Coal block': 'Block of Coal', 'Gold block': 'Block of Gold', 'Iron block': 'Block of Iron', 'Lapis block': 'Block of Lapis Lazuli', 'Diamond block': 'Block of Diamond', 'Emerald block': 'Block of Emerald',
       'Quartz block': 'Block of Quartz', 'Redstone block': 'Block of Redstone', 'Lapis ore': 'Lapis Lazuli Ore', 'Quartz ore': 'Nether Quartz Ore', 'Chiseled quartz': 'Chiseled Quartz Block', 'Smooth quartz': 'Smooth Quartz Block',
       'Dead shrub': 'Dead Bush', 'Snow layer': 'Snow', 'Redstone': 'Redstone Dust', 'Repeater': 'Redstone Repeater', 'Comparator': 'Redstone Comparator', 'Daylight sensor': 'Daylight Detector', 'Clownfish': 'Tropical Fish',
       'Iron pressure plate': 'Heavy Weighted Pressure Plate', 'Gold pressure plate': 'Light Weighted Pressure Plate', 'Leather helmet': 'Leather Cap', 'Leather chestplate': 'Leather Tunic', 'Leather leggings': 'Leather Pants',
       'Turtle helmet': 'Turtle Shell', 'Dragon breath': "Dragon's Breath", 'Glistering melon': 'Glistering Melon Slice', 'Rabbit foot': "Rabbit's Foot", 'Barrier (invisible)': 'Barrier', 'Bamboo sapling': 'Bamboo Shoot',
       'Powered repeater': 'Redstone Repeater', 'Powered comparator': 'Redstone Comparator', 'Unlit redstone torch': 'Redstone Torch', 'Lit furnace': 'Furnace', 'Lit redstone ore': 'Redstone Ore', 'Lit redstone lamp': 'Redstone Lamp', 'Double tallgrass': 'Tall Grass',
       'Hardened clay': 'Terracotta', 'Wooden pressure plate': 'Oak Pressure Plate', 'Wooden button': 'Oak Button', 'Standing sign': 'Oak Sign', 'xp orb': 'Experience Orb', 'egg': 'Thrown Egg', 'ender pearl': 'Thrown Ender Pearl', 'eye of ender signal': 'Eye of Ender', 'xp bottle': "Thrown Bottle o' Enchanting",
       'fireworks rocket': 'Firework Rocket', 'evocation fangs': 'Evoker Fangs', 'commandblock minecart': 'Minecart with Command Block', 'chest minecart': 'Minecart with Chest', 'furnace minecart': 'Minecart with Furnace', 'tnt minecart': 'Minecart with TNT',
       'hopper minecart': 'Minecart with Hopper', 'spawner minecart': 'Minecart with Monster Spawner', 'tnt': 'Primed TNT'}
# Names made of one of the game's and a word of our own: how they end in English, and in fr, es, de and ar.
ENDS = {'(long)': ['(longue)', '(larga)', '(lang)', '(مدة طويلة)'], 'II': ['II'] * 4, '(double)': ['(double)', '(doble)', '(doppelt)', '(مزدوجة)'], '(on)': ['(actif)', '(activo)', '(an)', '(مفعّل)'], '(off)': ['(éteint)', '(apagado)', '(aus)', '(مطفأ)'],
        '(powered)': ['(alimenté)', '(alimentado)', '(aktiv)', '(مفعّل)'], '(lit)': ['(allumé)', '(encendido)', '(an)', '(مشتعل)']}
STATE = {'Powered repeater': '(powered)', 'Powered comparator': '(powered)', 'Unlit redstone torch': '(off)', 'Lit furnace': '(lit)', 'Lit redstone ore': '(lit)', 'Lit redstone lamp': '(lit)'}


def cut(name):
    """The part the game has a name for, and what comes after it."""
    if name in STATE:
        return NOW[name], STATE[name]
    for end in ('(long)', 'II'):
        if name.endswith(' ' + end):
            return name[:-len(end) - 1], end
    if name.startswith('Music disc ('):
        return 'Music Disc', name[11:]
    if name.startswith('Double ') and name.endswith(' slab'):
        return name[7:], '(double)'
    return NOW.get(name, name), ''


plain = lambda s: s.lower().replace('’', "'")
by = {}
for k, v in en.items():
    if k.count('.') == 2 or k.startswith(('itemGroup.', 'attribute.name.')) or k.startswith('item.minecraft.') and '.effect.' in k:
        by.setdefault(plain(v), []).append(k)
names = json.loads(subprocess.check_output(['node', os.path.join(root, 'bench', 'langnames.js')], text=True, encoding='utf-8'))
keys, missing = {}, {}
for name, kinds in names.items():
    kind = kinds[0].split(':')[0]
    base, end = cut(name)
    found = by.get(plain(NOW.get(base, base)), [])
    best = next((k for p in LOOK.get(kind, []) for k in found if k.startswith(p)), None)
    if best:
        keys[name] = best, end
    else:
        missing[name] = kinds[:2]
# What the game has no name for, translated by hand.
extra = [l.rstrip('\n').split('|') for l in open(f'{root}/bench/langextra.txt', encoding='utf-8') if '|' in l and l[0] != '#']
assert all(len(e) == 5 for e in extra), [e for e in extra if len(e) != 5]
by_hand = {e[0]: e[1:] for e in extra}

def right(code, name, s):
    """Mistakes in the game's own Arabic file, put right."""
    if code != 'ar_sa':
        return s
    s = {'Light blue stained glass pane': 'لوح زجاجي أزرق فاتح', 'Wither': 'الذبول', 'Levitation': 'الطفو', 'Cut sandstone': 'حجر رملي مقطع', 'Gray concrete': 'أسمنت رمادي'}.get(name, s.strip())
    s = s.replace('حرعة', 'جرعة').replace('رشة سرعة', 'رشة جرعة').replace('فى الماء', 'في الماء')
    if name.startswith('Lingering potion'):
        s = s.replace('رشة جرعة', 'غاز جرعة')
    if name.endswith(' glazed terracotta'):
        s = s.replace(' ال', ' ')
    return s


quote = lambda s: "'" + s.replace('\\', '\\\\').replace("'", "\\'") + "'"
for i, code in enumerate(('fr_fr', 'es_es', 'de_de', 'ar_sa')):
    there = game(code)
    with open(f'{root}/lang/names/{code}.js', 'w', encoding='utf-8', newline='\n') as f:
        f.write('// Names from the game\'s own language files, made by bench/langnames.py. The rest is from bench/langextra.txt.\nPSE.lang.putNames(\'%s\', {\n' % code)
        f.writelines(f'  {quote(n)}: {quote(right(code, n, there[k][0].upper() + there[k][1:]) + (" " + ENDS.get(end, [end] * 4)[i] if end else ""))},\n' for n, (k, end) in keys.items() if k in there and n not in by_hand)
        f.writelines(f'  {quote(n)}: {quote(e[i])},\n' for n, e in by_hand.items())
        f.write('});\n')
missing = {n: k for n, k in missing.items() if n not in by_hand}
print(len(keys), 'found,', len(missing), 'not')
print('\n'.join(missing))
