#!/usr/bin/env python3
"""Add the four pre-contact American peoples to the shipped data.

Two files change:

  data/civs.json              the playable roster used by Free Play
  data/historical_borders.json  colours/capitals plus dated snapshots

The Americas were empty in every snapshot, so a game set before contact drew
the whole western hemisphere as blank land. Each new snapshot is a copy of the
preceding one with the American claim added, which keeps the Old World map
exactly as authored and leaves one obvious place to edit.

Run once, commit the JSON:

    python3 tools/add_americas.py
"""

from __future__ import annotations

import copy
import json
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
CIVS = ROOT / "data" / "civs.json"
BORDERS = ROOT / "data" / "historical_borders.json"

# id, name, colour, personality, aggression, capital, priorities, start, note
PEOPLES = [
    (
        "maya",
        "Maya City-States",
        "#2E8B84",
        "defensive",
        0.34,
        "yucatan",
        ["food", "influence"],
        {"population": 260, "food": 160, "coin": 170, "manpower": 60, "regions": 2},
        "Calendar, maize fields and limestone pyramids",
    ),
    (
        "aztec",
        "Aztec Triple Alliance",
        "#C2563B",
        "expansionist",
        0.70,
        "mexico_central",
        ["manpower", "coin"],
        {"population": 320, "food": 120, "coin": 220, "manpower": 100, "regions": 3},
        "Chinampas, tribute rolls and eagle warriors",
    ),
    (
        "inca",
        "Inca Empire",
        "#A8763C",
        "defensive",
        0.44,
        "andes",
        ["food", "manpower"],
        {"population": 340, "food": 140, "coin": 160, "manpower": 90, "regions": 4},
        "Terraces, quipu and the mit'a labour levy",
    ),
    (
        "iroquois",
        "Haudenosaunee",
        "#4E7A5A",
        "opportunist",
        0.38,
        "iroquoia",
        ["influence", "coin"],
        {"population": 180, "food": 110, "coin": 120, "manpower": 70, "regions": 2},
        "The Great Law, longhouses and the fur trade",
    ),
]

# Region claims per people, used both in the new snapshots and at 1500.
CLAIMS = {
    "maya": ["yucatan", "central_america"],
    "aztec": ["mexico_central", "oaxaca"],
    "inca": ["andes", "altiplano", "ecuador"],
    "iroquois": ["iroquoia", "great_plains"],
}

# from, label, {civ: regions to add}
NEW_SNAPSHOTS = [
    (-2000, "The first American cities", {"maya": ["yucatan", "central_america"]}),
    (250, "Classic Maya", {"maya": ["yucatan", "central_america"]}),
    (1325, "Tenochtitlan founded", {"maya": CLAIMS["maya"], "aztec": CLAIMS["aztec"]}),
    (1438, "The Inca expand", {"maya": CLAIMS["maya"], "aztec": CLAIMS["aztec"], "inca": CLAIMS["inca"]}),
    (
        1450,
        "The Great Law of Peace",
        {
            "maya": CLAIMS["maya"],
            "aztec": CLAIMS["aztec"],
            "inca": CLAIMS["inca"],
            "iroquois": CLAIMS["iroquois"],
        },
    ),
]


def main() -> None:
    civs = json.loads(CIVS.read_text())
    have = {c["id"] for c in civs["civs"]}
    for cid, name, color, personality, aggression, capital, priorities, start, note in PEOPLES:
        if cid in have:
            continue
        civs["civs"].append(
            {
                "id": cid,
                "name": name,
                "color": color,
                "personality": personality,
                "aggression": aggression,
                "capital": capital,
                "priorities": priorities,
                "start": {**start, "note": note},
            }
        )
    CIVS.write_text(json.dumps(civs, indent=2) + "\n")

    borders = json.loads(BORDERS.read_text())
    for cid, name, color, _p, _a, capital, _pr, _st, _note in PEOPLES:
        borders["civs"].setdefault(cid, {"name": name, "color": color, "capital": capital})

    snaps = borders["snapshots"]
    existing_from = {s["from"] for s in snaps}

    for from_year, label, adds in NEW_SNAPSHOTS:
        if from_year in existing_from:
            continue
        # Copy the political map of the snapshot that would have applied at
        # this date, so the Old World keeps its authored shape.
        prior = snaps[0]
        for s in snaps:
            if s["from"] <= from_year:
                prior = s
            else:
                break
        ownership = copy.deepcopy(prior["ownership"])
        for civ, regions in adds.items():
            ownership.setdefault(civ, [])
            for r in regions:
                if r not in ownership[civ]:
                    ownership[civ].append(r)
        snaps.append({"from": from_year, "label": label, "ownership": ownership})
        snaps.sort(key=lambda s: s["from"])

    # A snapshot replaces the map rather than adding to it, so a people must
    # appear in every snapshot from the year they rise. Strip the American
    # claims first (this keeps the script idempotent), then re-apply them by
    # date: Maya from 2000 BCE, Cusco from 1200, the Aztecs from 1325, the
    # Haudenosaunee from 1450.
    for s in snaps:
        for civ in CLAIMS:
            s["ownership"].pop(civ, None)

    def apply(snapshot: dict, civ: str, regions: list[str]) -> None:
        owned = snapshot["ownership"].setdefault(civ, [])
        for r in regions:
            if r not in owned:
                owned.append(r)

    for s in snaps:
        y = s["from"]
        if y >= -2000:
            apply(s, "maya", CLAIMS["maya"])
        if y >= 1200:
            apply(s, "inca", ["andes"])
        if y >= 1325:
            apply(s, "aztec", CLAIMS["aztec"])
        if y >= 1438:
            apply(s, "inca", CLAIMS["inca"])
        if y >= 1450:
            apply(s, "iroquois", CLAIMS["iroquois"])

    BORDERS.write_text(json.dumps(borders, indent=2) + "\n")

    # Report, so a missing region id is visible in the run rather than at play.
    world = json.loads((ROOT / "data" / "world.json").read_text())
    ids = {r["id"] for r in world["regions"]}
    for civ, regions in CLAIMS.items():
        for r in regions:
            if r not in ids:
                print(f"WARNING: {civ} claims unknown region {r}")
    print(f"civs={len(civs['civs'])} snapshots={len(snaps)}")


if __name__ == "__main__":
    main()
