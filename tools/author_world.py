#!/usr/bin/env python3
"""Regenerate data/world.json from tools/geo_data.py + geo_regions2.py.

Committed so the map is reproducible: edit coordinates there, run this, commit
both. Not shipped in the app bundle.
"""

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(Path(__file__).resolve().parent))

from geo_data import LANDMASSES, REGIONS  # noqa: E402
from geo_regions2 import REGIONS_2  # noqa: E402

BIOMES = {"desert", "steppe", "forest", "mountain", "coast", "river", "fertile"}


def validate(regions):
    ids = set()
    for r in regions:
        assert r["id"] not in ids, f"duplicate region id {r['id']}"
        ids.add(r["id"])
        assert r["biome"] in BIOMES, f"{r['id']}: bad biome {r['biome']}"
        assert len(r["poly"]) >= 3, f"{r['id']}: polygon too short"
        for lng, lat in r["poly"]:
            assert -180 <= lng <= 180 and -90 <= lat <= 90, f"{r['id']}: coord out of range"
        assert len(r["y"]) == 4
    return ids


def main() -> None:
    regions = REGIONS + REGIONS_2
    validate(regions)

    out = {
        "version": 2,
        "name": "Empire Ledger World",
        "projection": "mercator",
        "bounds": {"north": 63, "south": -34, "west": -17, "east": 127},
        "landmasses": [
            {"id": name, "polygon": [[round(x, 3), round(y, 3)] for x, y in poly]}
            for name, poly in LANDMASSES.items()
        ],
        "regions": [
            {
                "id": r["id"],
                "name": r["name"],
                "continent": r["continent"],
                "subregion": r["subregion"],
                "biome": r["biome"],
                "anchor": None,
                "yields": {"food": r["y"][0], "coin": r["y"][1], "manpower": r["y"][2], "influence": r["y"][3]},
                "polygon": [[round(x, 3), round(y, 3)] for x, y in r["poly"]],
            }
            for r in regions
        ],
    }
    path = ROOT / "data" / "world.json"
    path.write_text(json.dumps(out, indent=2) + "\n")
    print(f"wrote {path.relative_to(ROOT)}: {len(out['landmasses'])} landmasses, {len(out['regions'])} regions")


if __name__ == "__main__":
    main()
