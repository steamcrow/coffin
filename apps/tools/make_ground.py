"""Draws the pixel-art tabletop, assets/textures/ground_canyon.png.
(Storm and night are tints the Game Simulator adds on top.)
Run from the repo root:  python3 apps/tools/make_ground.py
Each picture is 500x265 and is shown 8x bigger, so its pixels match the models."""
import numpy as np
from PIL import Image

W, H = 640, 340
TOP, LEFT, RIGHT, BOT = (320, 13), (13, 166), (627, 166), (320, 320)
CLIFF = 0

# base colours (dark to light), crack, pebble, plant, side wall
THEMES = {
    'canyon': dict(base=['#a9714a', '#b67d52', '#c28a5c', '#cc9767'], crack='#8a5636',
                   rock=['#7d5a44', '#a98468', '#d9b48c'], plant=['#6f7440', '#94944f'], wall=['#7c4a32', '#96593a', '#5f3626']),
}

def rgb(h): return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], np.uint8)

def noise(rng, cell):
    """Soft blotches, stretched sideways so they lie flat on the slanted table."""
    small = rng.random((H // cell + 3, W // (cell * 2) + 3))
    im = Image.fromarray((small * 255).astype(np.uint8))
    im = im.resize((im.width * cell * 2, im.height * cell), Image.BICUBIC)
    return np.asarray(im)[:H, :W] / 255.0

def draw(theme, seed):
    t = THEMES[theme]
    rng = np.random.default_rng(seed)
    yy, xx = np.mgrid[0:H, 0:W]
    edge = np.abs(xx - 320) / 307 + np.abs(yy - 166) / 154      # 1.0 = table edge
    top = edge <= 1
    img = np.zeros((H, W, 4), np.uint8)

    # ground colour in a few flat steps, with a dithered look
    v = noise(rng, 26) * .55 + noise(rng, 9) * .3 + noise(rng, 3) * .15
    v = v + (rng.random((H, W)) - .5) * .07
    cuts = np.quantile(v[top], [.18, .5, .84])
    shade = np.digitize(v, cuts)
    for i, c in enumerate(t['base']):
        img[top & (shade == i)] = [*rgb(c), 255]

    def dot(x, y, c):
        if 0 <= x < W and 0 <= y < H and edge[y, x] < .985:
            img[y, x] = [*rgb(c), 255]

    def spot():
        while True:
            x, y = int(rng.integers(15, 625)), int(rng.integers(15, 318))
            if edge[y, x] < .95:
                return x, y

    for _ in range(110):                      # cracks
        x, y = spot()
        dx = int(rng.choice([-1, 1]))
        for _ in range(int(rng.integers(5, 16))):
            dot(x, y, t['crack'])
            x += dx
            if rng.random() < .45: y += int(rng.choice([-1, 1]))
    for _ in range(690):                     # grit
        x, y = spot()
        dot(x, y, t['rock'][0]); dot(x + 1, y, t['rock'][2])
    dark, mid, light = t['rock']
    for _ in range(140):                      # pebbles with a shadow
        x, y = spot()
        for dx, dy, c in [(0, 0, light), (1, 0, mid), (-1, 1, mid), (0, 1, mid), (1, 1, dark), (2, 1, dark), (0, 2, dark), (1, 2, dark)]:
            dot(x + dx, y + dy, c)
    for _ in range(100):                      # dry tufts
        x, y = spot()
        a, b = t['plant']
        for dx, dy, c in [(0, 0, a), (0, -1, b), (-2, -1, b), (-1, 0, a), (2, -2, b), (1, -1, a), (1, 0, a)]:
            dot(x + dx, y + dy, c)

    # a mark every 6 inches, to judge distance
    for u in range(6, 48, 6):
        for w in range(6, 48, 6):
            x, y = round(320 + (u - w) * 6.4), round(13 + (u + w) * 3.2)
            for dx in (-1, 0, 1): dot(x + dx, y, t['crack'])

    # lit rim and layered cliff sides
    rim = top & (edge > .985) & (yy > 166)
    fade = top & (edge > .955)
    img[fade & (rng.random((H, W)) < (edge - .955) / .045 * .85), 3] = 0
    faint = top & (edge > .968) & (edge <= .976) & ((xx + yy) % 3 == 0)
    img[faint] = [*rgb(t['rock'][2]), 255]
    wobble = (noise(rng, 4) * 4).astype(int)
    for x in range(13, 628):
        y0 = int(np.floor(166 + 154 * (1 - abs(x - 320) / 307)))
        side = 0 if x < 320 else 2
        for d in range(1, CLIFF + wobble[y0 % H, x]):
            if y0 + d >= H: break
            c = t['wall'][side if (d + wobble[(y0 + d) % H, x]) % 6 else 1]
            if x % 23 == 0 and d > 3: c = t['wall'][2]
            img[y0 + d, x] = [*rgb(c), 255]
    return Image.fromarray(img, 'RGBA')

if __name__ == '__main__':
    for n, theme in enumerate(THEMES):
        draw(theme, 7 + n).save(f'assets/textures/ground_{theme}.png')
        print('made', theme)

def wide(seed=11):
    t = THEMES['canyon']; rng = np.random.default_rng(seed)
    w, h = 1140, 640
    small = lambda c: np.asarray(Image.fromarray((rng.random((h//c+3, w//(c*2)+3))*255).astype(np.uint8)).resize(((w//(c*2)+3)*c*2, (h//c+3)*c), Image.BICUBIC))[:h, :w]/255.0
    v = small(26)*.55 + small(9)*.3 + small(3)*.15 + (rng.random((h, w))-.5)*.07
    shade = np.digitize(v, np.quantile(v, [.18, .5, .84]))
    img = np.zeros((h, w, 4), np.uint8)
    for i, c in enumerate(t['base']): img[shade == i] = [*rgb(c), 255]
    dark, mid, light = t['rock']
    for _ in range(1400):
        x, y = int(rng.integers(2, w-4)), int(rng.integers(2, h-4))
        for dx, dy, c in [(0,0,light),(1,0,mid),(0,1,mid),(1,1,dark),(2,1,dark)]: img[y+dy, x+dx] = [*rgb(c), 255]
    Image.fromarray(img, 'RGBA').save('assets/textures/ground_canyon_wide.png')
wide()
