"""The hybrid look: the hand drawing's clean shapes, painted the way the converted art is painted
(warm colour and grain, brown outlines, soft rusty foot).
Draws the hand made pieces fresh, then paints them.  Run from the repo root:  python3 apps/tools/make_hybrid.py"""
import json, re, subprocess, sys
sys.path.insert(0, 'apps/tools')
import numpy as np, cv2
from PIL import Image
from make_buildings import convert
from make_train import NAMES as TRAINS

K = np.array((64, 32, 26)); LINE = np.array((112, 54, 38)); CAST = np.array((146, 94, 62))
lum = lambda a: a[..., :3] @ np.array([.299, .587, .114])

BAYER = np.array([[0,8,2,10],[12,4,14,6],[3,11,1,9],[15,7,13,5]]) / 16 + 1/32
GROUND = np.array((182,124,82.))
def hybrid(name):
    """the drawing's clean shapes, painted the way the rendered ones are painted"""
    hand = np.array(Image.open(f'assets/terrain/{name}.png').convert('RGBA')).astype(float)
    H, W = hand.shape[:2]
    r = np.array(convert(name, W).resize((W, H), Image.NEAREST)).astype(float)
    if name in TRAINS:                               # built from measurements: stretch the old picture over it to borrow its texture
        def box(a): ys, xs = np.nonzero(a[...,3] > 128); return xs.min(), ys.min(), xs.max()+1, ys.max()+1
        x0,y0,x1,y1 = box(hand); old = Image.fromarray(r.astype(np.uint8)).crop(box(r)).resize((x1-x0, y1-y0), Image.NEAREST)
        full = Image.new('RGBA', (W, H)); full.paste(old, (x0, y0)); r = np.array(full).astype(float)
    cast = (hand[...,3] > 0) & (np.abs(hand[...,:3]-CAST).sum(-1) < 6)
    cast |= (hand[...,3] > 0) & (hand[...,3] < 200)   # see-through drop shadows are left alone
    body = (hand[...,3] > 0) & ~cast
    dark = body & (np.abs(hand[...,:3]-K).sum(-1) < 20)
    hole = cv2.morphologyEx(dark.astype(np.uint8), cv2.MORPH_OPEN, np.ones((2,2),np.uint8)) > 0
    if name in TRAINS: hole &= False
    hole &= cv2.erode(body.astype(np.uint8), np.ones((3,3),np.uint8)) > 0
    line = dark & ~hole
    # borrow the rendered picture's warm colour and grain
    ok = ((r[...,3] > 0) & (lum(r) >= 85)).astype(np.float32)
    soft = np.stack([cv2.blur(r[...,c].astype(np.float32)*ok,(5,5))/np.maximum(cv2.blur(ok,(5,5)),1e-3) for c in range(3)],-1)
    have = cv2.blur(ok,(5,5)) > .15
    col = hand[...,:3].copy()
    mixin = .2 if name in TRAINS else .32
    col = np.where(have[...,None], (1-mixin)*col + mixin*soft, col)
    grain = np.where(have, np.clip(lum(r)-lum(soft), -30, 30), 0) * (.5 if name in TRAINS else .25)
    if name in TRAINS: grain = grain + np.random.default_rng(len(name)).choice([-7,0,0,0,7], (H,W))   # weathering speckle
    yy, xx = np.mgrid[0:H,0:W]; bb = BAYER[yy%4, xx%4]
    col = (col + grain[...,None]) * ((1.0 if name in TRAINS else 1.08) - .14*xx/W - .06*yy/H)[...,None]
    col = np.floor(col/18 + .25 + bb[...,None]*.5)*18
    col[line] = K if name in TRAINS else LINE; col[hole] = K
    # canyon rust from the ground up, and a soft foot instead of a hard edge
    rows = np.nonzero(body.any(1))[0]; tall = max(1, rows.max()-rows.min())
    up = np.clip((rows.max()-yy)/tall, 0, 1)
    k = np.floor(np.clip(1-up/.45,0,1)*4 + bb)/4*(.12 if name in TRAINS else .2)
    col = col*(1-k[...,None]) + np.array((164,72,42.))*k[...,None]
    base = np.array([np.nonzero(body[:,x])[0].max() if body[:,x].any() else 0 for x in range(W)])
    t = np.clip((base[None,:]-yy)/max(3, tall*.07), 0, 1)
    mix = np.clip(np.floor((1-t)*4 + bb)/4, 0, 1)*(0 if name in TRAINS or name.startswith(('westtower','westmill')) else .55)   # these have open undersides
    col = col*(1-mix[...,None]) + GROUND*mix[...,None]
    out = hand.copy(); out[...,:3] = np.where(body[...,None], np.clip(col,0,255), hand[...,:3])
    return Image.fromarray(out.astype(np.uint8))

def drawn():
    src = open('apps/tools/make_town.py').read() + open('apps/tools/make_town2.py').read() + open('apps/tools/make_rail.py').read()
    names = set(re.findall(r'^def (westbuild_brothel|west\w+_normal_\d+)\(g\)', src, re.M)) | {'westfort_normal_01', 'westdeco_normal_01', 'westdeco_normal_02'}
    return sorted(names | set(TRAINS) | {f'westcaravan_normal_0{i}' for i in (1, 2, 3)})

if __name__ == '__main__':
    for s in ('wagons', 'fort', 'town', 'town2', 'rail', 'train'):
        subprocess.run([sys.executable, f'apps/tools/make_{s}.py'], check=True)
    for name in drawn():
        hybrid(name).save(f'assets/terrain/{name}.png')
    # Daniel's picks: one good water tower and one good windmill, used for both sizes of each
    for copy, best in (('westtower_normal_02', 'westtower_normal_01'), ('westmill_normal_01', 'westmill_normal_02')):
        Image.open(f'assets/terrain/{best}.png').save(f'assets/terrain/{copy}.png')
    print(len(drawn()), 'pieces painted')
