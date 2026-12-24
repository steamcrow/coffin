"""Hand drawn trains, station, water towers and windmills (same colours as make_town.py).
Points are traced on 2x2 sheets of 600px cells.  Run by make_hybrid.py, which paints them."""
import json, math, random, sys
from PIL import Image, ImageDraw
sys.path.insert(0, 'apps/tools')
from make_town import *

SHEET = {'westtrains_normal_02': (10,20,1.5718), 'westtower_normal_01': (10,20,1.6914), 'westtower_normal_02': (610,20,1.3044),
         'westmill_normal_01': (10,620,1.9388), 'westmill_normal_02': (610,620,1.2179)}

SHADE, CORE = (44,20,14,70), (44,20,14,125)          # see-through drop shadow, same as the trains
IRON = [(188,166,142,255), (148,126,108,255), (116,96,84,255), (88,66,58,255), K]
TIN  = [(230,208,170,255), (198,174,138,255), (160,136,108,255), (124,100,80,255), (96,74,60,255)]
WD, WL = K, (178,142,104,255)        # beams: dark, with a sunny edge

class Rail(Pen):
    def __init__(self, name, width):
        ox, oy, k = SHEET[name]
        self.rng = random.Random(name)
        src = Image.open(f'assets/terrain/original/{name}.png')
        f = width / src.width
        self.im = Image.new('RGBA', (width, round(src.height * f)))
        self.d = ImageDraw.Draw(self.im)
        self.at = lambda p: [(round((x - ox) / k * f), round((y - oy) / k * f)) for x, y in p]
    def S(self, c, *p, edge=K): self.d.polygon(self.at(p), fill=c, outline=edge)      # plain shape
    def shade(self, col, *p): self.d.polygon(self.at(p), fill=col)
    def disc(self, col, x, y, rx, ry): self.d.ellipse(self.at([(x-rx,y-ry),(x+rx,y+ry)]), fill=col)
    def B(self, a, b, c=WD, hi=None):
        """a beam: one pixel of wood, with a lit pixel on its left when it matters"""
        (x0,y0), (x1,y1) = self.at([a, b])
        self.d.line([(x0,y0),(x1,y1)], fill=c, width=1)
        if hi: self.d.line([(x0-1,y0),(x1-1,y1)], fill=hi, width=1)
    def oval(self, c, x, y, rx, ry, edge=K): self.d.ellipse(self.at([(x-rx,y-ry),(x+rx,y+ry)]), fill=c, outline=edge)
    def wheel(self, x, y, r):
        self.oval(IRON[3], x, y, r*.8, r); self.oval(IRON[1], x, y, r*.35, r*.45, edge=IRON[1])

def westtrains_normal_02(g):
    g.S(CAST, (330,340), (505,275), (545,295), (390,365))
    g.S(BOARD[3], (65,150), (335,262), (335,345), (65,205))                      # porch shade
    for x in (105, 150, 195, 243): g.win(x, 195+(x-105)*.42, 22, 40, .42)
    g.P(WHITE[1], (335,235), (410,160), (493,180), (495,265), (340,330))           # gable end
    g.win(405,182, 22,32, -.15, BOARD[2]); g.win(462,215, 18,40, -.45, BOARD[2]); g.win(362,268, 18,40, -.45, BOARD[2])
    g.P(BOARD[2], (400,262), (445,240), (445,285), (402,305)); g.S(WHITE[0], (390,245), (450,220), (455,235), (395,262))
    g.P(BOARD[0], (398,305), (460,285), (505,318), (455,345))                      # loading ramp
    g.P(SLATE[1], (95,110), (170,35), (410,160), (335,235))                        # main roof
    for t in range(1,8):
        a = (95+t*30, 110+t*15.6); b = (170+t*30, 35+t*15.6); g.L(SLATE[2], a, b)
    g.S(SLATE[0], (95,110), (170,35), (176,40), (102,114), edge=SLATE[0])
    g.P(SLATE[0], (62,145), (100,118), (335,240), (300,268)); g.S(SLATE[3], (62,145), (300,268), (300,280), (62,156))
    for t in range(1,7): g.L(SLATE[2], (62+t*34, 145+t*17.6), (100+t*34, 118+t*17.6))
    g.L(K, (410,160), (335,235)); g.L(K, (410,160), (500,180))
    for x, y in ((68,158), (108,178), (150,200), (197,224), (245,248), (296,272)):
        g.B((x,y), (x,y+68), BOARD[0])
    g.B((65,195), (300,318), BOARD[1]); g.B((65,213), (300,336), BOARD[3])
    g.S(IRON[2], (212,42), (238,42), (238,88), (212,80)); g.S(IRON[0], (210,38), (240,38), (238,48), (212,48))

