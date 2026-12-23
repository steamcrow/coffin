#!/usr/bin/env python3
"""Coffin Canyon point calculator.

Reads ONE price list: data/src/cc_point_formula.json
Writes ONE guide:     data/src/POINT_SYSTEM.md
It never changes a unit card.

Run from anywhere:  python3 apps/tools/point_calc.py
"""
import glob, json, math, os, re

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))


def load(path):
    with open(os.path.join(ROOT, path), encoding="utf-8") as f:
        return json.load(f)


F = load("data/src/cc_point_formula.json")


def key(name):
    """Make 'Brutal Pierce', 'brutal_pierce' and 'BrutalPierce' match."""
    k = re.sub(r"[^a-z0-9]", "", str(name).lower())
    return "thrown6" if k == "thrown6in" else k


PRICES = {}
for table in ("abilities", "weapon_properties"):
    for name, value in F[table].items():
        if not name.startswith("_"):
            PRICES[key(name)] = value
PER_GAME = {key(x) for x in F["once_per_game"]}
PER_ROUND = {key(x) for x in F["once_per_round"]}
TYPES = {key(k): v for k, v in F["type_modifiers"].items()}
FAMILIES = [[key(x) for x in fam] for fam in F["one_level_only"]]


def skill_price(k):
    value = PRICES[k]
    if k in PER_GAME:
        value *= F["frequency_discounts"]["once_per_game"]
    elif k in PER_ROUND:
        value *= F["frequency_discounts"]["once_per_round"]
    return value


def names(items):
    return [i if isinstance(i, str) else i.get("id") or i.get("name", "") for i in items or []]


def price_unit(unit):
    """Return (points, list of problems)."""
    base = F["base_stats"]
    problems = []
    total = unit.get("quality", 0) * base["quality_multiplier"]
    total += unit.get("defense", 0) * base["defense_per_point"]
    total += (unit.get("move", base["move_baseline"]) - base["move_baseline"]) * base["move_per_inch"]
    # A card with several weapon choices pays for the longest reach and each weapon word once.
    profiles = unit.get("weapon_profiles", [])
    reach = max([unit.get("range") or 0] + [w.get("range") or 0 for w in profiles])
    if reach:
        total += next(r["cost"] for r in F["range_costs"] if reach <= r["max"])
    kind = key(unit.get("type", "standard"))
    if kind in TYPES:
        total += TYPES[kind]
    else:
        problems.append("unit type " + str(unit.get("type")))
    # A set, so the same skill listed twice is only paid for once.
    skills = {key(n) for n in names(unit.get("abilities")) + names(unit.get("weapon_properties")) if n}
    for w in profiles:
        skills |= {key(n) for n in names(w.get("weapon_properties"))}
    # Gear that comes with the card (cost 0) does not charge for its skills.
    for gear in unit.get("standard_equipment", []):
        if gear.get("cost") == 0:
            skills -= {key(n) for n in gear.get("grants_abilities", [])}
    # Some special card rules cost points too (listed in the price file).
    paid = {key(x) for x in F["priced_special_mechanics"]}
    skills |= {key(n) for n in unit.get("special_mechanics", {}) if key(n) in paid}
    for family in FAMILIES:
        owned = [k for k in family if k in skills]
        if len(owned) > 1:
            skills -= set(owned)
            skills.add(max(owned, key=lambda k: PRICES[k]))
    for k in sorted(skills):
        if k in PRICES:
            total += skill_price(k)
        else:
            problems.append("skill " + k)
    step = F["rounding"]["increment"]
    return max(step, math.ceil(total / step - 1e-9) * step), problems


def all_skill_names():
    """Every skill named in the rules or on a faction card."""
    found = {}

    def walk(node):
        if isinstance(node, dict):
            for field in ("abilities", "weapon_properties", "grants_abilities", "grants_weapon_properties", "properties"):
                if isinstance(node.get(field), list):
                    for n in names(node[field]):
                        if n:
                            found.setdefault(key(n), n)
            for v in node.values():
                walk(v)
        elif isinstance(node, list):
            for v in node:
                walk(v)

    for path in glob.glob(os.path.join(ROOT, "data/factions/faction-*.json")):
        walk(load(path))
    for path in glob.glob(os.path.join(ROOT, "data/src/9*ability*.json")):
        table = load(path)["abilities"]
        pairs = table.items() if isinstance(table, dict) else [(x.get("id") or x.get("name"), x) for x in table]
        for name, _ in pairs:
            found.setdefault(key(name), name)
    for name, v in load("data/src/100_weapon_properties.json").items():
        if isinstance(v, dict):
            found.setdefault(key(name), name)
    return found


