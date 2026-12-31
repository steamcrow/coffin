# Coffin Canyon point system

Version 3.5, 2026-12-23. This page is written by `apps/tools/point_calc.py`.
To change a price, edit `cc_point_formula.json`, then run the calculator again.

## How to price a unit

1. **Quality:** 18 points for each die.
2. **Defense:** 8 points for each point.
3. **Move:** 6 inches is free. Add 4 for each inch more. Take away 4 for each inch less.
4. **Range:** add the price for the weapon's range.
5. **Unit type:** add or take away the type price.
6. **Skills:** add the price of each ability and weapon word.
   These special card rules also cost points: salted_claim, trojan_tower, monster_bait, awakening_doctor, awakening_singer, awakening_artist, awakening_architect, awakening_medium, awakening_undertaker.
7. **Round up** to the next 5 points.

## Three rules

- A skill listed twice is paid for once.
- With two levels of one skill (Pierce and Brutal Pierce), pay only for the biggest.
- Once per game costs x0.55. Once per round costs x0.75. The tables below already include this.

## Example

Quality 4, Defense 2, Move 8, range 12, Hero, with Pierce:

72 + 16 + 8 + 8 + 18 + 12 = 134, rounded up to **135 points**.

## Range

| Range | Points |
|---|---|
| Melee only | 0 |
| 1 to 8 inches | 5 |
| 9 to 12 inches | 8 |
| 13 to 18 inches | 12 |
| 19 to 24 inches | 16 |
| 25 inches or more | 20 |

## Unit types

| Type | Points |
|---|---|
| Standard | 0 |
| Grunt | -10 |
| Rogue | 10 |
| Brute | 10 |
| Mystic | 8 |
| Shooter | 8 |
| Cavalry | 14 |
| Tank | 10 |
| Specialist | 5 |
| Elite | 12 |
| Leader | 22 |
| Hero | 18 |
| Vehicle | 8 |
| Device | 5 |
| Titan | 22 |

## Every skill

