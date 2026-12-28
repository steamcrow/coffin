"""Makes the canyon map pictures from the clean art + the rail/road list.
Run from the repo root:  python3 apps/tools/make_canyon_maps.py
No names are drawn here. The apps write names from 170_named_locations.json."""
import json, math
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter

D = 'apps/app_canyon_map/data/'
W, H = 2824, 4000
SATURATION = 0.75          # 1 = full colour, lower = more faded

def curve(pts, steps=24):
    """Smooth line through every point."""
    p = [pts[0]] + pts + [pts[-1]]
    out = []
    for a, b, c, d in zip(p, p[1:], p[2:], p[3:]):
        for i in range(steps):
            t = i / steps
            out.append(tuple(0.5 * (2*b[n] + (c[n]-a[n])*t + (2*a[n]-5*b[n]+4*c[n]-d[n])*t*t + (3*b[n]-a[n]-3*c[n]+d[n])*t**3) for n in (0, 1)))
    out.append(tuple(pts[-1]))
    return out

def every(line, gap):
    """Spots spaced evenly along a line, with the direction there."""
    left = 0
    for a, b in zip(line, line[1:]):
        size = math.dist(a, b)
        while size and left <= size:
            t = left / size
            yield (a[0]+(b[0]-a[0])*t, a[1]+(b[1]-a[1])*t), ((b[0]-a[0])/size, (b[1]-a[1])/size)
            left += gap
        left -= size

def add_routes(img):
    routes = json.load(open(D + 'canyon_routes.json'))
    S = 2                                                    # draw big, then shrink = smooth edges
    layer = Image.new('RGBA', (W * S, H * S), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    big = lambda pts: [(x * S, y * S) for x, y in curve(pts)]
    dark, pale = (58, 36, 22, 255), (253, 240, 212, 215)
    for pts in routes['road']:
        line = big(pts)
        d.line(line, fill=(96, 62, 38, 255), width=11 * S, joint='curve')
        d.line(line, fill=(226, 193, 138, 255), width=6 * S, joint='curve')
    rails = [big(p) for p in routes['rail']]
    for line in rails:                                       # thin pale bed under the track
        d.line(line, fill=pale, width=17 * S, joint='curve')
    for line in rails:
        for (x, y), (ux, uy) in every(line, 17 * S):         # wooden ties
            d.line([(x - uy*10*S, y + ux*10*S), (x + uy*10*S, y - ux*10*S)], fill=dark, width=4 * S)
        for side in (-5, 5):                                 # two steel rails
            pts = [(x - uy*side*S, y + ux*side*S) for (x, y), (ux, uy) in every(line, 6 * S)]
            d.line(pts, fill=dark, width=round(2.5 * S), joint='curve')
    layer = layer.resize((W, H), Image.LANCZOS)
    return Image.alpha_composite(img.convert('RGBA'), layer).convert('RGB')

art = Image.open(D + 'map_canyon_art.jpg').convert('RGB').resize((W, H), Image.LANCZOS)
faded = ImageEnhance.Color(art).enhance(SATURATION)
for name, pic in (('clean', faded), ('routes', add_routes(faded))):
    pic.save(D + f'map_canyon_{name}_color.jpg', quality=82)
    bw = pic.convert('L')
    bw.save(D + f'map_canyon_{name}_bw.jpg', quality=82)
half = pic.resize((W // 2, H // 2), Image.LANCZOS)
half.save(D + 'map_canyon_routes_color_small.jpg', quality=84)
half.convert('L').save(D + 'map_canyon_routes_bw_small.jpg', quality=84)
