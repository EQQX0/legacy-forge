"""Adds the letters of the other languages to ui/pixel.ttf from the pictures in the game, and makes ui/unifont-ar.woff2, GNU Unifont with only Arabic.

Usage: python bench/langfont.py <path to the .minecraft folder> <version, such as 26.3> <asset index, such as 34>
Needs fontTools, brotli and Pillow. Run again it gives the same fonts: letters that are there already are drawn anew.
"""
import io, json, os, re, sys, zipfile
from PIL import Image
from fontTools.ttLib import TTFont
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.fontBuilder import FontBuilder

home, version, index = sys.argv[1:4]
ui = os.path.join(os.path.dirname(__file__), '..', 'ui')
jar = zipfile.ZipFile(f'{home}/versions/{version}/{version}.jar')
objects = json.load(open(f'{home}/assets/indexes/{index}.json'))['objects']


def asset(name):
    h = objects[name]['hash']
    return open(f'{home}/assets/objects/{h[:2]}/{h}', 'rb').read()


# --- The pixel font: Latin letters with accents and the punctuation of French, Spanish and German ---
WANT = 'ÀÂÄÆÇÈÉÊËÎÏÔÖŒÙÛÜŸàâäæçèéêëîïôöœùûüÿÁÍÑÓÚáíñóúßẞ¿¡«»„“”‘’–—…·×−ºª°€↑↓←→▲▼✕✓•'
PX = 128  # font units in one pixel of the game's letters


def pictures():
    """Every letter the game has a picture for: its rows of pixels from the top, and how far above the line the first row is."""
    found = {}
    for p in json.loads(jar.read('assets/minecraft/font/include/default.json'))['providers']:
        if p['type'] != 'bitmap':
            continue
        img = Image.open(io.BytesIO(jar.read('assets/minecraft/textures/' + p['file'].split(':')[1]))).convert('RGBA')
        rows = p['chars']
        w, h = img.width // len(rows[0]), img.height // len(rows)
        for y, row in enumerate(rows):
            for x, c in enumerate(row):
                if c in WANT and c not in found:
                    cell = img.crop((x * w, y * h, x * w + w, y * h + h))
                    bits = [[cell.getpixel((i, j))[3] > 127 for i in range(w)] for j in range(h)]
                    if any(map(any, bits)):
                        found[c] = (bits, p['ascent'])
    return found


def draw(bits, ascent, px=PX, left=0):
    """The outline of a picture: one rectangle for each run of pixels in a row."""
    pen = TTGlyphPen(None)
    for y, row in enumerate(bits):
        top, x = (ascent - y) * px, 0
        while x < len(row):
            if not row[x]:
                x += 1
                continue
            end = x
            while end < len(row) and row[end]:
                end += 1
            a, b = (x + left) * px, (end + left) * px
            pen.moveTo((a, top)); pen.lineTo((b, top)); pen.lineTo((b, top - px)); pen.lineTo((a, top - px)); pen.closePath()
            x = end
    return pen.glyph()


font = TTFont(f'{ui}/pixel.ttf')
assert font['head'].unitsPerEm == 8 * PX
found = pictures()
order = font.getGlyphOrder()
for c, (bits, ascent) in sorted(found.items()):
    name = 'uni%04X' % ord(c)
    if name not in order:
        order.append(name)
    font['glyf'][name] = draw(bits, ascent)
    wide = max(i + 1 for row in bits for i, on in enumerate(row) if on)
    font['hmtx'][name] = ((wide + 1) * PX, 0)
    for t in font['cmap'].tables:
        if t.isUnicode():
            t.cmap[ord(c)] = name
font.setGlyphOrder(order)
font['maxp'].numGlyphs = len(order)
for name in order:
    g = font['glyf'][name]
    if g.numberOfContours:
        g.recalcBounds(font['glyf'])
        font['hmtx'][name] = (font['hmtx'][name][0], g.xMin)
font.save(f'{ui}/pixel.ttf')
print('pixel.ttf', os.path.getsize(f'{ui}/pixel.ttf'), 'not in the game:', ''.join(c for c in WANT if c not in found))

# --- Arabic: GNU Unifont, which the game uses for it, half as big a pixel as the letters above ---
import unicodedata
from fontTools.feaLib.builder import addOpenTypeFeaturesFromString

