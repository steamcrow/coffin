"""Finishes Daniel's pyramid art so it matches the mesas: mesa edge colour,
rust rising from the ground, soft foot.
Run from the repo root:  python3 apps/tools/make_pyramid.py"""
import numpy as np
from PIL import Image

LINE = (112, 54, 38)                       # the mesas' darkest edge colour
GROUND = np.array((182, 124, 82.))
BAYER = np.array([[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]) / 16 + 1 / 32
NAME = 'dustking_pyramid_01.png'

a = np.array(Image.open('assets/terrain/original/' + NAME).convert('RGBA')).astype(float)
H, W = a.shape[:2]
solid = a[..., 3] > 127
rgb = a[..., :3].copy()
yy, xx = np.mgrid[0:H, 0:W]
b = BAYER[yy % 4, xx % 4]

# rust rising from the ground
rows = np.where(solid.any(1))[0]
up = np.clip((rows.max() - yy) / (rows.max() - rows.min()), 0, 1)
k = np.floor(np.clip(1 - up / 0.8, 0, 1) * 6 + b) / 6 * 0.7
lum = rgb @ [.299, .587, .114]
rust = np.array((172, 78, 44.)) * np.clip(lum / 120, .7, 1.5)[..., None]
rgb = rgb * (1 - k[..., None]) + rust * k[..., None]

# one-pixel outline
g = np.pad(solid, 1)
edge = ~solid & (g[:-2, 1:-1] | g[2:, 1:-1] | g[1:-1, :-2] | g[1:-1, 2:])
rgb[edge] = LINE
solid = solid | edge

# foot melts into the dirt
base = np.array([np.where(solid[:, x])[0].max() if solid[:, x].any() else 0 for x in range(W)])
t = np.clip((base[None, :] - yy) / 6, 0, 1)
mix = np.clip(np.floor((1 - t) * 4 + b) / 4, 0, 1) * 0.85
rgb = rgb * (1 - mix[..., None]) + GROUND * mix[..., None]

out = np.zeros((H, W, 4), np.uint8)
out[solid, :3] = np.clip(rgb[solid], 0, 255)
out[solid, 3] = 255
Image.fromarray(out).save('assets/terrain/' + NAME)
