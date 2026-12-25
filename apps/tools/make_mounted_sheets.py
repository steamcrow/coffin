"""Turn a horse-rider art pack into the sheet shape the Game Simulator reads.

Run from the repo root:  python3 -I apps/tools/make_mounted_sheets.py <folder of unzipped packs>
Makes assets/sprites/<unit>_mounted.png (32 px boxes, 4 frames per row).
"""
import sys, os
from PIL import Image

W, N, E, S = 0, 2, 4, 6            # which row of the art pack faces which way
FACING = (E, W, S, N)              # the game wants: right, left, front, back

# pack name: (unit sheet name, close-fight frames, gun frames or None)
RIDERS = {
    'Sixgun_Bruja':     ('sixgun_bruja', 0, 0),
    'Glowhands':        ('glowhands', 0, 4),
    'Canyon_Jackal':    ('canyon_jackals', 0, 4),
    'Scrapjack_Looter': ('scrapjack_looters', 0, None),
    'Shine_Boss':       ('shine_boss', 0, 0),
    'Bootboomer':       ('blast_jack', 0, 0),      # Bootboomers were merged into Blast Jack
}

for pack, (unit, melee, gun) in RIDERS.items():
    folder = os.path.join(sys.argv[1], pack + '_mounted', pack + '_mounted')
    stand = Image.open(folder + '.png').convert('RGBA')
    fight = Image.open(folder + '_Combat.png').convert('RGBA')
    foot = Image.open(f'assets/sprites/{unit}.png').convert('RGBA')
    out = Image.new('RGBA', (4 * 32, (18 if gun is not None else 14) * 32))

    def put(sheet, source_row, first, to_row):
        for i in range(4):
            x, y = (first + i) * 32, source_row * 32
            out.paste(sheet.crop((x, y, x + 32, y + 32)), (i * 32, to_row * 32))

    for n, way in enumerate(FACING):
        put(stand, way, 0, n)                      # standing
        put(stand, way, 4, 4 + n)                  # walking
        put(fight, way, melee, 8 + n)              # close fight
        if gun is not None:
            put(fight, way, gun, 14 + n)           # shooting
    for n, way in enumerate((E, W)):               # falling down
        put(stand, way, 20, 12 + n)
        if pack != 'Sixgun_Bruja':                 # the rider is thrown off: draw them beside the horse
            for i in range(4):
                body = foot.crop((i * 16, (12 + n) * 16, i * 16 + 16, (13 + n) * 16))
                out.alpha_composite(body, (i * 32 + (0 if n == 0 else 16), (12 + n) * 32 + 16))
    out.save(f'assets/sprites/{unit}_mounted.png')
    print(unit + '_mounted.png', out.size)
