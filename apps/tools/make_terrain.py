"""Turns the purchased line art (assets/terrain/original/) into pixel art for the table.
Run:  python3 apps/tools/make_terrain.py
One art pixel = 6.4 map units, the same as the characters and the ground."""
import numpy as np, json, os, re
from PIL import Image, ImageDraw, ImageFilter
REPO=os.path.abspath(os.path.join(os.path.dirname(__file__),'..','..'))
GROUND=np.array([182,124,82.])
LINE=(112,54,38)      # the one dark colour for every edge
# dark -> light
ROCK=[(132,66,46),(152,76,48),(171,88,54),(188,102,60),(203,119,70),(217,138,84),(229,160,103),(240,185,128),(249,210,156)]
STONE=[(138,100,78),(146,108,84),(156,118,92),(168,130,102),(180,146,114),(194,162,128),(210,180,144),(224,197,160),(238,216,178)]
BAYER=np.array([[0,8,2,10],[12,4,14,6],[3,11,1,9],[15,7,13,5]])/16+1/32
def no_mummy(im):
    k=705/390
    pts=[(212,232),(232,252),(244,278),(268,296),(270,314),(248,322),(232,330),(212,322),(190,306),(178,296),(182,276),(196,258),(204,242)]
    d=ImageDraw.Draw(im); P=[(x*k,y*k) for x,y in pts]
    d.polygon(P,fill=(44,30,22,255)); d.line(P+[P[0]],fill=(20,12,8,255),width=5)
    for x,y,r in ((200,316,11),(226,322,13),(250,312,10),(188,302,8)):   # fallen stones in the doorway
        x,y,r=x*k,y*k,r*k
        d.polygon([(x-r,y),(x-r*.5,y-r*.7),(x+r*.6,y-r*.6),(x+r,y+r*.2),(x+r*.3,y+r*.6),(x-r*.6,y+r*.5)],fill=(170,140,104,255),outline=(20,12,8,255),width=4)
def tidy(m,least=3):
    """drop specks: keep only strokes of a few pixels or more"""
    seen=np.zeros_like(m); out=np.zeros_like(m); H,W=m.shape
    for y,x in zip(*np.nonzero(m)):
        if seen[y,x]: continue
        todo=[(y,x)]; seen[y,x]=True; got=[]
        while todo:
            cy,cx=todo.pop(); got.append((cy,cx))
            for dy in (-1,0,1):
                for dx in (-1,0,1):
                    Y,X=cy+dy,cx+dx
                    if 0<=Y<H and 0<=X<W and m[Y,X] and not seen[Y,X]: seen[Y,X]=True; todo.append((Y,X))
        if len(got)>=least:
            for p in got: out[p]=True
    return out
def rust_fade(rgb,solid,yy,b):
    """rust rises out of the ground and thins out toward the top"""
    H,W=solid.shape
    base=np.array([np.where(solid[:,x])[0].max() if solid[:,x].any() else H-1 for x in range(W)],float)
    base=np.convolve(np.pad(base,7,mode='edge'),np.ones(15)/15,'valid')
    top=np.where(solid.any(1))[0].min()
    up=np.clip((base[None,:]-yy)/max(1,base.max()-top),0,1)       # 0 at the foot, 1 at the top
    k=np.clip(1-up/0.8,0,1)**0.9
    k=np.floor(k*7+b)/7*0.85                                      # dithered steps
    lum=rgb@np.array([.299,.587,.114])
    rust=np.array((164,66,36.))*np.clip(lum/150,0.85,1.25)[...,None]
    return rgb*(1-k[...,None])+rust*k[...,None]
