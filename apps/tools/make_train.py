"""All train cars are built from ONE set of measurements, so they always match.
a = along the train (bigger = toward the engine nose), b = across (0 = side we see), h = up.  Units are art pixels.
Sun from the left.  Run from the repo root; make_hybrid.py paints the result."""
import json, math, random
from PIL import Image, ImageDraw, ImageChops, ImageFilter

K = (64,32,26,255)
SHADE, CORE = (44,20,14,70), (44,20,14,125)        # see-through drop shadow
RED   = [(226,148,100,255), (184,96,62,255), (150,72,50,255), (112,52,40,255), (84,38,32,255)]
TIN   = [(240,220,180,255), (206,184,148,255), (168,146,120,255), (128,108,92,255), (98,80,70,255)]
IRON  = [(136,104,80,255), (80,56,44,255), (48,34,30,255), (30,22,22,255), (20,14,16,255)]
ROOFD = [(160,130,108,255), (132,104,86,255), (104,80,68,255), (80,58,50,255), (64,46,40,255)]
SLATE = [(198,180,154,255), (170,150,128,255), (138,120,104,255), (104,88,80,255), (80,66,62,255)]
CAB   = [(156,100,62,255), (112,68,44,255), (84,48,34,255), (58,34,28,255), (40,24,22,255)]
WOOD  = [(216,172,112,255), (180,134,84,255), (146,104,66,255), (110,76,50,255), (84,54,38,255)]
TARP  = [(216,180,108,255), (184,146,86,255), (150,116,70,255), (116,88,56,255), (90,66,44,255)]
BRASS = [(222,176,96,255), (178,128,60,255), (138,94,46,255), (102,68,36,255), (74,48,28,255)]

CAR_L, CAR_W, FLOOR, WALL, ROOF, GAP = 54, 16, 8, 22, 7, 6      # the one car size
F, W = (-.884, .467), (-.926, -.377)                             # screen direction of a and b
SUN = (.55, -.12, .83); VIEW = (.62, -.62, .48)

def screen(a, b, h): return (a*F[0] + b*W[0], a*F[1] + b*W[1] - h)

class Train:
    def __init__(self):
        self.parts = []                     # drawn in this order, back to front
    def part(self, faces, outline=True):
        faces = sorted(faces, key=lambda f: sum(sum(p[i] for p in f[0])/len(f[0])*VIEW[i] for i in range(3)))
        self.parts.append(([([screen(*p) for p in pts], col) for pts, col in faces], outline))
    def line(self, pts, col): self.parts.append(([([screen(*p) for p in pts], col)], 'line'))

    def render(self):
        xs = [x for f,_ in self.parts for pts,_ in f for x,_ in pts]; ys = [y for f,_ in self.parts for pts,_ in f for _,y in pts]
        x0, y0 = min(xs)-3, min(ys)-3
        size = (round(max(xs)-x0)+6, round(max(ys)-y0)+5)
        im = Image.new('RGBA', size)
        for faces, outline in self.parts:
            layer = Image.new('RGBA', size); d = ImageDraw.Draw(layer)
            for pts, col in faces:
                p = [(round(x-x0), round(y-y0)) for x, y in pts]
                if outline == 'line': d.line(p, fill=col, width=1)
                else: d.polygon(p, fill=col, outline=col)
            if outline is True:
                al = layer.getchannel('A')
                edge = ImageChops.subtract(al, al.filter(ImageFilter.MinFilter(3)))
                layer.paste(K, mask=edge)
            im.alpha_composite(layer)
        return im

def tone(mat, n):
    v = sum(n[i]*SUN[i] for i in range(3))
    return mat[0 if v > .75 else 1 if v > .42 else 2 if v > .2 else 3 if v > -.15 else 4]