def tower(g, legs, rails, braces):
    for a, b in braces: g.B(a, b, WD)
    for a, b in legs: g.B(a, b, WD, WL)
    for a, b in rails: g.B(a, b, WL)

def westtower_normal_01(g):
    g.shade(SHADE, (62,515), (170,478), (285,478), (320,470), (355,495), (285,522), (170,560))
    g.disc(SHADE, 300,492, 60,34); g.disc(CORE, 295,494, 42,22)
    g.shade(CORE, (100,515), (175,492), (285,500), (260,522), (175,540))
    tower(g, [((102,230),(62,515)), ((172,245),(170,558)), ((245,230),(285,505))],
          [((85,385),(172,430)), ((172,430),(262,385)), ((95,365),(172,345)), ((172,345),(250,370))],
          [((100,245),(172,430)), ((170,250),(88,385)), ((175,250),(262,385)), ((243,245),(172,430)),
           ((88,385),(170,540)), ((172,430),(65,510)), ((172,430),(280,500)), ((262,385),(172,540))])
    g.S(BOARD[1], (95,105), (170,128), (242,105), (242,195), (170,212), (95,195))        # tank
    g.S(BOARD[0], (102,114), (130,123), (130,198), (102,190), edge=BOARD[0]); g.S(BOARD[2], (200,120), (236,110), (236,192), (200,203), edge=BOARD[2])
    for y in (140, 172): g.B((97,y), (170,y+20), IRON[3]); g.B((170,y+20), (240,y), IRON[3])
    g.S(TIN[1], (80,86), (175,38), (260,86), (228,115), (170,128), (115,115))
    g.S(TIN[0], (86,88), (175,40), (148,122), (115,112), edge=TIN[0]); g.S(TIN[3], (175,40), (254,88), (228,113), (206,118), edge=TIN[3])
    for x, y in ((115,113), (148,124), (206,119), (232,110)): g.B((175,40), (x,y), TIN[2])
    g.S(BOARD[2], (75,185), (170,215), (268,180), (268,205), (170,242), (75,210))        # walkway
    for x in range(85, 262, 22): g.B((x, 170+30*(1-abs(x-170)/100)), (x, 195+30*(1-abs(x-170)/100)), BOARD[0])
    g.B((75,165), (170,195), BOARD[0]); g.B((170,195), (268,160), BOARD[0])