def table(title, rows, head):
    out = ["", "## " + title, "", "| " + " | ".join(head) + " |", "|" + "---|" * len(head)]
    return out + ["| " + " | ".join(str(c) for c in r) + " |" for r in rows]


def number(x):
    return int(x) if float(x).is_integer() else round(x, 2)


def guide(report):
    base, disc = F["base_stats"], F["frequency_discounts"]
    step = F["rounding"]["increment"]
    out = [
        "# Coffin Canyon point system",
        "",
        "Version %s, %s. This page is written by `apps/tools/point_calc.py`." % (F["_version"], F["_last_updated"]),
        "To change a price, edit `cc_point_formula.json`, then run the calculator again.",
        "",
        "## How to price a unit",
        "",
        "1. **Quality:** %s points for each die." % base["quality_multiplier"],
        "2. **Defense:** %s points for each point." % base["defense_per_point"],
        "3. **Move:** %s inches is free. Add %s for each inch more. Take away %s for each inch less."
        % (base["move_baseline"], base["move_per_inch"], base["move_per_inch"]),
        "4. **Range:** add the price for the weapon's range.",
        "5. **Unit type:** add or take away the type price.",
        "6. **Skills:** add the price of each ability and weapon word.",
        "   These special card rules also cost points: %s." % ", ".join(F["priced_special_mechanics"]),
        "7. **Round up** to the next %s points." % step,
        "",
        "## Three rules",
        "",
        "- A skill listed twice is paid for once.",
        "- With two levels of one skill (Pierce and Brutal Pierce), pay only for the biggest.",
        "- Once per game costs x%s. Once per round costs x%s. The tables below already include this."
        % (disc["once_per_game"], disc["once_per_round"]),
        "",
        "## Example",
        "",
        "Quality 4, Defense 2, Move 8, range 12, Hero, with Pierce:",
    ]
    example = {"quality": 4, "defense": 2, "move": 8, "range": 12, "type": "hero", "abilities": ["pierce"]}
    reach = next(r["cost"] for r in F["range_costs"] if 12 <= r["max"])
    parts = [4 * base["quality_multiplier"], 2 * base["defense_per_point"],
             (8 - base["move_baseline"]) * base["move_per_inch"], reach, TYPES["hero"], PRICES["pierce"]]
    out += ["", "%s = %s, rounded up to **%s points**." % (" + ".join(map(str, parts)), sum(parts), price_unit(example)[0])]
    bands, low = [], 1
    for r in F["range_costs"]:
        bands.append(("%s inches or more" % low if r["max"] > 100 else "%s to %s inches" % (low, r["max"]), r["cost"]))
        low = r["max"] + 1
    out += table("Range", [("Melee only", 0)] + bands, ["Range", "Points"])
    out += table("Unit types", [(k.title(), v) for k, v in F["type_modifiers"].items() if not k.startswith("_")], ["Type", "Points"])
    rows = []
    for name in {**F["abilities"], **F["weapon_properties"]}:
        if name.startswith("_"):
            continue
        k = key(name)
        how = "once per game" if k in PER_GAME else "once per round" if k in PER_ROUND else ""
        rows.append((name.title().replace("'S", "'s"), number(skill_price(k)), how))
    out += table("Every skill", sorted(rows), ["Skill", "Points", "Limit"])
    out += [
        "",
        "## Upgrades",
        "",
        "An upgrade should cost what it adds: the skill price, plus the stat price for any stat it changes.",
        "",
        "## Not covered",
        "",
        "Shopkeepers (type Vendor) are not bought with points.",
    ]
    out += table("Unit cards compared with this system", report, ["Unit", "Faction", "Card now", "This system"])
    return "\n".join(out) + "\n"


def main():
    report, problems = [], []
    for path in sorted(glob.glob(os.path.join(ROOT, "data/factions/faction-*.json"))):
        data = load(path)
        for unit in data["units"]:
            if key(unit.get("type")) == "vendor":
                continue
            points, bad = price_unit(unit)
            problems += ["%s: %s" % (unit["name"], b) for b in bad]
            report.append((unit["name"], data.get("faction", ""), unit.get("cost"), points))
    missing = sorted(n for k, n in all_skill_names().items() if k not in PRICES)
    print("skills with no price:", len(missing), missing)
    print("unit problems:", len(problems), problems)
    print("units:", len(report), "card matches system:", sum(r[2] == r[3] for r in report),
          "higher:", sum(r[3] > r[2] for r in report), "lower:", sum(r[3] < r[2] for r in report))
    with open(os.path.join(ROOT, "data/src/POINT_SYSTEM.md"), "w", encoding="utf-8") as f:
        f.write(guide(report))
    with open("/tmp/point_report.json", "w") as f:
        json.dump(report, f)
    if missing or problems:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
