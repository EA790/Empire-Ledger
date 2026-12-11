#!/usr/bin/env python3
"""
Give every alternate story ending a stat gate.

Data, not prose: the requirement is written into the JSON so the game can lock a
branch and the README generator can quote the same number. Thresholds sit a few
points under each figure's authored baseline (src/game/profiles.ts), so a branch
is reachable at the point it appears but can be lost by a run that neglects that
stat. The canon close is left ungated: it is the record, not a branch.

Idempotent: rerunning replaces the `requires` block, never duplicates it.
"""
from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
STORIES = ROOT / "data" / "stories"

# Mirrors src/game/profiles.ts. Kept here so the tool runs without Node.
BASELINE = {
    "alexander": {"smart": 78, "looks": 84, "happiness": 62, "sadness": 20, "fitness": 92},
    "napoleon": {"smart": 94, "looks": 48, "happiness": 48, "sadness": 32, "fitness": 70},
    "muhammad_ali": {"smart": 82, "looks": 56, "happiness": 44, "sadness": 38, "fitness": 74},
}

# Which part of a life an ending type leans on.
STAT_FOR_TYPE = {
    "battle": "fitness",
    "assassination": "smart",
    "alt-history": "happiness",
    "old-age": "looks",
}


def requirement_for(character: str, ending: dict, index: int) -> dict:
    base = BASELINE[character]
    key = STAT_FOR_TYPE.get(ending["type"], "smart")
    # Descending gates: the first ending of a type is the easiest to reach.
    floor = base[key] - 6 - (index % 4) * 3
    return {"stats": [{"key": key, "min": max(25, floor)}]}


def main() -> int:
    changed = 0
    for path in sorted(STORIES.glob("*.json")):
        data = json.loads(path.read_text())
        character = data["character"]
        if character not in BASELINE:
            continue
        for index, ending in enumerate(data["endings"]):
            requirement = requirement_for(character, ending, index)
            if ending.get("requires") != requirement:
                ending["requires"] = requirement
                changed += 1
        path.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n")
        gated = sum(1 for e in data["endings"] if e.get("requires"))
        print(f"{path.name}: {gated}/{len(data['endings'])} endings gated")
    print(f"{changed} endings updated")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
