#!/usr/bin/env python3
"""
Offline world geometry builder.

Takes Natural Earth 50m land polygons and cuts them into the game's 44 regions
with a Voronoi partition seeded at each region's historical core (two Lloyd
relaxation passes keep the cells from collapsing). The output replaces the old
hand-drawn blobs in data/world.json, so coasts are real Earth coastlines and
every region is a set of real rings (mainland + islands).

Run once, commit the JSON. Nothing here ships to the app.

    python3 tools/build_world_geo.py \\
        --land ~/.cache/freecode-deps/ne/ne_50m_land.geojson \
        --lakes ~/.cache/freecode-deps/ne/ne_50m_lakes.geojson

Requires shapely (pip install shapely).
"""

from __future__ import annotations

import argparse
import json
import math
import pathlib

from shapely.geometry import MultiPoint, Polygon, box, shape
from shapely.ops import unary_union, voronoi_diagram

ROOT = pathlib.Path(__file__).resolve().parent.parent
WORLD = ROOT / "data" / "world.json"

# Region seats: a point inside the region's historical heartland. Voronoi cells
# grow from these, so a seat in the Nile valley owns the Nile valley.
SEEDS: dict[str, tuple[float, float]] = {
    "iberia": (-3.5, 40.2),
    "gaul": (2.5, 46.8),
    "britannia": (-1.8, 52.6),
    "hibernia": (-8.0, 53.2),
    "germania": (9.5, 52.6),
    "italia": (12.3, 43.2),
    "sicilia": (14.1, 37.5),
    "illyria": (17.5, 44.0),
    "macedonia": (22.0, 41.4),
    "graecia": (21.8, 38.6),
    "thracia": (25.6, 42.2),
    "dacia": (24.5, 46.0),
    "scythia": (33.0, 48.5),
    "scandinavia": (11.0, 59.0),
    "anatolia": (32.5, 39.3),
    "levant": (35.8, 33.6),
    "mesopotamia": (43.5, 33.5),
    "arabia": (45.0, 24.0),
    "caucasia": (44.0, 41.8),
    "persia": (53.5, 31.0),
    "media": (50.0, 35.5),
    "bactria": (67.5, 35.5),
    "sogdiana": (64.5, 41.0),
    "tarim": (84.0, 41.0),
    "steppe": (68.0, 48.5),
    "indus": (71.5, 30.0),
    "ganges": (81.0, 25.5),
    "deccan": (77.5, 16.5),
    "mongolia": (103.0, 46.5),
    "han_china": (113.0, 33.0),
    "indochina": (102.0, 15.5),
    "mauretania": (-5.0, 33.5),
    "numidia": (6.5, 35.0),
    "tripolitania": (16.0, 31.5),
    "cyrenaica": (24.0, 30.5),
    "aegyptus": (30.5, 27.0),
    "nubia": (33.0, 20.0),
    "libya": (20.0, 24.0),
    "aethiopia": (39.0, 11.0),
    "azania": (38.0, 0.0),
    "zimbabwe_plateau": (30.0, -18.0),
    "caput": (24.0, -29.0),
    "guinea": (2.0, 8.0),
    "sahara": (8.0, 20.0),
}

# Natural Earth's lake layers omit the Caspian, so it is authored here. Coarse
# on purpose: at map scale it reads as the landlocked sea it is.
CASPIAN = [
    (46.7, 44.6), (49.3, 45.6), (51.3, 46.6), (53.0, 46.9), (53.9, 45.4),
    (53.2, 43.4), (52.4, 41.6), (53.5, 40.2), (54.0, 38.4), (53.0, 36.9),
    (51.4, 36.7), (49.8, 37.6), (49.0, 39.4), (48.4, 41.2), (47.5, 42.9),
]

# Small islands worth keeping even though they are far below the area cut.
KEEP_MIN_AREA = 0.02        # square degrees, per ring
MAX_RINGS = 8               # per region, largest first
SIMPLIFY_LAND = 0.05        # degrees
SIMPLIFY_REGION = 0.04      # degrees


def ring(coords) -> list[list[float]] | None:
    """A closed ring without its duplicated last point, rounded to 3 decimals."""
    pts = list(coords)
    if pts and pts[0] == pts[-1]:
        pts.pop()
    if len(pts) < 4:
        return None
    return [[round(x, 3), round(y, 3)] for x, y in pts]


