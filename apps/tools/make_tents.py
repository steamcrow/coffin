"""Draws the tents (assets/terrain/westcamps_*) and obelisks (hazard_obelisk_*).
The shapes were traced by hand from the art in assets/terrain/original/.
Run from the repo root:  python3 apps/tools/make_tents.py"""
import json, math
from PIL import Image, ImageDraw

LINE = (112, 54, 38)
K = (*LINE, 255)

class Dither:          # 4x4 pattern that softens the step between two shades
    rows = ((0, 8, 2, 10), (12, 4, 14, 6), (3, 11, 1, 9), (15, 7, 13, 5))
    def __getitem__(self, at): return self.rows[at[0]][at[1]] / 16 + 1 / 32
B4 = Dither()

C={'W':(240,224,190),'B':(218,196,158),'b':(192,168,132),'s':(160,134,104),'S':(128,102,80),
   'R':(196,96,62),'r':(152,66,46),'G':(108,126,66),'U':(100,126,146),'D':(64,32,26),
   'P':(150,104,70),'K':LINE,
   'L':(236,214,170),'M':(196,164,124),'N':(158,128,98)}   # obelisk: lit, shade, deep
def P_(s): return [tuple(map(int,p.split(','))) for p in s.split()]
def f(c,pts,edge='K'): return ('f',c,P_(pts),edge)
def l(c,pts): return ('l',c,P_(pts))
def stone(x,y,r=9,c='B'): return f(c,f'{x-r},{y} {x-r//2},{y-r*2//3} {x+r//2},{y-r*2//3} {x+r},{y} {x+r//2},{y+r//2} {x-r//2},{y+r//2}','N')
def ob(tip,a,b,c,y0,y1,d=None):
    """one shaft: tip, then left / front / right corners at the shoulder and at the foot"""
    return [f('L',f'{tip} {a} {y0} {y1} {b}','N'),f('M',f'{tip} {b} {y1} {d} {c}','N')]
def box(x0,x1,x2,yl,ym,yr,h):
    return [f('L',f'{x0},{yl} {x1},{ym} {x1},{ym+h} {x0},{yl+h}','N'),f('M',f'{x1},{ym} {x2},{yr} {x2},{yr+h} {x1},{ym+h}','N')]

# name: (left, top, width, height of the art it was traced on, shapes)
A={}
A['westcamps_normal_01']=(5,5,288,284,[
 f('b','100,92 62,160 38,215 120,252 105,200'), f('D','99,120 62,218 116,246'),
 f('B','100,92 140,97 192,78 215,120 272,210 220,235 120,252 105,200'), l('s','165,100 185,170 215,232'),
 l('P','78,42 102,100'), l('P','122,42 98,100'), l('P','173,18 197,82'), l('P','232,18 186,84')])
A['westcamps_normal_02']=(405,5,335,273,[
 f('s','485,88 422,192 575,248 540,170'), f('S','486,108 440,188 520,222'),
 f('B','485,88 522,93 632,45 668,95 712,188 692,192 676,182 656,204 632,206 612,230 592,222 572,248 540,170'), l('b','560,105 640,80 690,170'),
 l('P','482,80 578,250'), l('P','634,40 706,192'), l('P','515,48 480,92'), l('P','470,65 494,96'), l('P','618,18 646,52'), l('P','658,12 626,54')])
A['westcamps_normal_03']=(805,5,284,306,[
 f('b','985,50 1003,50 1058,228 1000,242 960,130'), l('r','980,95 1010,78'), l('r','982,112 1020,92'),
 f('B','926,52 944,55 1000,236 942,262 895,256 848,240 892,150'), f('D','894,176 872,244 898,254'),
 f('R','906,108 927,96 948,108 927,120','r'), f('R','926,224 952,204 978,224 952,244','K'), l('s','940,70 962,180 990,230'),
 l('K','918,20 937,56'), l('K','946,22 928,56'), l('K','984,14 996,50'), l('K','1006,16 992,50')])
A['westcamps_normal_04']=(1205,5,261,297,[
 f('B','1335,55 1355,55 1428,238 1398,266 1330,278 1240,240 1295,140'),
 f('R','1297,148 1390,143 1398,175 1286,172','r'), f('D','1362,178 1392,232 1396,266 1346,272'),
 l('W','1246,230 1262,250 1280,234 1298,256 1316,240 1336,262'), l('r','1250,222 1340,240'),
 l('K','1323,18 1354,62'), l('K','1364,18 1334,62'), l('K','1344,14 1344,56')])