def box(a0,a1,b0,b1,h0,h1, mat):
    return [([(a1,b0,h0),(a1,b1,h0),(a1,b1,h1),(a1,b0,h1)], tone(mat,(1,0,0))),
            ([(a0,b0,h0),(a1,b0,h0),(a1,b0,h1),(a0,b0,h1)], tone(mat,(0,-1,0))),
            ([(a0,b0,h1),(a1,b0,h1),(a1,b1,h1),(a0,b1,h1)], tone(mat,(0,0,1)))]

def arch(a0,a1,b0,b1,h, rise, mat, n=8):
    """a curved roof: strips running along the car, plus the rounded front end"""
    mid, half = (b0+b1)/2, (b1-b0)/2
    pt = lambda t: (mid - half*math.cos(t), h + rise*math.sin(t))
    faces = []
    for i in range(n):
        t0, t1 = math.pi*i/n, math.pi*(i+1)/n; (p, q), (r, s) = pt(t0), pt(t1); tm = (t0+t1)/2
        faces.append(([(a0,p,q),(a1,p,q),(a1,r,s),(a0,r,s)], mat[(4,3,3,3,1,0,0,1)[int(tm/math.pi*8)]]))
    faces.append(([(a1,*pt(math.pi*i/n)) for i in range(n+1)], tone(mat,(1,0,0))))
    return faces

def tube(a0,a1,b,h,r, mat, n=14):
    """a round tank lying along the train, seen from its front end"""
    faces = []
    for i in range(n):
        t0, t1 = math.tau*i/n, math.tau*(i+1)/n; tm = (t0+t1)/2
        nrm = (0, -math.cos(tm), math.sin(tm))
        if -nrm[1]*-VIEW[1] + nrm[2]*VIEW[2] < -.05: continue
        faces.append(([(a0,b-r*math.cos(t0),h+r*math.sin(t0)),(a1,b-r*math.cos(t0),h+r*math.sin(t0)),
                       (a1,b-r*math.cos(t1),h+r*math.sin(t1)),(a0,b-r*math.cos(t1),h+r*math.sin(t1))], tone(mat,nrm)))
    faces.append(([(a1,b-r*math.cos(math.tau*i/n),h+r*math.sin(math.tau*i/n)) for i in range(n)], tone(mat,(1,0,0))))
    return faces

def post(a,b,h0,h1,r0,r1, mat, n=10):
    """an upright round thing (stack, dome, lamp)"""
    faces = []
    for i in range(n):
        t0, t1 = math.tau*i/n, math.tau*(i+1)/n; tm = (t0+t1)/2
        nrm = (math.cos(tm), math.sin(tm), 0)
        if nrm[0]*VIEW[0] + nrm[1]*VIEW[1] < -.1: continue
        p = lambda t, r, h: (a+r*math.cos(t), b+r*math.sin(t), h)
        faces.append(([p(t0,r0,h0),p(t1,r0,h0),p(t1,r1,h1),p(t0,r1,h1)], tone(mat,nrm)))
    faces.append(([(a+r1*math.cos(math.tau*i/n), b+r1*math.sin(math.tau*i/n), h1) for i in range(n)], tone(mat,(0,0,1))))
    return faces

def wheel(t, a, r, b=-.5):
    disc = lambda rr, col, bb: ([(a+rr*math.cos(math.tau*i/16), bb, r+rr*math.sin(math.tau*i/16)) for i in range(16)], col)
    t.part([disc(r, IRON[4], b)])
    t.part([disc(r*.62, IRON[2], b-.2)], outline=False)
    t.part([disc(max(1.2, r*.28), IRON[0], b-.4)], outline=False)

def shadow(t, a0, a1):
    flat = lambda x0, x1, near, far, col: t.part([([(x0,far,0),(x1,far,0),(x1,near,0),(x0,near,0)], col)], outline=False)
    flat(a0, a1+1, -8, CAR_W-2, SHADE)
    flat(a0+2, a1-1, -4, CAR_W-4, CORE)
    t.line([(a0-3,3,0),(a1+4,3,0)], K); t.line([(a0-3,13,0),(a1+4,13,0)], K)      # rails