def rings_of(geom) -> list[list[list[float]]]:
    """Exteriors *and* holes, largest first.

    The renderer fills with the even-odd rule, so an interior ring punches a
    hole without needing winding conventions. Keeping holes is what makes the
    Caspian, the Great Lakes and Lake Victoria read as water.
    """
    if geom.is_empty:
        return []
    polys = [g for g in getattr(geom, "geoms", [geom]) if g.geom_type == "Polygon"]
    polys = [g for g in polys if g.area >= KEEP_MIN_AREA]
    polys.sort(key=lambda g: g.area, reverse=True)

    out: list[list[list[float]]] = []
    for poly in polys[:MAX_RINGS]:
        exterior = ring(poly.exterior.coords)
        if exterior:
            out.append(exterior)
        for interior in poly.interiors:
            hole = ring(interior.coords)
            if hole:
                out.append(hole)
    return out


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--land", required=True, type=pathlib.Path)
    ap.add_argument("--lakes", type=pathlib.Path, help="optional Natural Earth lakes; punched out of land")
    args = ap.parse_args()

    world = json.loads(WORLD.read_text())
    bounds = world["bounds"]
    clip = box(bounds["west"], bounds["south"], bounds["east"], bounds["north"])

    raw = json.loads(args.land.read_text())
    land = unary_union([shape(f["geometry"]) for f in raw["features"]])
    seas = [Polygon(CASPIAN)]
    if args.lakes:
        lake_doc = json.loads(args.lakes.read_text())
        seas.extend(shape(f["geometry"]) for f in lake_doc["features"])
    land = land.difference(unary_union(seas))
    land = land.intersection(clip).buffer(0)
    land_simplified = land.simplify(SIMPLIFY_LAND, preserve_topology=True)

    ids = [r["id"] for r in world["regions"]]
    missing = [i for i in ids if i not in SEEDS]
    if missing:
        raise SystemExit(f"no seed for regions: {missing}")

    points = MultiPoint([SEEDS[i] for i in ids])
    # Two Lloyd passes: replace each seat with the centroid of the land it owns.
    for _ in range(2):
        cells = voronoi_diagram(points, envelope=clip)
        seed_polys = {}
        for cell in cells.geoms:
            for i in ids:
                p = SEEDS[i]
                if cell.contains(MultiPoint([p]).geoms[0]):
                    seed_polys[i] = cell
                    break
        moved = {}
        for i in ids:
            cell = seed_polys.get(i)
            piece = cell.intersection(land) if cell is not None else None
            if piece is not None and not piece.is_empty and piece.area > 0.001:
                c = piece.representative_point()
                moved[i] = (round(c.x, 4), round(c.y, 4))
            else:
                moved[i] = SEEDS[i]
        SEEDS.update(moved)
        points = MultiPoint([SEEDS[i] for i in ids])

    cells = voronoi_diagram(points, envelope=clip)
    assignment: dict[str, object] = {}
    for cell in cells.geoms:
        inside = [i for i in ids if cell.contains(MultiPoint([SEEDS[i]]).geoms[0])]
        if not inside:
            continue
        assignment[inside[0]] = cell

    total_pts = 0
    for region in world["regions"]:
        rid = region["id"]
        cell = assignment.get(rid)
        if cell is None:
            raise SystemExit(f"no voronoi cell for {rid}")
        piece = cell.intersection(land_simplified).buffer(0)
        piece = piece.simplify(SIMPLIFY_REGION, preserve_topology=True)
        rings = rings_of(piece)
        if not rings:
            # Fallback: a small square around the seat so the region stays tappable.
            sx, sy = SEEDS[rid]
            d = 0.6
            rings = [[[sx - d, sy - d], [sx + d, sy - d], [sx + d, sy + d], [sx - d, sy + d]]]
        region["polygons"] = rings
        region.pop("polygon", None)
        total_pts += sum(len(r) for r in rings)

    world["version"] = 3
    world["landmasses"] = [
        {"id": "earth", "polygons": rings_of(land_simplified)},
    ]
    for lm in world["landmasses"]:
        lm.pop("polygon", None)

    WORLD.write_text(json.dumps(world, indent=2) + "\n")
    land_pts = sum(len(r) for r in world["landmasses"][0]["polygons"])
    print(f"regions=44 land_rings={len(world['landmasses'][0]['polygons'])} land_pts={land_pts} region_pts={total_pts}")
    print(f"wrote {WORLD} ({WORLD.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    main()
