"""Makes the scatter pictures in assets/sprites/scatter/.
  * recolors Daniel's art in scatter/original/ to match the canyon ground
  * draws a few extra pieces from the little text maps below
  * builds the saguaro terrain pieces (assets/terrain/westcacti_*) from cactus_tall
Run from the repo root:  python3 apps/tools/make_scatter.py"""
import glob, os
from PIL import Image

OUT = 'assets/sprites/scatter'

GREEN = {'#2f6141': '#434b30', '#4a7044': '#5d6238', '#50793e': '#6f7440', '#61a33b': '#98984f'}
SAND  = {'#a6974d': '#8a5636', '#b1a661': '#9c6440', '#c1b773': '#d3a474', '#c1b170': '#d3a474',
         '#d0c782': '#e0b888', '#b7b482': '#cfa878', '#c1c182': '#dcb688'}
STONE = {'#676155': '#6e4d3a', '#7c7364': '#8f6b52', '#8e8e85': '#ab876a', '#b7a397': '#c9a284'}
# extra changes for single pictures
ONLY = {
    'sign':  {'#2f6141': '#5f3626', '#7c7050': '#8a5a38', '#676155': '#5f3626', '#a6974d': '#b47c4e'},
    'bones': {'#a6974d': '#a67c58', '#b1a661': '#b99068', '#c1b773': '#cfae84', '#c1b170': '#cfae84'},
}

def rgb(h): return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))

def recolor(path):
    name = os.path.basename(path)[:-4]
    table = {rgb(a): rgb(b) for a, b in {**GREEN, **SAND, **STONE, **ONLY.get(name, {})}.items()}
    im = Image.open(path).convert('RGBA')
    px = im.load()
    for y in range(im.height):
        for x in range(im.width):
            r, g, b, a = px[x, y]
            if a: px[x, y] = (*table.get((r, g, b), (r, g, b)), a)
    im.save(f'{OUT}/{name}.png')

INK = {'.': None, 'd': '#5f3626', 'm': '#8a5a38', 'l': '#b47c4e', 't': '#c99c66', 's': '#9c6440',
       'g': '#434b30', 'h': '#6f7440', 'i': '#98984f', 'w': '#ede1cc', 'c': '#cfae84', 'k': '#3a2418',
       'r': '#6e4d3a', 'o': '#8f6b52', 'p': '#ab876a'}

NEW = {
 'tumbleweed': """
....mlm.m.....
..m.l.mlmlm...
.mlmlmm.l.mm..
.l.mm.lmmlml..
mmlmlml.ml.mm.
.m.lm.mmlmm.l.
.lmmlml.ml.ml.
..m.mlmmlmmm..
..ml.ml.ml.m..
...mmlmmmlm...
.sssssssssss..
...sssssss....""",
 'skull': """
.cc..........cc.
.wcc........ccw.
..wwc......cww..
...wwcwwwwcww...
....wwwwwwww....
....wkkwwkkw....
....wkkwwkkc....
.....wwwwwc.....
......wwwc......
......wkkc......
.....sswwss.....
....ssssssss....""",
 'dead_bush': """
..d.......d...
..dm..d..md...
...dm.d.md..d.
.d..dmdmd..dm.
.dm..dmd..dm..
..dmmdmdmmd...
....ddmmd.....
..dd..md..dd..
....dddmddd...
.......md.....
.....ssddss...
....ssssssss..""",
 'agave': """
.......i.......
.......h.......
..i....h....i..
..hh..ihg..hh..
...hh.ihg.hh...
i...hhihghg...i
hh..ghihghg..hh
.ghhghihghghhg.
...gghhhgggg...
..ssgggggggss..
....sssssss....""",
 'boulders': """
......pp..........
....pppoo.........
...ppooooor.......
..pooooorrr..pp...
..oooorrrrr.pooo..
.ooorrrrrrrpooorr.
.orrrrrrrrroorrrr.
..rrrrrrrrsrrrrr..
.sssssssssssssss..
....sssssssssss...""",
 'wheel': """
.....dmmmd.....
...dml.l.lmd...
..dm..lml..md..
..m.l..l..l.m..
.dl..llmll..ld.
.dlllmmkmmllld.
.dl..llmll..ld.
..sssssssssss..
.sssssssssssss.
....sssssss....""",
}

def draw(name, text):
    rows = text.strip('\n').split('\n')
    w = max(len(r) for r in rows)
    im = Image.new('RGBA', (32, 32))
    x0, y0 = (32 - w) // 2, 30 - len(rows)
    for y, row in enumerate(rows):
        for x, ch in enumerate(row):
            if INK[ch]: im.putpixel((x0 + x, y0 + y), (*rgb(INK[ch]), 255))
    im.save(f'{OUT}/{name}.png')

def saguaros():
    """The four cactus pieces on maps: same frame size as before, pixel art inside."""
    art = Image.open(f'{OUT}/cactus_tall.png')
    art = art.crop(art.getbbox())
    art = art.resize((art.width * 5, art.height * 5), Image.NEAREST)
    for n in range(1, 5):
        frame = Image.new('RGBA', (153, 176))
        piece = art.transpose(Image.FLIP_LEFT_RIGHT) if n % 2 == 0 else art
        frame.alpha_composite(piece, (76 - piece.width // 2, 165 - piece.height))
        frame.save(f'assets/terrain/westcacti_normal_0{n}.png')

if __name__ == '__main__':
    for path in sorted(glob.glob(f'{OUT}/original/*.png')):
        recolor(path)
    for name, text in NEW.items():
        draw(name, text)
    saguaros()
    print(len(glob.glob(f'{OUT}/*.png')), 'scatter pictures made')