z = zipfile.ZipFile(io.BytesIO(asset('minecraft/font/unifont.zip')))
hexes = dict(l.split(':') for l in z.read(next(n for n in z.namelist() if n.endswith('.hex'))).decode().split())
HALF = PX // 2
letters = [c for c in range(0x600, 0x700) if '%04X' % c in hexes and (0x60C <= c <= 0x66D or c in (0x6D4,))]
# The shapes a letter takes at the start, in the middle and at the end of a word, and lam with alef as one, as the game's own list of shapes says.
forms, pairs = {'init': [], 'medi': [], 'fina': []}, []
extra = set()
for c in range(0xFB50, 0xFEFD):
    kind, *of = unicodedata.decomposition(chr(c)).split() or ['']
    of = [int(x, 16) for x in of]
    if '%04X' % c not in hexes or any(x not in letters for x in of):
        continue
    if len(of) == 1 and kind in ('<initial>', '<medial>', '<final>') and of[0] != 0x640:
        forms[{'<initial>': 'init', '<medial>': 'medi', '<final>': 'fina'}[kind]].append((of[0], c)); extra.add(c)
    if len(of) == 2 and of[0] == 0x644 and of[1] in (0x622, 0x623, 0x625, 0x627) and kind in ('<isolated>', '<final>'):
        pairs.append((kind, of[1], c)); extra.add(c)
name = lambda c: 'uni%04X' % c
glyphs, widths, cmap = {'.notdef': TTGlyphPen(None).glyph(), 'space': TTGlyphPen(None).glyph()}, {'.notdef': (1024, 0), 'space': (512, 0)}, {0x20: 'space', 0xA0: 'space'}
for c in [0x200E, 0x200F, 0x2066, 0x2067, 0x2068, 0x2069]:
    glyphs[name(c)], widths[name(c)], cmap[c] = TTGlyphPen(None).glyph(), (0, 0), name(c)
marks = [c for c in letters if unicodedata.category(chr(c)) == 'Mn']
for c in [*letters, *sorted(extra)]:
    h = hexes['%04X' % c]
    n = len(h) // 16
    bits = [[int(h[y * n:y * n + n], 16) >> (n * 4 - 1 - x) & 1 for x in range(n * 4)] for y in range(16)]
    glyphs[name(c)], cmap[c] = draw(bits, 14, HALF), name(c)
    widths[name(c)] = (0 if c in marks else n * 4 * HALF, 0)
fb = FontBuilder(8 * PX, isTTF=True)
fb.setupGlyphOrder(list(glyphs)); fb.setupCharacterMap(cmap); fb.setupGlyf(glyphs)
fb.setupHorizontalMetrics({n: (w, getattr(fb.font['glyf'][n], 'xMin', 0) or 0) for n, (w, _) in widths.items()})
fb.setupHorizontalHeader(ascent=1024, descent=-256)
fb.setupNameTable({'familyName': 'Unifont Arabic', 'styleName': 'Regular', 'copyright': 'GNU Unifont, SIL Open Font License 1.1, https://unifoundry.com/unifont/. Only its Arabic.'})
fb.setupOS2(sTypoAscender=1024, sTypoDescender=-256, usWinAscent=1024, usWinDescent=256)
fb.setupPost()
rule = lambda tag, list_: 'feature %s {\n%s\n} %s;\n' % (tag, '\n'.join('sub %s by %s;' % (name(a), name(b)) for a, b in list_), tag)
get = {k: dict(v) for k, v in forms.items()}
liga = '\n'.join('sub %s %s by %s;' % (name(get['init' if kind == '<isolated>' else 'medi'][0x644]), name(get['fina'][alef]), name(c)) for kind, alef, c in pairs)
fea = 'languagesystem DFLT dflt;\nlanguagesystem arab dflt;\n' + ''.join(rule(t, forms[t]) for t in ('init', 'medi', 'fina')) \
    + 'feature rlig {\nlookupflag IgnoreMarks;\n%s\n} rlig;\n' % liga \
    + 'table GDEF {\nGlyphClassDef [%s], [%s], [%s], ;\n} GDEF;\n' % (' '.join(name(c) for c in [*letters, *extra] if c not in marks and c not in [p[2] for p in pairs]), ' '.join(name(p[2]) for p in pairs), ' '.join(map(name, marks)))
addOpenTypeFeaturesFromString(fb.font, fea)
fb.font.flavor = 'woff2'
fb.font.save(f'{ui}/unifont-ar.woff2')
print('unifont-ar.woff2', os.path.getsize(f'{ui}/unifont-ar.woff2'), len(letters), 'letters', {k: len(v) for k, v in forms.items()}, len(pairs), 'with alef')