A['westcamps_normal_05']=(5,405,330,331,[
 f('b','110,476 142,478 122,668 40,668 80,560'), l('G','90,525 135,528'), l('G','70,580 128,584'),
 f('B','178,465 226,465 262,570 295,678 250,688 82,690 130,560'), l('G','152,524 248,522'), l('G','122,580 262,576'), l('G','100,632 278,622'),
 f('D','172,608 134,684 216,684'), l('s','205,470 232,600 252,684'),
 l('K','106,440 130,480'), l('K','140,436 122,478'), l('K','176,414 200,466'), l('K','214,418 200,466'), l('K','224,424 196,466')])
A['westcamps_normal_06']=(405,405,333,314,[
 f('b','535,470 562,520 592,678 462,656 490,562 488,524'), f('U','489,554 566,560 568,578 488,574','K'),
 f('B','608,490 642,524 668,534 670,562 714,674 660,690 560,688 560,560 566,528'), f('U','563,560 669,560 672,578 564,582','K'),
 f('D','636,590 612,686 662,686'), l('s','600,590 590,682'), l('s','680,600 690,678'), l('s','510,590 505,656'),
 l('K','535,436 535,472'), l('K','526,448 536,470'), l('K','610,416 608,492'), l('K','630,428 606,490'), l('K','596,432 608,490')])
A['westcamps_normal_07']=(805,405,390,370,[
 f('B','1000,495 1032,495 1150,672 1092,712 990,728 884,694 950,570'),
 f('R','980,716 1092,690 1148,664 1151,678 1094,713 990,732','K'),
 f('R','998,492 1034,492 1064,546 1042,560 1022,548 992,568 956,548','K'),
 f('D','942,626 988,632 970,722 912,710'), f('b','942,606 1000,618 996,638 940,626'),
 l('r','1056,585 1062,625'), l('r','1045,600 1080,598'), f('R','1085,660 1100,650 1114,660 1100,670','r'),
 l('K','986,430 1016,494'), l('K','1016,416 1018,494'), l('K','1048,430 1022,494'), l('K','1000,422 1018,494'),
 f('P','858,646 874,646 874,678 860,676'), f('P','1020,718 1036,720 1032,748 1018,746'), f('P','1148,644 1162,646 1156,670 1144,668')])
A['hazard_obelisk_1']=(1205,405,168,153,
 box(1234,1286,1332,490,498,488,30)+
 ob('1282,406','1256,442','1288,444','1308,440','1254,488','1288,494','1314,486'))
A['hazard_obelisk_2']=(5,805,194,273,
 box(30,105,164,1014,1032,1014,20)+box(58,105,144,980,990,978,32)+box(52,105,150,960,972,960,16)+
 ob('97,810','72,845','104,850','123,844','68,964','106,974','133,962')+[l('N','90,880 98,905 88,930')])
A['hazard_obelisk_3']=(405,805,182,390,
 box(450,500,556,1140,1154,1136,26)+box(455,500,540,1110,1120,1108,26)+
 ob('495,813','476,842','499,845','516,838','464,1110','500,1120','526,1108')+[l('N','488,900 496,940 484,975')])
A['hazard_obelisk_4']=(805,805,390,331,
 box(843,905,962,1066,1080,1062,24)+box(862,905,946,1030,1042,1030,24)+ob('900,813','880,842','905,846','922,840','868,1034','906,1044','932,1032')+
 box(1048,1103,1146,1082,1096,1080,18)+box(1060,1103,1137,1046,1058,1044,24)+ob('1097,844','1078,873','1102,876','1117,870','1070,1048','1103,1058','1128,1048')+
 [l('N','895,920 902,950'),l('N','1090,940 1096,968')])