| Skill | Points | Limit |
|---|---|---|
| Acrobatic Leap | 8 |  |
| Aim | 6 |  |
| Ambush | 18 |  |
| Amphibious | 6 |  |
| Anchor | 10 |  |
| Armored | 14 |  |
| Assistant | 6 |  |
| Attention Of The Crown | 16 |  |
| Audio Blast | 12 |  |
| Audio Suppression | 12 |  |
| Authority | 14 |  |
| Awakening Architect | 16 |  |
| Awakening Artist | 8.8 |  |
| Awakening Doctor | 10 |  |
| Awakening Medium | 14 |  |
| Awakening Singer | 12 |  |
| Awakening Undertaker | 14 |  |
| Backlash | -8 |  |
| Backstab | 8 |  |
| Barely Controlled | -10 |  |
| Befriend | 12 |  |
| Befriend Any | 18 |  |
| Befriend Automat | 12 |  |
| Befriend Beast | 12 |  |
| Befriend Bloodless | 12 |  |
| Befriend Kaiju | 22 |  |
| Befriend Spirits | 12 |  |
| Berserk | -5 |  |
| Binding Rig | 14 |  |
| Bite The Bullet | 6.6 | once per game |
| Blast | 15 |  |
| Blinding | 12 |  |
| Blinkshift | 12.1 | once per game |
| Blood Feast | 15 |  |
| Blood In The Air | 8 |  |
| Blood Transfusion | 8 |  |
| Bloodless | 10 |  |
| Blotto_Burst | 15 |  |
| Boardwalk Blitzer | 6 |  |
| Brace | 4.5 | once per round |
| Brain Bloom | 12 |  |
| Breach | 6 |  |
| Brutal Blast | 22 |  |
| Brutal Blow | 10 |  |
| Brutal Fear | 18 |  |
| Brutal Impact | 18 |  |
| Brutal Pierce | 22 |  |
| Calamity Parade | 16.5 | once per game |
| Cargo Hold | 22 |  |
| Choking Dust | 8 |  |
| Climber | 6 |  |
| Collapse | 8 |  |
| Command Presence | 12 |  |
| Consecrated Ground | 35 |  |
| Consecration Engine | 20 |  |
| Corrode | 10 |  |
| Cowardice | 8 |  |
| Crash Landing | 10 |  |
| Create Hazard | 10 |  |
| Crown Of Unanswered Law | 12.1 | once per game |
| Cruel Jest | 12 |  |
| Crystal Feed | 8 |  |
| Cut And Run | 10 |  |
| Darting Attack | 10 |  |
| Dead Generals Will | 12 | once per round |
| Deadeye | 6.6 | once per game |
| Demolition | 14 |  |
| Deploy Demesne Marker | 14 |  |
| Desperate Push | 6 |  |
| Dirge Of The Fallen Empire | 15 |  |
| Disengage | 10 |  |
| Dodge | 7.5 | once per round |
| Doomshine Drunk | 18 |  |
| Down The Hatch | 18 |  |
| Dread | 18 |  |
| Dry Desperation | 4 |  |
| Dust Command | 7.5 | once per round |
| Executioner's Tithe | 16 |  |
| Extraction Priority | 12 |  |
| Fallout | -5 |  |
| Fast | 10 |  |
| Fear | 12 |  |
| Fearless | 14 |  |
| Field Patch Job | 12 |  |
| Filthy | 8 |  |
| First Strike | 12 |  |
| Flechette Drop | 20 |  |
| Flying | 22 |  |
| Forbidden Knowledge | 18 |  |
| Formulae Master | 18 |  |
| Fortuna Charms | 8.8 | once per game |
| Furious | 6 |  |
| Gas | 10 |  |
| Gas_Mask | 5 |  |
| Grapple | 10 |  |
| Great Working | 9.9 | once per game |
| Grit | 6.6 | once per game |
| Guard | 10 |  |
| Hardened | 8 |  |
| Haunt Candy | 7.7 | once per game |
| Haunted Engine | 10 |  |
| Haunted Wake | 10 |  |
| Heal | 20 |  |
| Hell Spray | 25 |  |
| Heroic Grit | 6.6 | once per game |
| Hex | 16 |  |
| Hierarchy Of Flesh | 18 |  |
| Hold It Together | 6 | once per round |
| Ignite | 8 |  |
| Ignores Cover | 14 |  |
| Immobile | -10 |  |
| Impact | 10 |  |
| Inspire | 18 |  |
| Interact | 5 |  |
| Intimidate | 6 | once per round |
| Iron Inevitability | 14 |  |
| Iron Shoes | 6 |  |
| Kaiju Calming Ritual | 13.75 | once per game |
| Kick The Machine | 10 |  |
| Klowna Spawn | -5 |  |
| Leaper | 12 |  |
| Lingering Hex | 20 |  |
| Load And Carry | 8 |  |
| Lockdown | 12 |  |
| Maddening Mimicry | 9.9 | once per game |
| Mark Target | 11 | once per game |
| Massive Blast | 40 |  |
| Melee | 0 |  |
| Mind Control | 28 |  |
| Mismanaged Asset | -10 |  |
| Mobile Cell Block | 22 |  |
| Mobile Cover | 12 |  |
| Mobile Dynamo | 18 |  |
| Monster Bait | 14 |  |
| Monster Tracker | 8 |  |
| Mounted | 10 |  |
| Mustard Exhalation | 18 |  |
| Not Yet | 12 | once per round |
| Panic Fire | 4.5 | once per round |
| Panic Wave | 10 |  |
| Pass Judgment | 12.1 | once per game |
| Petrify | 22 |  |
| Pierce | 12 |  |
| Pinning Shot | 8 |  |
| Press The Advantage | 8 |  |
| Pressure Sealed | 8 |  |
| Purge Thyr | 10 |  |
| Purification Ritual | 11 | once per game |
| Quake | 15 |  |
| Quick Draw | 8 |  |
| Radiomancer Jam | 13.5 | once per round |
| Rally | 9 | once per round |
| Random Movement | -8 |  |
| Ranged | 0 |  |
| Rapid Fire | 10 |  |
| Rattling Horde | 8 |  |
| Regeneration | 20 |  |
| Relentless | 8 |  |
| Relentless Sentence | 10 |  |
| Relic Bearer | 22 | once per game |
| Rending | 10 |  |
| Repair | 12 |  |
| Ritual | 12 |  |
| Ritual Comfort | 10 |  |
| Rolling Fog | 8.8 | once per game |
| Royal Tomb Ward | 9.9 | once per game |
| Ruinbound | 6 |  |
| Runner | 8 |  |
| Sacrificial Overload | 5.5 | once per game |
| Salted Claim | 10 |  |
| Savage Blast | 35 |  |
| Savage Fear | 25 |  |
| Savage Impact | 30 |  |
| Savage Pierce | 38 |  |
| Scout | 10 |  |
| Shatter | 10 |  |
| Shattering Chord | 12 |  |
| Shield Aura | 28 |  |
| Shield Wall | 8 |  |
| Signal Orders | 7.5 | once per round |
| Silence | 22 |  |
| Silent | 5 |  |
| Skittish | -5 |  |
| Slip Away | 10 |  |
| Smoke Screen | 8 |  |
| Sonderbar Injection | 12 |  |
| Sonic | 12 |  |
| Sonic Nullifier | 18 |  |
| Soul Siphon | 15 | once per round |
| Sovereign Presence | 13.75 | once per game |
| Spare Parts Drop | 5 |  |
| Stagger | 10 |  |
| Stampede | 8 |  |
| Steadfast | 8 |  |
| Steal | 10 |  |
| Stealth | 14 |  |
| Stoke The Boiler | 12 |  |
| Storm_Breathed | 5 |  |
| Strain | -8 |  |
| Sunder | 18 |  |
| Suppress | 7.5 | once per round |
| Suppression | 10 |  |
| Taint Ground | 12 |  |
| Take Cover | 6 | once per round |
| Terrain Mastery | 8 |  |
| Terrifying Presence | 16 |  |
| Terror | 20 |  |
| The Queen's Law | 0 |  |
| The Queen's Mark | 15 | once per round |
| Third Eye Vision | 14 |  |
| Thrown 6" | 3 |  |
| Thyr Beacon | 18 |  |
| Thyr Boiler | 9.9 | once per game |
| Thyr Devourer | 8.25 | once per game |
| Thyr Frenzy | 11 | once per game |
| Thyr Guardian | 12 |  |
| Thyr Lure | 6 |  |
| Thyr Mutation | 8.25 | once per game |
| Thyr Overload | -5 |  |
| Thyr Possession | 9.9 | once per game |
| Thyr Regeneration | 11 | once per game |
| Thyr Sated | 5.5 | once per game |
| Thyr Spawn | 11 | once per game |
| Thyr Titan Emergence | 19.25 | once per game |
| Thyrburn | 15 |  |
| Tomb Curse | 12 |  |
| Tough | 15 |  |
| Tougher | 25 |  |
| Trojan Tower | 10 |  |
| Twin Maw | 12 |  |
| Two Heads | -5 |  |
| Under Fire | 14 |  |
| Universal Terror | 20 |  |
| Unleashed Power | 12.1 | once per game |
| Unnerving | 12 |  |
| Unquestioned Rule | 20 |  |
| Unshakable | 18 |  |
| Unstable | -6 |  |
| Unstable Footing | 10 |  |
| Unyielding | 10 |  |
| Veiled Whispers | 12 |  |
| Vengeful | 12 |  |
| Venom | 10 |  |
| Vitagood Brew | 6.6 | once per game |
| Walking Writ Of Law | 20 |  |
| Water Lurker | 5 |  |
| Wild Magic | 22 |  |
| Wild Magic Table | 12.1 | once per game |
| Wild Ricochet | 16 |  |
| Witch-Stitched | 12 |  |
| Witchstitched | 12 |  |
| Yokai Knowledge | 16 |  |

