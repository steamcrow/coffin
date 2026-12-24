"""Draws the pixel-art tabletops in assets/textures/ground_*.png.
Run from the repo root:  python3 apps/tools/make_ground.py
Each picture is 500x265 and is shown 8x bigger, so its pixels match the models."""
import numpy as np
from PIL import Image

W, H = 500, 265
TOP, LEFT, RIGHT, BOT = (250, 10), (10, 130), (490, 130), (250, 250)
CLIFF = 12

# base colours (dark to light), crack, pebble, plant, side wall
THEMES = {
    'canyon': dict(base=['#a9714a', '#b67d52', '#c28a5c', '#cc9767'], crack='#8a5636',
                   rock=['#7d5a44', '#a98468', '#d9b48c'], plant=['#6f7440', '#94944f'], wall=['#7c4a32', '#96593a', '#5f3626']),
    'saltflat': dict(base=['#bfae90', '#cbbb9d', '#d5c7aa', '#ded2b8'], crack='#a39072',
                     rock=['#877a68', '#ab9d88', '#e9e0cc'], plant=['#7f8260', '#a2a47c'], wall=['#8f7a5e', '#a89273', '#6c5a44']),
    'ashfield': dict(base=['#57514d', '#625b56', '#6c6560', '#76706a'], crack='#3d3836',
                     rock=['#38332f', '#8b837b', '#aaa299'], plant=['#6d5c42', '#8d7a52'], wall=['#453c38', '#574c46', '#2e2826']),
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
    edge = np.abs(xx - 250) / 240 + np.abs(yy - 130) / 120      # 1.0 = table edge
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
            x, y = int(rng.integers(12, 488)), int(rng.integers(12, 248))
            if edge[y, x] < .95:
                return x, y

    for _ in range(70):                      # cracks
        x, y = spot()
        dx = int(rng.choice([-1, 1]))
        for _ in range(int(rng.integers(5, 16))):
            dot(x, y, t['crack'])
            x += dx
            if rng.random() < .45: y += int(rng.choice([-1, 1]))
    for _ in range(420):                     # grit
        x, y = spot()
        dot(x, y, t['rock'][0]); dot(x + 1, y, t['rock'][2])
    dark, mid, light = t['rock']
    for _ in range(85):                      # pebbles with a shadow
        x, y = spot()
        for dx, dy, c in [(0, 0, light), (1, 0, mid), (-1, 1, mid), (0, 1, mid), (1, 1, dark), (2, 1, dark), (0, 2, dark), (1, 2, dark)]:
            dot(x + dx, y + dy, c)
    for _ in range(60):                      # dry tufts
        x, y = spot()
        a, b = t['plant']
        for dx, dy, c in [(0, 0, a), (0, -1, b), (-2, -1, b), (-1, 0, a), (2, -2, b), (1, -1, a), (1, 0, a)]:
            dot(x + dx, y + dy, c)

    # a mark every 6 inches, to judge distance
    for u in range(6, 48, 6):
        for w in range(6, 48, 6):
            x, y = round(250 + (u - w) * 5), round(10 + (u + w) * 2.5)
            for dx in (-1, 0, 1): dot(x + dx, y, t['crack'])

    # lit rim and layered cliff sides
    rim = top & (edge > .985) & (yy > 130)
    img[rim] = [*rgb(t['rock'][2]), 255]
    wobble = (noise(rng, 4) * 4).astype(int)
    for x in range(10, 491):
        y0 = int(np.floor(130 + 120 * (1 - abs(x - 250) / 240)))
        side = 0 if x < 250 else 2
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