def convert(name,width,ramp,seed=1):
    im=Image.open(f'{REPO}/assets/terrain/original/{name}.png').convert('RGBA')
    if name=='hazard_obelisk_5': no_mummy(im)
    a=np.array(im).astype(float)
    lum=a[...,:3]@[.299,.587,.114]; al=a[...,3]/255
    # 1. beef up the ink lines before shrinking
    f=im.width/width
    ink=Image.fromarray((((lum<100)&(al>.42))*255).astype(np.uint8))
    small=width<100
    grow=max(3,int(f*0.3)|1); ink=ink.filter(ImageFilter.MaxFilter(grow))
    height=round(im.height*width/im.width)
    cover=np.array(ink.resize((width,height),Image.BOX))/255
    # 2. flat tone underneath the lines
    fill=(lum>=95)*al
    num=np.array(Image.fromarray(np.uint8(lum*fill)).resize((width,height),Image.BOX),float)
    den=np.array(Image.fromarray(np.uint8(255*fill)).resize((width,height),Image.BOX),float)/255
    tone=np.where(den>.02,num/np.maximum(den,.02),110)
    alpha=np.array(Image.fromarray(np.uint8(al*255)).resize((width,height),Image.BOX),float)/255
    solid=alpha>.62
    yy,xx=np.mgrid[0:height,0:width]
    lo,hi=np.percentile(tone[solid],[4,96])
    v=np.clip((tone-lo)/max(20,hi-lo),0,1)*3.8+1.5
    v+=(1-yy/height)*2.6 + (1-xx/width)*0.3 - 0.3          # sun upper left, paler going up
    b=BAYER[yy%4,xx%4]
    v=np.array(Image.fromarray(np.uint8(np.clip(v,0,8)*30)).filter(ImageFilter.MedianFilter(3)),float)/30
    idx=np.clip(np.floor(v)+((v-np.floor(v))>b),0,8).astype(int)
    rgb=np.array(ramp,float)[idx]
    if ramp is ROCK: rgb=rust_fade(rgb,solid,yy,b)
    line=tidy((cover>(.45 if small else .40))&(alpha>.3),5)
    rgb=np.where(line[...,None],np.array(LINE,float),rgb); solid=solid|line
    # silhouette outline
    g=np.zeros_like(solid); g[1:]|=solid[:-1]; g[:-1]|=solid[1:]; g[:,1:]|=solid[:,:-1]; g[:,:-1]|=solid[:,1:]
    edge=g&~solid&(alpha>.15); rgb[edge]=LINE; solid=solid|edge
    # 3. melt the bottom into the ground: ragged, grainy, tinted toward the dirt
    rows=np.where(solid.any(1))[0]; base=np.zeros(width); 
    for x in range(width):
        ys=np.where(solid[:,x])[0]; base[x]=ys.max() if len(ys) else rows.max()
    depth=max(3,round((rows.max()-rows.min())*(0.12 if small else 0.22)))
    rng=np.random.default_rng(seed)
    wob=np.convolve(rng.random(width+8)*depth*0.9,np.ones(5)/5,'same')[4:-4]
    t=np.clip((base[None,:]-wob[None,:]*0.5-yy)/depth,0,1)      # 0 at the foot, 1 higher up
    low=(yy>rows.min()+(rows.max()-rows.min())*0.45)
    t=np.where(low,t,1.0)
    keep=solid&((t>0.3)|((t>0.05)&(rng.random((height,width))<t*3)))
    mix=np.clip(np.floor((1-t)*5+b)/5,0,1)*0.92                 # dithered steps into the dirt
    rgb=rgb*(1-mix[...,None])+GROUND*mix[...,None]
    keep=tidy(keep,40)                                          # no loose bits floating off
    if name=='wildmountain_normal_11':                          # no hard line down its sunlit left side
        x0=np.where(keep.any(0))[0].min()
        dark=np.abs(rgb-(rgb*0+np.array(LINE,float))).sum(2)<60
        for y,x in zip(*np.nonzero(keep&dark)):
            if x<x0+5 and y>height*0.45:
                nxt=[c for c in range(x+1,min(width,x+12)) if keep[y,c] and not dark[y,c]]
                if nxt: rgb[y,x]=rgb[y,nxt[0]]
    out=np.zeros((height,width,4),np.uint8); out[keep,:3]=np.clip(rgb[keep],0,255); out[keep,3]=255
    return Image.fromarray(out)
if __name__=='__main__':
    for t in json.load(open(f'{REPO}/data/src/terrain_catalog.json'))['terrain_types']:
        m=re.match(r'(hazard_obelisk|wildmountain_normal)_(\d+)\.png',t['asset_file'])
        if m:
            px=round(t['footprint']['size_in']['w']*4096/48/6.4)
            convert(t['asset_file'][:-4],px,STONE if m[1]=='hazard_obelisk' else ROCK,int(m[2])).save(f"{REPO}/assets/terrain/{t['asset_file']}")