def westtower_normal_02(g):
    g.shade(SHADE, (657,515), (755,480), (866,490), (898,488), (900,520), (866,545), (755,572))
    g.disc(SHADE, 850,498, 50,36); g.disc(CORE, 845,502, 36,23)
    g.shade(CORE, (690,515), (760,495), (866,515), (850,532), (760,552))
    tower(g, [((690,215),(655,515)), ((752,250),(755,570)), ((828,215),(866,528))],
          [((662,380),(755,430)), ((755,430),(856,385)), ((675,370),(765,335)), ((765,335),(848,375))],
          [((662,385),(755,565)), ((755,432),(657,512)), ((755,432),(862,522)), ((856,388),(755,565)),
           ((688,230),(755,330)), ((826,232),(765,330))])
    g.S(IRON[1], (692,210), (835,210), (815,245), (765,262), (715,245))                   # bowl
    g.S(BOARD[1], (680,105), (757,125), (836,105), (836,210), (757,232), (680,210))
    g.S(BOARD[0], (686,112), (715,120), (715,215), (686,206), edge=BOARD[0]); g.S(BOARD[2], (792,120), (830,110), (830,205), (792,220), edge=BOARD[2])
    for y in (145, 180): g.B((682,y), (757,y+20), IRON[3]); g.B((757,y+20), (834,y), IRON[3])
    g.S(TIN[1], (672,92), (690,66), (725,40), (760,30), (796,42), (828,68), (845,95), (757,128))
    g.S(TIN[0], (680,90), (725,42), (758,33), (740,118), edge=TIN[0])
    for y, w in ((55,42), (78,66), (100,82)): g.B((757-w,y), (757,y+16), TIN[3]); g.B((757,y+16), (757+w,y), TIN[3])
    g.B((668,188), (757,220), BOARD[0]); g.B((757,220), (850,186), BOARD[0])
    g.B((668,205), (757,238), IRON[3]); g.B((757,238), (850,203), IRON[3])
    for x in (668, 700, 757, 815, 850): g.B((x, 188+32*(1-abs(x-757)/95)), (x, 205+32*(1-abs(x-757)/95)), IRON[2])

def mill(g, cx, cy, rx, ry, tail, legs, rings, deck):
    for a, b in legs: g.B(a, b, WD, WL)
    for i in range(len(rings)-1):
        (l0,r0,y0), (l1,r1,y1) = rings[i], rings[i+1]
        g.B((l0,y0), (r1,y1), WD); g.B((r0,y0), (l1,y1), WD); g.B((l1,y1), (r1,y1), WL)
    g.S(BOARD[1], *deck)
    for i in range(12):                                                                   # sails
        a = math.tau * i / 12
        p = lambda t, s: (cx + math.cos(a+s)*rx*t, cy + math.sin(a+s)*ry*t)
        lit = math.cos(a + 2.36) > 0
        g.S(TIN[0] if lit else TIN[2], p(.35,-.08), p(1,-.17), p(1,.17), p(.35,.08), edge=LINE)
    g.B((cx,cy), (tail[0][0],cy+4), IRON[3])
    g.S(RED[1], *tail); g.oval(IRON[3], cx, cy, rx*.14, ry*.14)

LINE = (112, 54, 38, 255)

def westmill_normal_01(g):
    g.shade(SHADE, (233,1140), (300,1120), (400,1095), (415,1130), (346,1165), (292,1176))
    g.disc(SHADE, 420,1110, 68,32); g.disc(CORE, 418,1111, 46,21)
    g.shade(CORE, (262,1145), (330,1128), (390,1110), (400,1128), (320,1162))
    mill(g, 295,745, 90,108, [(388,722), (446,712), (434,750), (444,790), (386,776)],
         [((283,875),(233,1158)), ((297,875),(292,1166)), ((318,875),(346,1148))],
         [(270,326,945), (255,336,1055), (236,345,1145)], [(255,868), (298,858), (342,870), (298,886)])

def westmill_normal_02(g):
    g.shade(SHADE, (686,1115), (770,1095), (850,1075), (880,1115), (840,1145), (763,1178))
    g.disc(SHADE, 862,1095, 58,34); g.disc(CORE, 860,1097, 40,22)
    g.shade(CORE, (720,1125), (800,1105), (855,1095), (862,1115), (780,1158))
    mill(g, 757,728, 90,88, [(855,716), (908,704), (910,762), (855,750)],
         [((742,850),(686,1125)), ((757,852),(763,1155)), ((773,850),(840,1122))],
         [(728,786,915), (712,800,975), (702,815,1045), (690,830,1110)], [(697,836), (757,822), (820,836), (757,852)])

if __name__ == '__main__':
    cat = json.load(open('data/src/terrain_catalog.json'))
    for t in cat['terrain_types']:
        name = t['asset_file'][:-4]
        if name in SHEET:
            g = Rail(name, round(t['footprint']['size_in']['w'] * 4096 / 48 / 6.4))
            globals()[name](g)
            g.im.save('assets/terrain/' + t['asset_file'])