def bogies(t, a0, length, r=4):
    t.part(box(a0+2, a0+length-2, 2, CAR_W-2, FLOOR-1, FLOOR, IRON))
    for a in (a0+4, a0+length-19): t.part(box(a, a+15, 1, 3, r, r+2, IRON))
    for a in (a0+7, a0+16, a0+length-16, a0+length-7): wheel(t, a, r)

def boxcar(t, a0, roof):
    L = CAR_L; top = FLOOR + WALL
    bogies(t, a0, L)
    t.part(box(a0, a0+L, 0, CAR_W, FLOOR, top, RED))
    for a in range(int(a0)+5, int(a0+L)-2, 6): t.line([(a,0,FLOOR+2),(a,0,top-2)], RED[4])
    t.part(box(a0+L*.36, a0+L*.64, -.6, 0, FLOOR+1, top-3, WOOD))
    t.line([(a0+L*.36,-.6,FLOOR+2),(a0+L*.64,-.6,top-4)], WOOD[4]); t.line([(a0+L*.36,-.6,top-4),(a0+L*.64,-.6,FLOOR+2)], WOOD[4])
    t.line([(a0+L*.32,-.6,top-2),(a0+L*.68,-.6,top-2)], IRON[0])
    t.line([(a0+L,CAR_W/2,FLOOR+1),(a0+L,CAR_W/2,top-1)], RED[4])
    t.part(arch(a0-1, a0+L+1, -1, CAR_W+1, top, ROOF, roof))
    for a in range(int(a0)+9, int(a0+L), 12):
        t.line([(a,CAR_W/2-(CAR_W/2+1)*math.cos(math.pi*i/8),top+ROOF*math.sin(math.pi*i/8)) for i in range(0,7)], roof[2])
    t.part(box(a0+3, a0+L-3, CAR_W/2-2, CAR_W/2+2, top+ROOF-.5, top+ROOF+1, WOOD), outline=False)

def coupling(t, a): t.line([(a,CAR_W/2,FLOOR-2),(a+GAP,CAR_W/2,FLOOR-2)], K)

def tender(t, a0, L=34):
    top = FLOOR + 13
    bogies_r = 4
    t.part(box(a0+1, a0+L-1, 2, CAR_W-2, FLOOR-1, FLOOR, IRON))
    for a in (a0+7, a0+L-16+1, a0+L-7): wheel(t, a, bogies_r)
    t.part(box(a0, a0+L, 0, CAR_W, FLOOR, top, IRON))
    t.line([(a0+2,0,top-2),(a0+L-2,0,top-2)], BRASS[1]); t.line([(a0+2,0,FLOOR+2),(a0+L-2,0,FLOOR+2)], BRASS[2])
    t.part(arch(a0+2, a0+L-2, 1, CAR_W-1, top, 7, TARP, 6))
    for a in range(int(a0)+3, int(a0+L)-2, 4): t.line([(a,-.3,top-4),(a+1,-.3,top-4)], IRON[0])
    for a in (a0+11, a0+23):
        t.line([(a,CAR_W/2-7*math.cos(math.pi*i/6),top+7*math.sin(math.pi*i/6)) for i in range(0,6)], WOOD[4])

