"""Craters: no outline, just light and shade on the rim, fading into the ground.
Sun is upper left.  Run from the repo root:  python3 apps/tools/make_craters.py"""
import json
import cv2
import numpy as np
from PIL import Image

GROUND = np.array((182, 124, 82.))
LIGHT = np.array((236, 188, 134.))
SHADE = np.array((92, 50, 34.))
BAYER = np.array([[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]) / 16 + 1 / 32

def crater(canvas, box, seed):
    """paint one crater into the (x0, y0, x1, y1) box of an RGBA array"""
    x0, y0, x1, y1 = box
    w, h = x1 - x0, y1 - y0
    yy, xx = np.mgrid[0:h, 0:w]
    u = (xx + .5 - w / 2) / (w / 2); v = (yy + .5 - h / 2) / (h / 2)
    rng = np.random.default_rng(seed)
    ang = np.arctan2(v, u)
    wob = sum(rng.uniform(.015, .04) * np.sin(n * ang + rng.uniform(0, 6.3)) for n in (3, 5, 9))
    r = np.hypot(u, v) * (1 + wob)                       # 1 = outer edge
    height = np.where(r < .62, -.55 * (1 - (r / .62) ** 2), 0) + .3 * np.exp(-((r - .66) / .13) ** 2)
    gy, gx = np.gradient(height)
    gx *= w / 2; gy *= h / 2                             # slope on the flat ground plane
    normal = np.stack([-gx, -gy, np.ones_like(gx)], -1)
    normal /= np.linalg.norm(normal, axis=-1, keepdims=True)
    sun = np.array((-1, -1, 1.1)); sun /= np.linalg.norm(sun)
    s = (normal @ sun - sun[2]) * 1.7                    # + lit, - shadowed
    s = s - np.clip(.5 - r, 0, .5) * .5                  # the bottom of the hole is darker
    b = BAYER[yy % 4, xx % 4]
    s = np.floor(np.clip(s, -1, 1) * 5 + b) / 5          # a few flat steps, dithered
    colour = np.where(s[..., None] > 0, GROUND + (LIGHT - GROUND) * np.clip(s, 0, 1)[..., None],
                                        GROUND + (SHADE - GROUND) * np.clip(-s, 0, 1)[..., None])
    alpha = np.clip((1.04 - r) / .34, 0, 1)              # melts away past the rim
    alpha = np.clip(np.floor(alpha * 5 + b) / 5, 0, 1)
    patch = canvas[y0:y1, x0:x1]
    keep = alpha * 255 > patch[..., 3]
    patch[keep, :3] = colour[keep]; patch[keep, 3] = (alpha * 255)[keep]

if __name__ == '__main__':
    for t in json.load(open('data/src/terrain_catalog.json'))['terrain_types']:
        name = t['asset_file'][:-4]
        if not name.startswith('hazards_pits'): continue
        src = np.array(Image.open(f'assets/terrain/original/{name}.png').convert('RGBA'))
        width = round(t['footprint']['size_in']['w'] * 4096 / 48 / 6.4)
        k = width / src.shape[1]
        canvas = np.zeros((round(src.shape[0] * k), width, 4))
        count, _, stats, _ = cv2.connectedComponentsWithStats(np.uint8(src[..., 3] > 40))
        for i in range(1, count):                        # one crater where each old one was
            x, y, w, h, area = stats[i]
            if area < 1500: continue
            box = (int(x * k), int(y * k), min(width, round((x + w) * k)), min(canvas.shape[0], round((y + h) * k)))
            crater(canvas, box, i)
        Image.fromarray(np.uint8(np.clip(canvas, 0, 255))).save('assets/terrain/' + t['asset_file'])
