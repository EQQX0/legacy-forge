# python bench/finaldiff.py a b: same-size canvas captures, identical crops; prints camera matrix difference and pixel difference shares.
import sys, json
from PIL import Image, ImageChops
d = 'out/final'; a, b = sys.argv[1:3]
ma = json.load(open(f'{d}/{a}/meta.json')); mb = json.load(open(f'{d}/{b}/meta.json'))
print(f'{"shot":16}{"size":>9}{"cam d":>10}{">8":>8}{">24":>8}{">64":>8}{"max":>5}')
for k in ma:
    x = Image.open(f'{d}/{a}/{k}.png').convert('RGB'); y = Image.open(f'{d}/{b}/{k}.png').convert('RGB')
    same = x.size == y.size
    cd = max(abs(p - q) for p, q in zip(ma[k]['m'], mb[k]['m'])) if ma[k]['m'] and mb[k]['m'] else float('nan')
    if not same: print(k, 'SIZE', x.size, y.size); continue
    px = list(ImageChops.difference(x, y).convert('L').getdata()); n = len(px)
    f = lambda t: '%.3f%%' % (100 * sum(1 for v in px if v > t) / n)
    print(f'{k:16}{x.size[0]}x{x.size[1]:>4}{cd:>10.2e}{f(8):>8}{f(24):>8}{f(64):>8}{max(px):>5}')
