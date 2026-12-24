"""The small fort (westfort_normal_01), drawn by hand: flat colours, sun from the upper left.
Run from the repo root, after make_buildings.py:  python3 apps/tools/make_fort.py"""
import json, random
from PIL import Image, ImageDraw

K  = (64, 32, 26, 255)        # edge
T  = (246, 218, 170, 255)     # flat tops: brightest
F  = (224, 178, 128, 255)     # walls facing the sun
F2 = (198, 148, 104, 255)     # their soft shading
S  = (146, 92, 66, 255)       # walls facing away
S2 = (112, 68, 50, 255)       # deep shade
CAST = (146, 94, 62, 255)     # shadow on the ground
WOOD = (112, 90, 42, 255)

def draw(width):
    k = width / 1200
    im = Image.new('RGBA', (width, round(893 * k)))
    d = ImageDraw.Draw(im)
    pts = lambda p: [(round(x * k), round(y * k)) for x, y in p]
    P = lambda c, *p, edge=K: d.polygon(pts(p), fill=c, outline=edge)
    Q = lambda c, *p: d.polygon(pts(p), fill=c)
    L = lambda c, *p: d.line(pts(p), fill=c, width=1)

    Q(CAST, (700,800), (1055,520), (1170,575), (830,850), (700,850))       # ground shadow
    # body
    P(F, (120,335), (720,552), (720,800), (120,545))                       # front wall
    P(S, (720,552), (1055,292), (1055,515), (720,800))                     # side wall
    P(T, (120,335), (455,120), (1055,292), (720,552))                      # roof rim
    P(S2, (175,328), (455,160), (640,215), (640,400), (500,450), edge=S2)  # courtyard, left
    P(F2, (190,335), (455,175), (470,215), (240,350), edge=F2)             # its sunny inner wall
    P(T, (610,500), (880,262), (1000,298), (708,520), edge=F2)             # right roof
    # tower
    P(F, (470,135), (662,200), (662,398), (470,300))
    P(S, (662,200), (818,105), (822,300), (662,398))
    P(T, (470,135), (610,35), (818,105), (662,200))
    Q(F2, (525,132), (615,68), (762,118), (660,180)); Q(T, (548,135), (622,84), (740,122), (660,168))
    L(F2, (470,205), (662,272)); L(S2, (662,278), (822,185))               # ledge
    Q(S2, (690,185), (715,170), (715,215), (690,228)); Q(S2, (745,148), (772,132), (772,178), (745,192))
    Q(K, (748,275), (780,256), (780,335), (748,352))                       # tower door
    Q(S, (478,305), (662,400), (640,420), (470,330))                       # tower's shadow on the roof
    # stairs
    for i in range(4):
        x, y = 528 + i * 6, 488 - i * 30
        P(T if i % 2 == 0 else F2, (x,y), (x+75,y-48), (x+92,y-30), (x+18,y+18), edge=S)
    # windows on the sunny wall
    for x, y in ((185,405), (185,500), (605,590), (605,685)):
        Q(K, (x-22,y-22), (x+22,y-8), (x+22,y+35), (x-22,y+20)); L(T, (x-20,y+28), (x+20,y+42))
    for x, y in ((805,545), (905,465), (995,395), (810,645), (895,575), (990,505)):   # shaded wall
        Q(K, (x-16,y-6), (x+16,y-28), (x+16,y+22), (x-16,y+44))
    # gatehouse sticks out in front
    P(S, (530,420), (550,405), (550,720), (530,735))
    P(F, (240,315), (530,420), (530,735), (240,640))
    P(T, (220,290), (245,278), (550,385), (530,420), (222,305))
    Q(S, (245,318), (528,422), (528,448), (245,343))                       # shadow under the lip
    P(T, (292,665), (292,520), (325,462), (365,455), (420,490), (460,560), (462,735), (430,728), (292,665))   # arch stones
    P(K, (330,662), (330,525), (350,485), (375,478), (410,500), (438,565), (440,718))
    for x in (358, 388, 418): L(WOOD, (x,500+(x-358)//2), (x,668+(x-330)*.45))
    L(WOOD, (332,585), (438,622))
    L(T, (122,338), (238,380)); L(T, (532,488), (716,554))                 # sunlit top edges
    L(F2, (125,520), (236,565)); L(F2, (540,710), (716,780))               # dirt at the foot
    # stone blocks, parapet teeth, log ends, a flag, rubble and brush
    rng = random.Random(1)
    for x0, y0, m, cols, hi, lo in ((125,350,.36,(F2,T), 100, 225), (540,505,.36,(F2,T), 20, 170), (730,560,-.77,(S2,F2), 20, 300)):
        for i in range(34 if m < 0 else 16):
            u = rng.uniform(0, hi if m > 0 else 290); v = rng.uniform(20, 225)
            x, y = x0+u, y0+u*m+v; w = rng.choice((18,24,30))
            L(cols[0], (x,y), (x+w, y+w*m)); L(cols[1], (x,y-14), (x+w*.6, y-14+w*.6*m))
    for i in range(6):
        x, y = 128+i*98, 334+i*36
        if 215 < x < 540: continue
        P(F, (x,y-30), (x+45,y-14), (x+45,y+10), (x,y-6)); Q(T, (x,y-34), (x+45,y-18), (x+45,y-8), (x,y-24))
    for i in range(5):
        x, y = 735+i*68, 538-i*52
        P(S, (x,y-28), (x+34,y-54), (x+34,y-26), (x,y)); Q(F, (x,y-32), (x+34,y-58), (x+34,y-48), (x,y-22))
    for i in range(5):
        x, y = 250+i*58, 345+i*21
        P(WOOD, (x,y), (x+18,y+4), (x+18,y+22), (x,y+18)); L(K, (x+10,y+26), (x+24,y+48))
    L(K, (612,35), (612,-0)); P(S, (612,2), (690,18), (612,40))
    for x, y in ((95,545), (150,590), (245,660), (500,740), (640,800), (775,790), (900,700), (1040,530)):
        for i in range(3):
            a, b = x+rng.randint(-25,25), y+rng.randint(-8,20); r = rng.randint(12,22)
            P((178,142,104,255), (a,b+r*.5), (a+r*.4,b), (a+r*1.3,b+r*.2), (a+r*1.5,b+r*.8), (a+r*.3,b+r))
    for x, y in ((110,570), (215,645), (690,815), (1030,520)):
        for dx, h in ((-30,30), (-12,52), (6,60), (24,38), (40,26)):
            L((112,126,62,255), (x+dx*.4,y), (x+dx,y-h)); L((150,160,86,255), (x+dx*.4+8,y), (x+dx+8,y-h*.7))
    return im

if __name__ == '__main__':
    cat = json.load(open('data/src/terrain_catalog.json'))['terrain_types']
    t = next(t for t in cat if t['asset_file'] == 'westfort_normal_01.png')
    draw(round(t['footprint']['size_in']['w'] * 4096 / 48 / 6.4)).save('assets/terrain/westfort_normal_01.png')