## Upgrades

An upgrade should cost what it adds: the skill price, plus the stat price for any stat it changes.

## Not covered

Shopkeepers (type Vendor) are not bought with points.

## Unit cards compared with this system

| Unit | Faction | Card now | This system |
|---|---|---|---|
| The Regent Black | The Crow Queen | 215 | 215 |
| Halloween Golem | The Crow Queen | 115 | 115 |
| The Black Bailiff | The Crow Queen | 245 | 245 |
| The High Executioner | The Crow Queen | 170 | 170 |
| The High Huntsman | The Crow Queen | 130 | 130 |
| The Court Jester | The Crow Queen | 140 | 140 |
| The Dark Skald | The Crow Queen | 145 | 145 |
| Ladies in Waiting | The Crow Queen | 70 | 70 |
| The Doctor | Eaters of Thyr | 115 | 115 |
| The Singer | Eaters of Thyr | 110 | 110 |
| The Artist | Eaters of Thyr | 115 | 115 |
| The Architect | Eaters of Thyr | 125 | 125 |
| The Medium | Eaters of Thyr | 100 | 100 |
| The Undertaker | Eaters of Thyr | 100 | 100 |
| The Ringer | Eaters of Thyr | 250 | 250 |
| The Pale One | Eaters of Thyr | 260 | 260 |
| The Tall King | Eaters of Thyr | 280 | 280 |
| Patriot Asset | Liberty Corps | 45 | 45 |
| Steam Constable | Liberty Corps | 120 | 120 |
| Field Technician | Liberty Corps | 105 | 105 |
| Liberty Corps Detective | Liberty Corps | 145 | 145 |
| Warrant Officer | Liberty Corps | 190 | 190 |
| Marksman Contractor | Liberty Corps | 170 | 170 |
| Riot Harmonist | Liberty Corps | 160 | 160 |
| Liberty Corps Judge | Liberty Corps | 195 | 195 |
| Black Mariah | Liberty Corps | 195 | 195 |
| Classified Asset: Troll-Howitzer | Liberty Corps | 280 | 280 |
| Uncle Liberty | Liberty Corps | 250 | 250 |
| Poisonfolk Rabble | Poisonfolk | 25 | 25 |
| Poisonfolk Soured | Poisonfolk | 65 | 65 |
| Poisonfolk Stormed | Poisonfolk | 110 | 110 |
| Blotto Burster | Poisonfolk | 85 | 85 |
| Core Ranger | Monster Rangers | 35 | 35 |
| Cargo Tiger Porter | Monster Rangers | 55 | 55 |
| Crow Ranger | Monster Rangers | 95 | 95 |
| Clocktalker Mechanic | Monster Rangers | 110 | 110 |
| Relic Guardian | Monster Rangers | 150 | 150 |
| Conjure Guard | Monster Rangers | 145 | 145 |
| Dark Librarian | Monster Rangers | 125 | 125 |
| Monster Medic | Monster Rangers | 115 | 115 |
| Psychic Ranger | Monster Rangers | 150 | 150 |
| Yokai Ranger | Monster Rangers | 130 | 130 |
| Scareforce Rattlekite | Monster Rangers | 165 | 165 |
| Doom Mime | Monster Rangers | 170 | 170 |
| Brine Diver | Monster Rangers | 180 | 180 |
| Signal Ranger | Monster Rangers | 185 | 185 |
| Skull Ranger | Monster Rangers | 170 | 170 |
| Iron Diplomat | Monsterology | 270 | 270 |
| Squab | Monsterology | 15 | 15 |
| Chemist Lackey | Monsterology | 85 | 85 |
| Devourer Adept | Monsterology | 85 | 85 |
| Plugugly | Monsterology | 155 | 155 |
| Scientist | Monsterology | 115 | 115 |
| Haxan | Monsterology | 150 | 150 |
| Jäger | Monsterology | 175 | 175 |
| Plugugly Velocipede | Monsterology | 200 | 200 |
| House Elder | Monsterology | 115 | 115 |
| Feast Bishop | Monsterology | 110 | 110 |
| Canyon Goblin | Monsters | 15 | 15 |
| Jackalope | Monsters | 140 | 140 |
| Canyon Harpy | Monsters | 130 | 130 |
| Ridge Satyr | Monsters | 105 | 105 |
| Canyon Skeleton | Monsters | 70 | 70 |
| Dog Spider | Monsters | 120 | 120 |
| Feratu | Monsters | 155 | 155 |
| Golem | Monsters | 120 | 120 |
| Halloween Golem | Monsters | 115 | 115 |
| Crag Thrallo | Monsters | 135 | 135 |
| Gulch Minotaur | Monsters | 135 | 135 |
| Patchwork Wonder | Monsters | 165 | 165 |
| Owlbear | Monsters | 145 | 145 |
| Chimera | Monsters | 185 | 185 |
| Dust King | Monsters | 190 | 190 |
| Kelpie | Monsters | 160 | 160 |
| Lionvulture | Monsters | 150 | 150 |
| Valley Centaur | Monsters | 150 | 150 |
| Lamia | Monsters | 140 | 140 |
| Medusa | Monsters | 175 | 175 |
| Bête Herdbeast | Monsters | 200 | 200 |
| Klowna | Monsters | 270 | 270 |
| Canyon Haunt | Monsters | 90 | 90 |
| Wailing Haunt | Monsters | 140 | 140 |
| Glowhands | Shine Riders | 105 | 105 |
| Shard Runners | Shine Riders | 125 | 125 |
| Scrapjack Looters | Shine Riders | 120 | 120 |
| Ash Slingers | Shine Riders | 135 | 135 |
| Blast Jack | Shine Riders | 160 | 160 |
| Wagon Gat Gunner | Shine Riders | 120 | 120 |
| Thyr Whisperer | Shine Riders | 145 | 145 |
| Canyon Jackals | Shine Riders | 120 | 120 |
| Sixgun Bruja | Shine Riders | 185 | 185 |
| Shine Boss | Shine Riders | 180 | 180 |
| Rattle Cart | Shine Riders | 180 | 180 |