def engine(t, a0):
    """54 long, same width as a car: cab at the back, boiler, stack, lamp and cow catcher"""
    mid = CAR_W/2
    t.part(box(a0, a0+50, 1, CAR_W-1, 8, 10, IRON))
    # cab: as tall as a box car
    t.part(box(a0, a0+17, 0, CAR_W, 9, 29, CAB))
    for a in (a0+3, a0+10):
        t.part([([(a,-.3,19),(a+5,-.3,19),(a+5,-.3,26),(a,-.3,26)], K)], outline=False)
    for b in (2, mid+2):
        t.part([([(a0+17.2,b,22),(a0+17.2,b+4,22),(a0+17.2,b+4,27),(a0+17.2,b,27)], BRASS[1])], outline=False)
    t.line([(a0+1,-.3,14),(a0+16,-.3,14)], BRASS[1])
    t.part(arch(a0-2, a0+19, -2, CAR_W+2, 29, 6, ROOFD))
    t.line([(a0-2,CAR_W/2,35),(a0+19,CAR_W/2,35)], BRASS[1])
    # boiler
    t.part(tube(a0+17, a0+44, mid, 17, 7.5, IRON))
    for a in (a0+24, a0+32, a0+39):
        t.line([(a,mid-7.8*math.cos(x),17+7.8*math.sin(x)) for x in (-.4,0,.4,.8,1.2,1.6,2.0)], BRASS[1])
    t.part(post(a0+25, mid, 23, 28, 3.4, 2.6, BRASS))
    t.part(post(a0+33, mid, 23, 27, 2.6, 2.0, IRON))
    t.part(tube(a0+44, a0+49, mid, 17, 8, IRON))
    t.part(post(a0+43, mid, 24, 36, 2.4, 2.4, IRON))
    t.part(post(a0+43, mid, 36, 41, 2.6, 4.8, IRON))
    t.part(tube(a0+49, a0+50, mid, 17, 3.2, BRASS, 10))
    t.part(box(a0+47, a0+52, mid-2.5, mid+2.5, 24, 29, BRASS))
    for a in range(int(a0)+19, int(a0)+43, 3): t.line([(a,-.4,12),(a+1,-.4,12)], BRASS[2])
    for a in range(int(a0)+2, int(a0)+16, 3): t.line([(a,-.4,11),(a+1,-.4,11)], IRON[0])
    # wheels and rod
    wheel(t, a0+9, 7.5); wheel(t, a0+25, 7.5); wheel(t, a0+43, 4.5)
    t.line([(a0+9,-1.4,6),(a0+25,-1.4,6),(a0+38,-1.4,9)], BRASS[0])
    t.part(box(a0+38, a0+47, -1, 2, 8, 13, IRON))
    # cow catcher: a wedge of bars
    nose = (a0+62, mid, 1)
    t.part([([(a0+50,0,10),(a0+50,CAR_W,10),(a0+54,CAR_W,1),nose], tone(IRON,(1,.4,.5))),
            ([(a0+50,0,10),nose,(a0+54,0,1)], tone(IRON,(.4,-1,.4))), ([(a0+50,0,10),(a0+54,0,1),(a0+50,0,3)], IRON[3])])
    for b in (0, 3, 6, 10, 13, 16):
        t.line([(a0+50,b,9), (nose[0]-abs(b-mid)*1.0, b, 1)], IRON[0] if b <= mid else K)

def build(name):
    t = Train()
    if name == 'westtrains_normal_04':
        shadow(t, 0, CAR_L); boxcar(t, 0, TIN)
    elif name == 'westtrains_normal_06':
        shadow(t, 0, CAR_L*2+GAP); boxcar(t, 0, SLATE); coupling(t, CAR_L); boxcar(t, CAR_L+GAP, TIN)
    else:
        shadow(t, 0, 34+GAP+54); tender(t, 0); coupling(t, 34); engine(t, 34+GAP)
    return t.render()

NAMES = ['westtrains_normal_04', 'westtrains_normal_05', 'westtrains_normal_06']

if __name__ == '__main__':
    p = 'data/src/terrain_catalog.json'; cat = json.load(open(p))
    for t in cat['terrain_types']:
        name = t['asset_file'][:-4]
        if name in NAMES:
            im = build(name); im.save('assets/terrain/' + t['asset_file'])
            z = t['footprint']['size_in']; z['w'] = round(im.width*48*6.4/4096, 2); z['d'] = round(min(3, z['w']), 2)
            print(name, im.size, z)
    json.dump(cat, open(p,'w'), indent=2, ensure_ascii=False)
