"""Draws the wagons and barrels by hand, in the colours of Daniel's crate.
Shapes are traced over the art in assets/terrain/original/.
Run from the repo root, after make_buildings.py:  python3 apps/tools/make_wagons.py"""
import json, math
from PIL import Image, ImageDraw

K = (64, 32, 26, 255)                                           # edge: darkest obelisk brown
D, M, L, H = (78, 58, 24, 255), (112, 90, 42, 255), (152, 124, 64, 255), (188, 156, 84, 255)
W0, W1, W2 = (246, 232, 198, 255), (218, 196, 158, 255), (170, 142, 112, 255)   # canvas
SHADOW = (146, 94, 62, 255)

def draw(name, width):
    src = Image.open(f'assets/terrain/original/{name}.png')
    im = Image.new('RGBA', (width, round(src.height * width / src.width)))
    d = ImageDraw.Draw(im)
    k = width / 400
    T = lambda pts: [(round(x * k), round((y - 20) * k)) for x, y in pts]
    P = lambda c, *p, edge=K: d.polygon(T(p), fill=c, outline=edge)
    F = lambda c, *p: d.polygon(T(p), fill=c)
    Li = lambda c, *p: d.line(T(p), fill=c, width=1)
    def oval(c, x, y, rx, ry, edge=K):
        d.ellipse(T([(x - rx, y - ry), (x + rx, y + ry)]), fill=c, outline=edge)
    def wheel(x, y, rx, ry):
        oval(K, x, y, rx + 3, ry + 3); oval(L, x, y, rx - 2, ry - 2)
        oval(D, x, y, rx * .7, ry * .7, edge=D)
        for a in range(0, 360, 45):
            Li(H, (x, y), (x + rx * .72 * math.cos(math.radians(a)), y + ry * .72 * math.sin(math.radians(a))))
        oval(H, x, y, 7, 8)

    if name == 'westcaravan_normal_01':                          # plank wagon with a roof
        P(M, (28,108), (240,185), (240,222), (28,140))           # sunny side boards
        P(D, (240,185), (345,100), (345,195), (262,245), (240,240))
        P(L, (45,104), (80,40), (113,31), (345,100), (262,170), (240,185))   # roof
        F(H, (82,43), (112,35), (338,101), (322,104), (108,44))
        for a, b in (((66,70),(285,148)), ((54,90),(262,166))): Li(M, a, b)
        for x0, x1 in ((180,122), (240,185)): Li(K, (x0,66 if x0 == 180 else 83), (x1,140 if x1 == 122 else 165))
        Li(H, (30,120), (238,197)); Li(D, (30,132), (238,210))
        P(K, (252,170), (335,110), (335,190), (262,232))         # open back
        for x, y in ((302,118), (300,150), (250,168)):           # little kegs inside
            P(L, (x,y), (x+30,y-4), (x+32,y+34), (x+2,y+40)); Li(K, (x,y+12), (x+31,y+9)); Li(H, (x+4,y+3), (x+5,y+36))
        P(M, (245,232), (355,188), (388,205), (282,255)); Li(H, (262,234), (368,192))   # tail step
        P(D, (280,255), (282,285), (270,282), (268,250)); P(D, (380,212), (382,245), (370,240), (370,215))
        wheel(75, 185, 27, 38); wheel(207, 240, 26, 38)
    elif name == 'westcaravan_normal_02':                        # covered wagon
        wheel(128, 278, 30, 42)                                  # far side wheel
        P(D, (80,218), (215,245), (388,165), (370,205), (215,295), (140,295), (95,270))   # tub
        F(M, (82,222), (213,250), (208,285), (105,262))
        P(W1, (88,130), (110,110), (290,38), (335,40), (372,70), (380,165), (215,228), (207,150), (170,108), (125,100))
        F(W0, (125,100), (290,40), (325,42), (175,108)); F(W2, (350,52), (372,72), (380,165), (340,182), (352,100))
        P(W0, (87,215), (88,130), (125,100), (170,108), (207,150), (215,228))              # front hoop
        P(K, (101,212), (103,140), (130,112), (165,118), (193,155), (200,222))             # dark inside
        for x in (178, 232, 282):                                                          # ribs and ties
            Li(W2, (x,106-(x-178)*.45), (x+36,135-(x-178)*.4), (x+44,215-(x-178)*.45))
            oval(M, x+44, 185-(x-178)*.42, 6, 12)
        for x, y in ((132,202), (155,208), (180,198), (163,190), (190,214)): oval(H, x, y, 15, 9, edge=D)   # sacks
        P(L, (78,212), (95,203), (215,232), (213,250)); Li(H, (82,212), (212,242))         # front board
        P(M, (215,230), (390,162), (388,175), (215,247))
        wheel(212, 305, 32, 42); wheel(355, 250, 34, 45)
    elif name == 'westcaravan_normal_03':                        # house wagon
        P(M, (68,130), (218,160), (218,232), (68,205))           # sunny side
        P(D, (218,160), (320,95), (322,190), (218,232))
        for y in (155, 178): Li(D, (70,y), (216,y+28))
        for x in (110, 160): Li(D, (x,140), (x,222))
        P(W1, (60,128), (70,75), (115,40), (260,62), (320,90), (325,135), (312,100), (270,78), (232,90),
             (218,160), (185,140), (165,155), (135,138), (105,150), (85,130))              # torn canvas
        F(W0, (72,76), (115,43), (258,64), (228,88)); F(W2, (312,97), (322,100), (325,133), (314,120))
        Li(W2, (125,55), (120,120)); Li(W2, (190,62), (182,125))
        P(K, (253,100), (290,82), (292,205), (255,222)); P(L, (255,104), (275,95), (276,208), (257,216))    # door
        for i in range(3):                                       # steps
            y = 212 + i * 24
            P(L, (245+i*14,y), (298+i*14,y-14), (318+i*14,y+2), (264+i*14,y+18)); Li(H, (248+i*14,y), (298+i*14,y-13))
        wheel(115, 217, 34, 40)
    else:                                                        # barrels
        fat = name.endswith('02')
        x, top, bot, rx = (165, 80, 280, 100) if fat else (245, 70, 240, 82)
        body = [(x-rx*.78,top), (x-rx,top+70), (x-rx,bot-70), (x-rx*.74,bot), (x,bot+20),
                (x+rx*.74,bot), (x+rx,bot-70), (x+rx,top+70), (x+rx*.78,top)]
        P(M, *body)
        F(L, (x-rx*.74,top+10), (x-rx*.9,top+70), (x-rx*.9,bot-70), (x-rx*.66,bot-6), (x-rx*.2,bot+8), (x-rx*.2,top+20))
        F(H, (x-rx*.66,top+25), (x-rx*.72,bot-40), (x-rx*.5,bot-20), (x-rx*.46,top+28))
        F(D, (x+rx*.35,top+20), (x+rx*.9,top+10), (x+rx*.93,bot-70), (x+rx*.68,bot-6), (x+rx*.3,bot+8))
        for y in (top+45, bot-55):                               # iron hoops
            Li(K, (x-rx,y), (x-rx*.4,y+16), (x+rx*.4,y+16), (x+rx,y))
        oval(L, x, top, rx*.8, 30); oval(M, x, top+3, rx*.56, 18, edge=D)
    px = im.load(); W, Ht = im.size                              # shadow thrown to the lower right
    on = {(x, y) for y in range(Ht) for x in range(W) if px[x, y][3]}
    base = max(y for _, y in on); top = min(y for _, y in on)
    reach = max(3, W // 9)
    for x, y in on:
        if y < base - (base - top) * .45: continue
        for i in range(1, reach):
            X, Y = x + i, y + i // 2
            if X < W and Y < Ht and not px[X, Y][3] and ((X + Y) % 2 == 0 or i < reach * .7): px[X, Y] = SHADOW
    return im

if __name__ == '__main__':
    for t in json.load(open('data/src/terrain_catalog.json'))['terrain_types']:
        name = t['asset_file'][:-4]
        if name.startswith('westcaravan') or name in ('westdeco_normal_01', 'westdeco_normal_02'):
            draw(name, round(t['footprint']['size_in']['w'] * 4096 / 48 / 6.4)).save('assets/terrain/' + t['asset_file'])
