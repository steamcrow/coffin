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

Flyers can use a flight sheet instead: 4 frames wide and 8 rows (E, SE, S, SW, W, NW, N, NE),
like scareforce_rattlekite.png. The game draws flyers above everyone.

Some art here is from the "Creature Extended" pack by Electric Lemon Games (see `license.txt`).
It may only be shared as part of a game or app.

A unit uses the sheet named after it (Dust King = dust_king.png). Sonderbar Ghoul = sonderbar_ghoul.png. Bigger cells also work if the sheet is 4 cells wide and 14 tall (owlbear.png uses 24px cells). Lionvulture = lionvulture.png (Daniel's Vulture_Lion sheet, 32px cells).

## Which person each unit uses (Old Town - Citizens pack)
To swap one, replace the unit's PNG.

- **Monster Rangers:** Core Ranger = Ranger_GreyShirt (Daniel's own; attacks use ranger_greyshirt_fighting rows 17-20), Crow Ranger = Khali, Clocktalker Mechanic = Daniel's own sheet (attacks use combat rows 17-20), Relic Guardian = Reza, Conjure Guard = own art, Dark Librarian = Hana, Monster Medic = own art, Psychic Ranger = Julz, Yokai Ranger = Meza, Signal Ranger = same Ranger_GreyShirt sheet, Skull Ranger = own art, Cargo Tiger Porter = Cargo_Tiger_Porter (Daniel's own sheet), Brine Diver = own Brine_Diver sheet
- **Shine Riders:** Glowhands and Shard Runners = Daniel's own footman sheets (mounted riders are the `_mounted.png` files), Scrapjack Looters = Daniel's own footman sheet, Blast Jack = Serek, Thyr Whisperer = Khali, Canyon Jackals = Daniel's own footman sheet (18 rows: knife up close, gun when shooting), Sixgun Bruja = Vash, Shine Boss = Daniel's own footman sheet
- **Monsterology:** Squab = Squab (Daniel's own Squab sheet), Chemist Lackey = Lackey (Daniel's own Scientist_Lackey sheet), Devourer Adept = Khali, Plugugly = Plugugly (Daniel's own Plug_Ugly sheet), Scientist = Artun (Daniel's updated BladeHand sheet), Haxan = Haxan (Daniel's own Haxan sheet), Jäger = Daniel's own Jager sheet, House Elder = House Elder (Daniel's own Monsterologist_House_Elder sheet), Feast Bishop = Feast Bishop (Daniel's own Feast_Bishop sheet)
- **Liberty Corps:** Patriot Asset = Julz, Steam Constable = Daniel's Steam_Constable art, Field Technician = Nyro, Liberty Corps Detective = Janik, Warrant Officer = Hana, Marksman Contractor = Hark, Riot Harmonist = Vash, Liberty Corps Judge = Artun, Uncle Liberty = Daniel's Uncle_Liberty art
- **Crow Queen:** The Regent Black = Khali, The High Executioner = Daniel's own High_Executioner sheet, The High Huntsman = Grym, The Court Jester = Julz, The Dark Skald = Daniel's own Dark_Skald sheet, Ladies in Waiting = Daniel's own Lady_In_Waiting sheet (`ladies_in_waiting_carry.png` = holding a Demesne Marker)

## Poisonfolk

`poisonfolk_rabble.png` = black hat, blue bandana, knife (14 rows). `poisonfolk_soured.png` and `poisonfolk_stormed.png` = brown hat cowboy with gun (18 rows).
16 px boxes. To give one level its own look, replace its PNG.

## Monsters with their own art

`b_te_herdbeast.png` (Bête Herdbeast) is Daniel's Hul_Beast art.
`gulch_minotaur.png` is Daniel's Minotaur art.
`farbel_jingle.png` is Daniel's Krampus art. Farbel Jingle is not a unit yet; the picture will show once a unit with that name is added.

## Eaters of Thyr (borrowed art)

The `the_*.png` sheets are copies of other sheets, used until the Lodge has its own art.
Doctor = Field Technician, Singer = Riot Harmonist, Artist = Sixgun Bruja, Architect = Liberty Corps Detective,
Medium = Thyr Whisperer, Undertaker = House Elder, Ringer = Daniel's own the_ringer sheet, Pale One = Daniel's own the_pale_one sheet, Tall King = Daniel's own the_tall_king sheet.

## Brown hat Rangers

`ranger_brownhat.png` (male) and `ranger_brownhat_f.png` (female Meza) are picked at random for Monster Rangers,
except the Monster Medic, Conjure Guard, Skull Ranger, Cargo Tiger and Brine Diver. The female attack rows reuse her walk frames
until her combat art colors are fixed.
`feratu.png` is Daniel's Feratu_Core sheet.
`golem.png` is Daniel's Stone_Golem_Core sheet (the Golem before a type is picked).
`flesh_golem.png` is Daniel's Flesh_Golem_Core sheet.
`clay_golem.png` is Daniel's Clay_Golem_Core sheet.
`iron_golem.png` is Daniel's Iron_Golem_Core sheet.
`lamia.png` is the Snake art (borrowed for now).
`crag_thrallo.png` is Daniel's Monster_Hammer art (fall rows from the _Regular sheet).
`ridge_satyr.png` is Daniel's Satyr_Core sheet.

Klowna = Daniel's own `Klowna_Titan` sheet (32 px Titan boxes, 128 x 448).

goblin_archer.png = orc_archer.png from the Supporter Pack (Canyon Goblin "Goblin Archer" choice).

`plugugly_velocipede.png` is Daniel's Velociped_24 art: 24 px boxes (96 x 336), made from his 6-view strip.
It uses the right, left, front and back views. The knocked-down frames are the bike tipped over.

`owlbear.png` is Daniel's new Owlbear art. Rows 7 and 8 are swapped from his file so walking shows front, then back.

Iron Diplomat = Daniel's own iron_diplomat sheet.
