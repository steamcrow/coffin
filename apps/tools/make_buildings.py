"""Turns the line-art buildings, wagons and props into pixel art that matches the mesas.
Reads  assets/terrain/original/<name>.png
Writes assets/terrain/<name>.png
Run from the repo root:  python3 apps/tools/make_buildings.py"""
import json, re, sys
import cv2
import numpy as np
from PIL import Image, ImageFilter

LINE = np.array((112, 54, 38.))        # the mesas' darkest edge colour
DEEP = np.array((64, 32, 26.))         # doorways and other solid black
GROUND = np.array((182, 124, 82.))
WOOD = np.array((160, 118, 88.))       # greys lean toward this, so they sit in the canyon
BAYER = np.array([[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]) / 16 + 1 / 32
FAMILIES = r'(westmill|westpower|westskulls|westtotem|westtown|westtrains|westtower|westbuild|westcaravan|westchurch|westdeco|westfort|westgallows|westmine|hazards_pits)'
THIN = r'(westmill|westpower|westtower|westgallows)'     # spindly things need their lines kept

def box(arr, size):
    return np.array(Image.fromarray(np.float32(arr)).resize(size, Image.BOX), float)

def specks(mask, least):
    """drop clumps smaller than `least` pixels"""
    out = np.zeros_like(mask); seen = np.zeros_like(mask); H, W = mask.shape
    for y, x in zip(*np.nonzero(mask)):
        if seen[y, x]: continue
        todo, got = [(y, x)], []; seen[y, x] = True
        while todo:
            cy, cx = todo.pop(); got.append((cy, cx))
            for Y in range(max(0, cy - 1), min(H, cy + 2)):
                for X in range(max(0, cx - 1), min(W, cx + 2)):
                    if mask[Y, X] and not seen[Y, X]: seen[Y, X] = True; todo.append((Y, X))
        if len(got) >= least:
            for p in got: out[p] = True
    return out

def convert(name, width):
    im = Image.open(f'assets/terrain/original/{name}.png').convert('RGBA')
    thin = bool(re.match(THIN, name))
    a = np.array(im).astype(float)
    al = a[..., 3] / 255
    lum = a[..., :3] @ [.299, .587, .114]
    height = max(1, round(im.height * width / im.width)); size = (width, height)
    f = im.width / width
    ink = (lum < 46) & (al > .5)
    fill = np.where(ink, 0, al)
    weight = box(fill, size)
    colour = np.stack([box(a[..., c] * fill, size) for c in range(3)], -1) / np.maximum(weight, 1e-3)[..., None]
    cover = box(al, size)
    fat = Image.fromarray(np.uint8(ink * 255)).filter(ImageFilter.MaxFilter(max(3, int(f * (.2 if thin else .08)) | 1)))
    inked = box(np.array(fat) / 255, size)
    solid = cover > (.22 if thin else .5)
    line = solid & (inked > (.5 if thin else .62)) | (thin & (inked > .42) & (cover > .12))
    line = specks(line, 3)
    solid = solid | line
    black = solid & (box(np.array(ink, float), size) > .93)          # big black shapes: doors, windows

    # colour: warm it, calm it, light it from the upper left
    empty = weight < .08
    colour[empty] = LINE
    grey = 1 - np.clip((colour.max(-1) - colour.min(-1)) / 70, 0, 1)
    colour = colour * (1 - .34 * grey[..., None]) + WOOD * (.34 * grey[..., None]) * np.clip(colour.mean(-1) / 130, .55, 1.6)[..., None]
    colour *= np.array((1.05, .98, .9))
    colour = colour * .78 + np.array((52, 40, 30.))                  # lift the dark wood so detail shows
    colour = np.stack([np.array(Image.fromarray(np.uint8(np.clip(colour[..., c], 0, 255))).filter(ImageFilter.MedianFilter(3)), float) for c in range(3)], -1)
    yy, xx = np.mgrid[0:height, 0:width]; b = BAYER[yy % 4, xx % 4]
    light = 1.14 - .24 * xx / width - .12 * yy / height
    colour = np.floor(colour * light[..., None] / 18 + .25 + b[..., None] * .5) * 18      # few flat shades, dithered
    rgb = np.where(line[..., None], LINE, np.clip(colour, 0, 255))
    rgb[black] = DEEP

    solid = specks(solid, 4)
    g = np.pad(solid, 1)
    edge = ~solid & (g[:-2, 1:-1] | g[2:, 1:-1] | g[1:-1, :-2] | g[1:-1, 2:]) & (cover > (.3 if thin else .12))
    rgb[edge] = LINE; solid |= edge

    # a little canyon rust from the ground up, then a soft foot
    rows = np.where(solid.any(1))[0]
    tall = max(1, rows.max() - rows.min())
    up = np.clip((rows.max() - yy) / tall, 0, 1)
    k = np.floor(np.clip(1 - up / .45, 0, 1) * 4 + b) / 4 * .2
    rgb = rgb * (1 - k[..., None]) + np.array((164, 72, 42.)) * k[..., None]
    base = np.array([np.where(solid[:, x])[0].max() if solid[:, x].any() else 0 for x in range(width)])
    t = np.clip((base[None, :] - yy) / (2 if thin else max(3, tall * .07)), 0, 1)
    mix = np.clip(np.floor((1 - t) * 4 + b) / 4, 0, 1) * (.3 if thin else .62)
    rgb = rgb * (1 - mix[..., None]) + GROUND * mix[..., None]

    out = np.zeros((height, width, 4), np.uint8)
    out[solid, :3] = np.clip(rgb[solid], 0, 255); out[solid, 3] = 255
    return Image.fromarray(out)

if __name__ == '__main__':
    only = sys.argv[1:]
    for t in json.load(open('data/src/terrain_catalog.json'))['terrain_types']:
        name = t['asset_file'][:-4]
        if not re.match(FAMILIES, name) or (only and name not in only): continue
        convert(name, round(t['footprint']['size_in']['w'] * 4096 / 48 / 6.4)).save('assets/terrain/' + t['asset_file'])
