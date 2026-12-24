"""Buildings drawn by hand: flat colours, sun from the upper left, shadow to the lower right.
Points are traced on an enlarged sheet of the originals (see SHEET below).
Run from the repo root, after make_buildings.py:  python3 apps/tools/make_town.py"""
import json, math, random
from PIL import Image, ImageDraw

K    = (64, 32, 26, 255)
CAST = (146, 94, 62, 255)
# each material: top, sunny wall, sunny detail, shaded wall, deep shade
ADOBE = [(246,218,170,255), (224,178,128,255), (198,148,104,255), (146,92,66,255), (112,68,50,255)]
WHITE = [(248,232,200,255), (226,204,166,255), (194,166,132,255), (146,112,90,255), (110,80,66,255)]
BOARD = [(214,172,112,255), (186,142,90,255), (156,114,72,255), (118,80,52,255), (88,56,38,255)]
RED   = [(196,110,72,255), (166,84,56,255), (140,68,46,255), (112,54,38,255), (86,40,30,255)]
SLATE = [(178,164,142,255), (150,136,118,255), (124,110,96,255), (100,86,76,255), (76,62,56,255)]
STRAW = [(206,166,98,255), (174,134,76,255), (146,108,62,255), (116,84,48,255), (90,62,36,255)]
GREEN = [(150,160,86,255), (112,126,62,255)]

# SHEET: each original sits on a 1200x900 cell at (20,30), scaled by k; points are read at 1/1.321
CELL = {'westfort_normal_04': (0, 2.972), 'westfort_normal_07': (1, 1.995), 'westchurch_normal_03': (2, 2.464),
        'westbuild_normal_02': (3, 2.993), 'westbuild_normal_07': (4, 3.195), 'westbuild_normal_12': (5, 3.812)}

WALLS = [ADOBE, WHITE, BOARD, STRAW]

def slope(p):
    e = [(b[0]-a[0], b[1]-a[1]) for a, b in zip(p, p[1:] + p[:1]) if abs(b[1]-a[1]) < abs(b[0]-a[0]) * 1.2]
    xx = sum(x*x for x, _ in e)
    return sum(x*y for x, y in e) / xx if xx else 0

def thin(pts):
    area = abs(sum(a[0]*b[1] - b[0]*a[1] for a, b in zip(pts, pts[1:] + pts[:1]))) / 2
    round_ = sum(math.dist(a, b) for a, b in zip(pts, pts[1:] + pts[:1]))
    return area < 2 * round_ or area < 24

def relight(c, p):
    m = slope(list(p))
    for mat in WALLS:
        if c in mat[1:]:
            i = mat.index(c)
            if m > .2 and i >= 3: return mat[i-2]
            if m < -.2 and i <= 2: return mat[i+2]
    return c

