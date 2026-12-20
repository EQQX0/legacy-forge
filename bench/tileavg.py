# Writes data/tileavg.js: the average colour of every block texture tile (alpha-weighted), three bytes a tile, so distant blocks can be
# drawn in the colour their texture would average to. Run from the repository root: python bench/tileavg.py
import re, base64, io, json
from PIL import Image
src = open('data/blocktex.js', encoding='utf-8').read()
count = int(re.search(r'"count":(\d+)', src).group(1))
png = re.search(r'"png":"([^"]+)"', src).group(1)
img = Image.open(io.BytesIO(base64.b64decode(png))).convert('RGBA')
out = bytearray()
for t in range(count):
    tile = img.crop((0, t * 16, 16, t * 16 + 16)).getdata()
    r = g = b = w = 0
    for pr, pg, pb, pa in tile:
        r += pr * pa; g += pg * pa; b += pb * pa; w += pa
    out += bytes([round(r / w), round(g / w), round(b / w)]) if w else bytes([128, 128, 128])
open('data/tileavg.js', 'w', encoding='utf-8', newline='\n').write(
    '// Average colour of each block texture tile, three bytes a tile. Made by bench/tileavg.py from data/blocktex.js.\n'
    '(globalThis.PSE ||= {}).tileAvg = "' + base64.b64encode(bytes(out)).decode() + '";\n')
print(count, 'tiles,', len(out), 'bytes')