A['hazard_obelisk_5']=(1205,805,361,390,[
 f('L','1403,810 1378,846 1362,990 1398,996 1408,866','N'), f('M','1403,810 1408,866 1398,996 1412,975 1422,955 1416,935 1432,900 1420,880 1430,860','N'),
 f('M','1338,1012 1378,984 1414,975 1442,940 1450,1005 1466,1062 1522,1122 1470,1162 1345,1172 1232,1136 1298,1092 1328,1050','N'),
 f('L','1332,1012 1380,988 1394,1030 1352,1056','N'), f('L','1322,1056 1362,1050 1370,1096 1318,1094','N'), f('D','1384,1044 1420,1032 1452,1070 1456,1112 1376,1116'),
 f('L','1262,1118 1300,1096 1338,1108 1334,1138 1284,1146','N'), f('B','1334,1120 1386,1116 1394,1160 1340,1162','N'),
 f('M','1420,1118 1470,1108 1490,1140 1440,1158','N'), f('L','1438,1060 1464,1066 1478,1100 1452,1100','N'), stone(1250,1140,14), stone(1410,1150,16,'M'), stone(1505,1130,14,'M'),
 l('K','1400,900 1388,940 1396,985'), l('N','1376,880 1392,912')])

def draw(name,width):
    x0,y0,w,h,shapes=A[name]; k=(width-4)/w; H=round(h*k)+6
    T=lambda p: (round((p[0]-x0)*k)+2, round((p[1]-y0)*k)+2)
    im=Image.new('RGBA',(width,H)); d=ImageDraw.Draw(im)
    for s in shapes:
        pts=[T(p) for p in s[2]]
        if s[0]=='f': d.polygon(pts,fill=(*C[s[1]],255),outline=(*C[s[3]],255))
        else: d.line(pts,fill=(*C[s[1]],255),width=1)
    px=im.load(); on={(x,y) for y in range(H) for x in range(width) if px[x,y][3]}
    base=max(y for x,y in on)
    for x,y in on:                                       # grain low down, so it sits in the dirt
        if False and y>base-H*0.22 and (x+y)%2==0 and (x//2+y)%2==0:
            px[x,y]=(*[int(c*0.82+g*0.18) for c,g in zip(px[x,y][:3],(182,124,82))],255)
    edge={(x+dx,y+dy) for x,y in on for dx,dy in ((1,0),(-1,0),(0,1),(0,-1))}-on
    for x,y in (edge if 'obelisk' in name else ()):
        if 0<=x<width and 0<=y<H: px[x,y]=(*C['K'],255)
    for x,y in on:                                       # shadow lower right, sun upper left
        for dx,dy in ((2,1),(3,1)):
            X,Y=x+dx,y+dy
            if y>base-H*0.3 and X<width and Y<H and not px[X,Y][3]: px[X,Y]=(146,94,62,255)
    return im.crop(im.getbbox()) if False else im
CLOTH=[(246,232,198),(226,204,166),(204,178,142),(176,148,116),(146,118,94)]   # lit -> shade
def tone(u,x,y,ramp):
    """sun upper left: u = 0 on the left edge of a form, 1 on the right"""
    v=max(0,min(len(ramp)-1,(u-0.12)*len(ramp)*1.12+(B4[y%4,x%4]-0.5)*0.9))
    return ramp[int(round(v))]
def darker(c,u): 
    k=1.14 if u<0.3 else 1.0 if u<0.6 else 0.82 if u<0.82 else 0.66
    return tuple(min(255,int(v*k)) for v in c)
def shade(im):
    """round every cloth surface: light on the left, falling into shade on the right"""
    px=im.load(); W,H=im.size
    cloth={C[k] for k in 'BbsW'}; trim={C[k] for k in 'RrGU'}
    for y in range(H):
        x=0
        while x<W:
            if px[x,y][3] and (px[x,y][:3] in cloth|trim or px[x,y][:3]==C['S']):
                e=x
                while e+1<W and px[e+1,y][3] and px[e+1,y][:3] in cloth|trim|{C['S']}: e+=1
                n=e-x
                for i in range(x,e+1):
                    u=(i-x)/n if n else 0.4
                    c=px[i,y][:3]
                    px[i,y]=(*(darker(c,u) if c in trim else tone(u,i,y,CLOTH)),255)
                x=e+1
            else: x+=1
    return im
def double_tent(width=47,H=56):
    im=Image.new('RGBA',(width,H)); px=im.load()
    def put(x,y,c):
        if 0<=x<width and 0<=y<H: px[x,y]=(*c[:3],255)
    def body(cx,apex,eave,foot,rw,ew,fw,door):
        rows={}
        for y in range(apex,foot+1):
            if y<=eave: t=(y-apex)/(eave-apex); half=rw+(ew-rw)*math.sin(t*math.pi/2)**1.1     # domed cap
            else: t=(y-eave)/(foot-eave); half=ew-1+(fw-ew+1)*t**1.4                          # walls flare out
            rows[y]=half
        def span(y): return round(cx-rows[y]), round(cx+rows[y])
        curve=lambda u,d: round(d*(1-(2*u-1)**2))                                             # round things sag toward us
        for y in range(apex,foot+1):
            a,b=span(y)
            for x in range(a,b+1):
                u=(x-a)/max(1,b-a); yy=y+(curve(u,2) if y>eave-4 else 0)
                put(x,yy,tone(u,x,yy,CLOTH))
        a,b=span(eave)
        for x in range(a,b+1):
            u=(x-a)/max(1,b-a); y=eave+curve(u,3)
            for k,c in ((-1,K),(0,(112,140,162)),(1,(92,116,138)),(2,(78,96,116)),(3,K)): put(x,y+k,c if c==K else darker(c,u))
            if (x-a)%4 in (1,2): put(x,y+4,tone(min(1,u+.1),x,y,CLOTH)); put(x,y+5,K)      # scalloped valance
            else: put(x,y+4,K)
        for off,lean in ((-0.55,-2),(0.05,0),(0.6,2)):                                       # folds
            for y in range(eave+9,foot-1):
                t=(y-eave-9)/max(1,foot-eave-10); x=round(cx+off*rows[y]+lean*t)
                u=(off+1)/2; put(x,y+curve(u,2),darker(tone(u,x,y,CLOTH),0.9))
        for y in range(apex+3,eave-3):                                                       # roof seam
            put(round(cx-(y-apex)*0.18),y,darker(CLOTH[1],0.7))
        a,b=span(foot)
        for x in range(a,b+1):
            u=(x-a)/max(1,b-a)
            if (x*7)%5<2: put(x,foot+curve(u,2)+1,tone(u,x,foot,CLOTH))                       # ragged hem
        if door:
            dx,top=door
            for y in range(top,foot+3):
                half=round(1+4*(y-top)/(foot+2-top))
                for x in range(dx-half,dx+half+1): put(x,y,C['D'])
                put(dx-half-1,y,CLOTH[0]); put(dx-half-2,y,CLOTH[1]); put(dx+half+1,y,CLOTH[3]); put(dx-half-3,y,K) if y>top+4 else None
    def pole(x,y0,y1,tufts):
        for y in range(y0,y1+1): put(x,y,K)
        for dx,dy in tufts: put(x+dx,y0+dy,K)
    def ring():
        on={(x,y) for y in range(H) for x in range(width) if px[x,y][3]}
        for x,y in {(a+i,b+j) for a,b in on for i,j in ((1,0),(-1,0),(0,1),(0,-1))}-on: put(x,y,K)
    body(14,11,27,45,1.0,10,11.5,None); ring()
    pole(14,3,10,[(-1,2),(-2,1),(1,3),(2,2)])
    body(30,15,32,49,1.5,12,14,(32,37)); ring()
    pole(30,3,14,[(-1,3),(-2,2),(-3,1),(1,2),(2,1),(3,0)])
    # shadow, lower right
    on={(x,y) for y in range(H) for x in range(width) if px[x,y][3]}
    base=max(y for x,y in on)
    for x,y in on:
        for i,j in ((2,1),(3,1),(4,2)):
            if y>base-14 and (x+i,y+j) not in on: put(x+i,y+j,(146,94,62))
    return im

if __name__ == '__main__':
    for t in json.load(open('data/src/terrain_catalog.json'))['terrain_types']:
        name = t['asset_file'][:-4]
        if name not in A and name != 'westcamps_normal_06': continue
        width = round(t['footprint']['size_in']['w'] * 4096 / 48 / 6.4)
        if name == 'westcamps_normal_06': im = double_tent()
        elif name.startswith('westcamps'): im = shade(draw(name, width))
        else: im = draw(name, width)
        im.save('assets/terrain/' + t['asset_file'])
