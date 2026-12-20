# python bench/montage.py out/review a b: puts the same shot from two builds side by side as cmp-<shot>.png
import sys, os
from PIL import Image
d, a, b = sys.argv[1:4]
for f in sorted(os.listdir(f'{d}/{a}')):
    if not os.path.exists(f'{d}/{b}/{f}'): continue
    x = Image.open(f'{d}/{a}/{f}').convert('RGB'); y = Image.open(f'{d}/{b}/{f}').convert('RGB')
    top = 232  # the page header above the canvas
    x = x.crop((0, top, x.width, x.height)); y = y.crop((0, top, y.width, y.height))
    m = Image.new('RGB', (x.width + y.width + 8, x.height), (255, 0, 255)); m.paste(x, (0, 0)); m.paste(y, (x.width + 8, 0))
    m = m.resize((1500, int(m.height * 1500 / m.width)))
    m.save(f'{d}/cmp-{f}')