def rough(pts, rng):
    out = []
    for a, b in zip(pts, pts[1:] + pts[:1]):
        out.append(a)
        n = int(math.dist(a, b) // 7)
        for i in range(1, n+1):
            t = i / (n+1)
            j = rng.choice((0, 0, 0, 1, -1))
            x, y = a[0] + (b[0]-a[0])*t, a[1] + (b[1]-a[1])*t
            if abs(b[0]-a[0]) > abs(b[1]-a[1]): y += j
            else: x += j
            out.append((round(x), round(y)))
    return out

def wear(g, c, pts, m):
    """loose stones, chips and cracks, laid along the slope of the surface"""
    mark = light = None
    for mat in WALLS:
        if c == mat[1]: mark, light = mat[2], mat[0]
        elif c == mat[3]: mark, light = mat[4], mat[2]
        elif c == mat[0]: mark, light = mat[2], None
    for roof in (RED, SLATE, STRAW):
        if mark is None and c in roof[:3]: mark, light = roof[roof.index(c)+1], None
    if mark is None or thin(pts): return
    mask = Image.new('1', g.im.size); ImageDraw.Draw(mask).polygon(pts, fill=1, outline=0); inside = mask.load()
    W, H = g.im.size
    spots = [(x, y) for y in range(1, H-2) for x in range(1, W-4) if inside[x, y]]
    if not spots: return
    px = g.im.load()
    def dot(x, y, col):
        if 0 <= x < W and 0 <= y < H and inside[x, y] and px[x, y] == c: px[x, y] = col
    for _ in range(len(spots) // 22):
        x, y = g.rng.choice(spots); n = g.rng.choice((2, 2, 3, 4))
        for i in range(n):
            yy = y + round(i * m)
            dot(x+i, yy, mark)
            if light and n > 2: dot(x+i, yy-1, light)
        if n == 4: dot(x, y+1+round(0*m), mark)
    for _ in range(len(spots) // 160):
        x, y = g.rng.choice(spots)
        for i in range(g.rng.randint(3, 7)):
            dot(x, y+i, K); x += g.rng.choice((0, 0, 1, -1))

def ground_clutter(g):
    """pebbles and dry tufts along the foot of the building"""
    im = g.im; px = im.load(); W, H = im.size
    foot = []
    for x in range(W):
        ys = [y for y in range(H) if px[x, y][3] and px[x, y] != CAST]
        if ys: foot.append((x, max(ys)))
    for x, y in foot:
        r = g.rng.random()
        if r < .07:
            x2, y2 = x + g.rng.randint(-2, 2), y + g.rng.randint(1, 4)
            for dx, dy, c in ((0,0,(178,142,104,255)), (1,0,(150,118,88,255)), (0,1,K), (1,1,K)):
                if 0 <= x2+dx < W and 0 <= y2+dy < H: px[x2+dx, y2+dy] = c
        elif r < .12:
            for dx, h in ((-2,2), (-1,3), (0,4), (1,2), (2,3)):
                for i in range(h):
                    xx, yy = x+dx+(i//2 if dx > 0 else -(i//3)), y+2-i
                    if 0 <= xx < W and 0 <= yy < H: px[xx, yy] = GREEN[i < h-1]

class Pen:
    def __init__(self, name, width):
        self.rng = random.Random(name)
        i, k = CELL[name]
        src = Image.open(f'assets/terrain/original/{name}.png')
        f = width / src.width
        self.im = Image.new('RGBA', (width, round(src.height * f)))
        self.d = ImageDraw.Draw(self.im)
        ox, oy = (i % 2) * 1200 + 20, (i // 2) * 900 + 30
        self.at = lambda p: [(round((x * 1.745 - ox) / k * f), round((y * 1.745 - oy) / k * f)) for x, y in p]
    def P(self, c, *p, edge=K, keep=False):
        """one surface. Sun is on the left: walls falling to the right are lit, walls rising are shaded.
        Edges get a hand-drawn wobble, and walls and roofs get wear."""
        if not keep and not thin(self.at(p)): c = relight(c, p)
        pts = rough(self.at(p), self.rng)
        self.d.polygon(pts, fill=c, outline=edge)
        if not keep: wear(self, c, pts, slope(p))
    def Q(self, c, *p): self.d.polygon(self.at(p), fill=c)
    def L(self, c, *p):
        self.d.line(self.at(p), fill=relight(c, p), width=1)
    def keg(self, x, y, w, h):
        self.P(BOARD[1], (x,y+6), (x+w*.3,y), (x+w*.7,y), (x+w,y+6), (x+w,y+h-4), (x+w*.6,y+h), (x+w*.2,y+h-3), (x,y+h-8), keep=True)
        self.L(K, (x,y+h*.4), (x+w,y+h*.4)); self.d.line(self.at([(x+w*.25,y+8), (x+w*.25,y+h-10)]), fill=BOARD[0])
    def win(self, x, y, w, h, slope, frame=None):
        """window or door; slope is how much the wall drops per unit to the right"""
        d = w * slope
        if frame: self.Q(frame, (x-3,y-3), (x+w+3,y+d-3), (x+w+3,y+h+d+3), (x-3,y+h+3))
        self.Q(K, (x,y), (x+w,y+d), (x+w,y+h+d), (x,y+h))

def westfort_normal_04(g):
    T, F, F2, S, S2 = ADOBE
    g.Q(CAST, (470,372), (625,270), (668,292), (490,392))
    g.P(F, (90,118), (472,267), (472,378), (400,345), (90,262))
    g.P(S, (472,267), (625,188), (625,295), (472,378))
    g.P(T, (85,118), (255,32), (630,185), (472,267))
    g.P(F2, (130,120), (254,62), (575,192), (460,248), edge=F2)
    g.Q(T, (142,121), (254,70), (562,193), (458,240))
    g.L(F2, (95,128), (470,276))
    for t in range(1, 6): g.L(S, (255+t*62, 32+t*25), (255+t*62, 48+t*25))
    g.P(K, (182,280), (182,215), (200,203), (225,208), (242,230), (244,300))
    g.P(K, (360,345), (362,275), (375,260), (388,262), (398,280), (398,355))
    for x, y in ((150,172), (312,238), (418,272)): g.win(x, y, 14, 36, .35)
    for x, y in ((510,282), (575,250)): g.win(x, y, 13, 34, -.5)
    merlons(g, (90,118), (255,34), 6, F, T); merlons(g, (255,34), (625,183), 9, F2, T)
    merlons(g, (90,120), (470,266), 9, F, T); merlons(g, (472,266), (622,190), 4, S, F)
    vigas(g, (100,160), (468,310), 9)
    for x, y in ((55,215), (85,235), (110,232), (130,250), (75,252)):
        g.P(GREEN[1], (x,y), (x+22,y-20), (x+44,y-4), (x+34,y+18), (x+8,y+20)); g.Q(GREEN[0], (x+6,y-4), (x+22,y-16), (x+34,y-6), (x+18,y+4))

def merlons(g, a, b, n, col, top):
    for i in range(n):
        x = a[0] + (b[0]-a[0])*(i+.2)/n; y = a[1] + (b[1]-a[1])*(i+.2)/n
        x2 = a[0] + (b[0]-a[0])*(i+.65)/n; y2 = a[1] + (b[1]-a[1])*(i+.65)/n
        g.P(col, (x,y-13), (x2,y2-13), (x2,y2), (x,y), keep=True)
        g.Q(top, (x,y-15), (x2,y2-15), (x2,y2-11), (x,y-11))

def vigas(g, a, b, n):
    """log ends poking out of an adobe wall"""
    for i in range(n):
        x = a[0] + (b[0]-a[0])*(i+.5)/n; y = a[1] + (b[1]-a[1])*(i+.5)/n
        g.P(BOARD[1], (x,y), (x+8,y+2), (x+8,y+9), (x,y+7), keep=True)
        g.L(K, (x+5,y+10), (x+12,y+20))

def westfort_normal_07(g):
    T, F, F2, S, S2 = ADOBE
    def wall(a, b, h, lit=True):
        g.P(F if lit else S, a, b, (b[0], b[1]+h), (a[0], a[1]+h))
        g.P(T, (a[0],a[1]-9), (b[0],b[1]-9), b, a)
    g.Q(CAST, (1315,300), (1335,215), (1395,330), (1330,362))
    # back walls
    wall((748,245), (925,180), 60)
    wall((1010,162), (1062,142), 118); wall((1062,142), (1090,160), 120, False)
    # small tower
    g.P(F, (918,168), (965,180), (965,318), (918,290)); g.P(S, (965,180), (1012,170), (1015,292), (965,318))
    g.P(F2, (918,240), (965,256), (1012,240), (1012,250), (965,268), (918,250), edge=F2)
    g.P(RED[1], (915,165), (962,98), (965,180)); g.P(RED[3], (962,98), (1015,165), (965,180))
    g.win(932,190, 13,34, .3); g.win(984,190, 13,34, -.2); g.win(975,268, 17,42, -.4, F2)
    # big tower
    g.P(F, (1084,108), (1148,124), (1148,285), (1084,260)); g.P(S, (1148,124), (1205,108), (1215,270), (1148,285))
    g.P(RED[1], (1080,110), (1150,35), (1150,128)); g.P(RED[3], (1150,35), (1218,104), (1150,128))
    g.L(RED[0], (1148,40), (1090,108))
    g.win(1102,188, 14,36, .3, F2); g.win(1170,150, 13,30, -.3)
    g.P(BOARD[2], (1108,268), (1148,280), (1185,268), (1183,310), (1148,320), (1110,308))
    for x in (1122, 1136, 1160, 1172): g.L(BOARD[4], (x,278), (x,312))
    # right wing
    wall((1175,210), (1232,238), 110); wall((1232,224), (1320,246), 112)
    g.P(F, (1238,262), (1290,272), (1293,365), (1250,355)); g.P(T, (1236,252), (1290,240), (1322,250), (1290,272))
    g.P(S, (1290,272), (1322,255), (1335,345), (1293,365))
    g.P(K, (1197,305), (1198,268), (1208,258), (1218,268), (1218,315))
    # left wing and front wall
    wall((748,244), (842,205), 90)
    wall((752,245), (866,295), 85)
    wall((866,310), (1012,370), 90)
    g.P(F, (1012,352), (1062,345), (1066,458), (1015,462)); g.P(T, (1008,345), (1052,336), (1064,345), (1015,356))
    for x, y in ((788,283), (888,330), (972,372)): g.win(x, y, 13, 30, .4)
    g.P(K, (1036,452), (1037,432), (1046,426), (1054,434), (1054,450))
    merlons(g, (752,245), (866,295), 3, F, T); merlons(g, (866,310), (1012,370), 4, F, T)
    merlons(g, (748,236), (842,197), 3, F2, T); merlons(g, (748,236), (925,172), 5, F2, T)
    merlons(g, (1175,202), (1232,230), 2, F, T); merlons(g, (1232,216), (1320,238), 3, F, T)
    vigas(g, (870,345), (1005,400), 4); vigas(g, (755,268), (860,315), 3)
    for x, y in ((1040,330), (940,330), (800,270)): g.P(SLATE[1], (x,y+40), (x+10,y+32), (x+22,y+36), (x+26,y+46), (x+4,y+50))
    g.keg(1150,330, 26,34); g.keg(1180,340, 22,28); g.keg(1090,296, 22,28)
    g.L(K, (962,70), (962,45)); g.P(RED[1], (962,45), (992,52), (962,62), keep=True)
    g.L(K, (1150,35), (1150,8)); g.P(RED[1], (1150,8), (1186,16), (1150,27), keep=True)
    for a, b in (((760,300),(850,340)), ((880,370),(990,420)), ((1020,400),(1060,390))): g.L(F2, a, b)
    for a, b in (((775,330),(830,355)), ((900,395),(960,422))): g.L(F2, a, b)

def westchurch_normal_03(g):
    T, F, F2, S, S2 = WHITE
    g.Q(CAST, (325,890), (330,830), (355,825), (362,872))
    # chapel
    g.P(BOARD[2], (155,780), (210,840), (210,968), (158,950))
    for y in range(805, 945, 22): g.L(BOARD[4], (158,y), (208,y+25))
    g.P(S, (210,840), (330,785), (325,915), (210,968))
    g.P(STRAW[0], (150,780), (280,715), (335,812), (212,878))
    g.P(STRAW[3], (212,878), (335,812), (335,828), (212,894), (150,796), (150,780))
    for a, b in (((172,790),(228,868)), ((225,745),(285,838))): g.L(STRAW[1], a, b)
    g.P(K, (262,928), (265,890), (278,862), (292,868), (298,892), (298,918))
    g.P(F2, (262,935), (298,918), (320,926), (285,948))
    # round tower
    g.P(F, (72,712), (158,712), (160,960), (140,975), (72,945))
    g.Q(F2, (112,716), (135,716), (138,968), (112,962)); g.Q(S, (135,714), (157,714), (159,958), (138,972))
    g.P(T, (50,935), (72,925), (72,945), (140,975), (162,955), (170,968), (140,992), (52,955))
    for y in (785, 862): g.P(T, (70,y), (115,y+14), (162,y), (162,y+9), (115,y+24), (70,y+9))
    for x, y in ((82,738), (108,746), (143,738)): g.win(x, y, 11, 34, 0)
    g.P(STRAW[1], (72,712), (78,692), (115,678), (152,692), (158,712), (115,728))
    g.Q(STRAW[0], (80,708), (86,694), (112,682), (108,720))
    g.P(K, (112,546), (124,546), (122,680), (112,680)); g.P(K, (85,573), (92,564), (153,590), (146,600))
    g.L(F2, (115,552), (115,672))

def westbuild_normal_02(g):
    T, F, F2, S, S2 = BOARD
    g.Q(CAST, (1135,890), (1100,860), (1160,858), (1145,885))
    g.P(S, (755,655), (858,668), (870,935), (755,880))                          # side wall
    for y in range(690, 885, 26): g.L(S2, (758,y), (866,y+38))
    g.P(T, (760,655), (962,580), (1075,578), (858,668))                         # roof
    g.P(F, (858,668), (1075,578), (1080,845), (870,935))                        # front
    for y in range(700, 900, 30): g.L(F2, (872,y), (1072,y-85))
    g.P(T, (855,660), (1080,568), (1082,580), (858,676))
    g.P(RED[1], (905,662), (1065,598), (1065,628), (906,692)); g.P(RED[0], (940,712), (1052,665), (1052,718), (942,762))
    for x in range(920, 1045, 16): g.L(T, (x, 684-(x-920)*.4), (x+6, 678-(x-920)*.4))
    for x in range(955, 1040, 14): g.L(K, (x, 724-(x-955)*.4), (x+5, 738-(x-955)*.4))
    g.P(K, (900,848), (1070,780), (1074,840), (900,915))                        # porch shade
    for x, y in ((945,850), (1025,815)): g.Q(S, (x,y), (x+30,y-12), (x+30,y+38), (x,y+50))
    g.P(T, (872,890), (1070,812), (1135,838), (932,930))                        # deck
    g.P(SLATE[1], (870,815), (1070,725), (1135,765), (935,855)); g.Q(SLATE[0], (885,815), (1068,735), (1095,750), (905,832))
    g.P(SLATE[3], (935,855), (1135,765), (1135,778), (935,868))
    for x, y, h in ((930,862,70), (1055,812,70), (1122,780,62)): g.P(T, (x,y), (x+9,y-4), (x+9,y+h-4), (x,y+h))
    g.win(785,700, 20,48, .28, F2); g.win(823,714, 17,48, .28, F2)
    g.P(F2, (782,800), (850,828), (850,850), (782,822)); g.win(800,830, 27,70, .35, F2)

def westbuild_normal_07(g):
    T, F, F2, S, S2 = WHITE
    g.Q(CAST, (545,1620), (585,1540), (600,1560), (575,1625))
    g.P(S, (215,1215), (350,1265), (362,1360), (215,1300))                      # upper walls
    g.P(S, (212,1215), (275,1125), (350,1265))                                  # gable
    g.P(F, (350,1265), (518,1180), (525,1285), (362,1360))
    g.P(SLATE[0], (275,1125), (470,1082), (520,1160), (522,1185), (350,1265))
    g.P(SLATE[3], (205,1210), (275,1118), (355,1262), (340,1268), (275,1138), (215,1225))
    for t in (1, 2): g.L(SLATE[1], (275+t*65,1125-t*14), (350+t*60,1265-t*30))
    for x, y, s in ((237,1228,.35), (295,1248,.35)): g.win(x, y, 26, 48, s, F2)
    for x, y in ((390,1285), (466,1248)): g.win(x, y, 30, 52, -.45, F2)
    # ground floor in the porch shade
    g.P(S2, (215,1350), (362,1420), (362,1505), (215,1470))
    g.P(S, (362,1420), (525,1340), (530,1440), (362,1505))
    for x, y, s in ((235,1375,.4), (390,1430,-.45), (490,1350,-.45)): g.win(x, y, 30, 75 if x == 390 else 52, s)
    # porch deck, roof and posts
    g.P(F2, (150,1450), (215,1420), (362,1505), (530,1425), (590,1420), (350,1540))
    g.P(SLATE[1], (145,1330), (215,1300), (362,1360), (350,1385))
    g.P(SLATE[1], (145,1330), (350,1385), (350,1400), (145,1345))
    g.P(SLATE[0], (145,1330), (215,1305), (362,1362), (525,1285), (590,1305), (362,1388), edge=K)
    g.P(SLATE[0], (145,1330), (215,1305), (362,1362), (350,1385))
    g.P(SLATE[3], (145,1332), (350,1385), (590,1305), (590,1320), (350,1402), (145,1346))
    for x, y in ((215,1322), (285,1342), (420,1345), (500,1318)): g.L(SLATE[2], (x,y), (x+55,y+28))
    for x, y, h in ((158,1345,105), (275,1378,115), (345,1400,135), (478,1358,118), (575,1322,108)):
        g.P(T, (x,y), (x+10,y), (x+10,y+h), (x,y+h))
    g.P(T, (215,1505), (240,1490), (285,1515), (258,1530)); g.P(T, (440,1530), (505,1500), (520,1512), (455,1545))

def westbuild_normal_12(g):
    T, F, F2, S, S2 = WHITE
    base = g.at
    g.at = lambda p: base([(x + 10, y + 48) for x, y in p])
    g.Q(CAST, (980,1420), (1090,1335), (1165,1350), (1050,1430))
    g.P(S, (940,1105), (1095,1150), (1098,1380), (945,1462))                    # side wall
    for y in range(1140, 1380, 34): g.L(S2, (946,y+55), (1094,y-22))
    g.P(T, (855,1062), (930,1050), (1095,1148), (940,1105))                     # roof
    g.P(F, (762,1030), (770,1020), (945,1090), (945,1465), (762,1395))          # tall false front
    g.P(T, (758,1032), (775,1015), (855,1045), (875,1040), (950,1085), (940,1108), (765,1050))
    for y in range(1070, 1260, 32): g.L(F2, (768,y), (940,y+62))
    for t in range(12):
        x = 778 + t*13; g.L(K, (x, 1046+t*5), (x+4, 1056+t*5))
    for t in range(4): g.win(786+t*36, 1108+t*13, 22, 42, .38)
    g.P(S2, (710,1280), (930,1360), (930,1455), (710,1370), keep=True)                     # porch shade
    g.win(800,1335, 34,70, .38, S); g.win(862,1358, 28,66, .38, S)
    g.P(F2, (700,1375), (770,1355), (945,1435), (890,1470))                     # deck
    g.P(RED[0], (700,1200), (765,1180), (945,1265), (890,1300))                 # awning
    g.P(RED[2], (700,1200), (890,1300), (890,1330), (700,1228))
    g.P(RED[3], (890,1300), (945,1265), (945,1285), (890,1330))
    for x, y, h in ((712,1232,135), (762,1260,135), (828,1295,130), (884,1328,135)):
        g.P(T, (x,y), (x+10,y+4), (x+10,y+h+4), (x,y+h))
    g.P(T, (755,1420), (775,1405), (840,1430), (820,1448))
    for x, y in ((960,1340), (1040,1300), (1062,1180)): g.win(x, y, 16, 36, -.5, S2)
    g.win(1002,1310, 20, 62, -.5)

if __name__ == '__main__':
    for t in json.load(open('data/src/terrain_catalog.json'))['terrain_types']:
        name = t['asset_file'][:-4]
        if name in CELL:
            g = Pen(name, round(t['footprint']['size_in']['w'] * 4096 / 48 / 6.4))
            globals()[name](g)
            ground_clutter(g)
            g.im.save('assets/terrain/' + t['asset_file'])
