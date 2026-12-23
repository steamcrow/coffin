# Unit sprites

The Game Simulator looks here for a picture named after the unit:
`Canyon Skeleton` → `canyon_skeleton.png`. No file means the old sprite is used.

Sheet format: 64 x 224 pixels, see-through background, 16 x 16 boxes, 4 frames per row.

| Rows | Action | Order inside the group |
|---|---|---|
| 1-4 | stand | right, left, front, back |
| 5-8 | walk | right, left, front, back |
| 9-12 | attack | right, left, front, back |
| 13-14 | fall down | right, left |

Some art here is from the "Creature Extended" pack by Electric Lemon Games (see `license.txt`).
It may only be shared as part of a game or app.

A unit uses the sheet named after it (Dust King = dust_king.png). Sonderbar Ghoul = sonderbar_ghoul.png. Bigger cells also work if the sheet is 4 cells wide and 14 tall (owlbear.png uses 24px cells).
