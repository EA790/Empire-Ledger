#!/usr/bin/env python3
"""Build the whole-Earth region layer from Natural Earth 110m.

The old map covered only the Mediterranean world. This replaces it with the
entire planet: every continent, both poles, and open ocean around them. Land is
partitioned into regions with a Voronoi diagram grown from one seed per region,
then clipped to the real coastline.

Regions are stored as lng/lat rings; the app projects them with Equal Earth at
load time (src/world/projection.ts), which is why the poles no longer collapse
the way they did under Mercator.

Run (offline; nothing here ships to the app):
    ~/.venv-geo/bin/python tools/expand_world.py \
        --land ~/.cache/freecode-deps/ne/ne_110m_land.geojson \
        --lakes ~/.cache/freecode-deps/ne/ne_110m_lakes.geojson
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
ADJ = ROOT / "data" / "adjacency.json"

# id, name, continent, subregion, biome, lng, lat
SEEDS = [
    # --- Europe and the Mediterranean (the original 44 keep their ids) ---
    ("iberia", "Iberia", "Europe", "Western", "fertile", -3.5, 40.2),
    ("gaul", "Gaul", "Europe", "Western", "fertile", 2.5, 46.8),
    ("britannia", "Britannia", "Europe", "Western", "forest", -1.8, 52.6),
    ("hibernia", "Hibernia", "Europe", "Western", "forest", -8.0, 53.2),
    ("germania", "Germania", "Europe", "Central", "forest", 9.5, 52.6),
    ("italia", "Italia", "Europe", "Southern", "fertile", 12.3, 43.2),
    ("sicilia", "Sicilia", "Europe", "Southern", "coast", 14.1, 37.5),
    ("illyria", "Illyria", "Europe", "Southern", "mountain", 17.5, 44.0),
    ("macedonia", "Macedonia", "Europe", "Southern", "fertile", 22.0, 41.4),
    ("graecia", "Graecia", "Europe", "Southern", "coast", 21.8, 38.6),
    ("thracia", "Thracia", "Europe", "Southern", "fertile", 25.6, 42.2),
    ("dacia", "Dacia", "Europe", "Central", "mountain", 24.5, 46.0),
    ("scythia", "Scythia", "Europe", "Eastern", "steppe", 33.0, 48.5),
    ("scandinavia", "Scandinavia", "Europe", "Northern", "forest", 11.0, 59.0),
    ("anatolia", "Anatolia", "Asia", "Western", "fertile", 32.5, 39.3),
    ("levant", "Levant", "Asia", "Western", "coast", 35.8, 33.6),
    ("mesopotamia", "Mesopotamia", "Asia", "Western", "river", 43.5, 33.5),
    ("arabia", "Arabia", "Asia", "Western", "desert", 45.0, 24.0),
    ("caucasia", "Caucasia", "Asia", "Western", "mountain", 44.0, 41.8),
    ("persia", "Persia", "Asia", "Southern", "mountain", 53.5, 31.0),
    ("media", "Media", "Asia", "Southern", "steppe", 50.0, 35.5),
    ("bactria", "Bactria", "Asia", "Central", "mountain", 67.5, 35.5),
    ("sogdiana", "Sogdiana", "Asia", "Central", "steppe", 64.5, 41.0),
    ("tarim", "Tarim", "Asia", "Central", "desert", 84.0, 41.0),
    ("steppe", "The Steppe", "Asia", "Central", "steppe", 68.0, 48.5),
    ("indus", "Indus", "Asia", "Southern", "river", 71.5, 30.0),
    ("ganges", "Ganges", "Asia", "Southern", "river", 81.0, 25.5),
    ("deccan", "Deccan", "Asia", "Southern", "steppe", 77.5, 16.5),
    ("mongolia", "Mongolia", "Asia", "Eastern", "steppe", 103.0, 46.5),
    ("han_china", "Han China", "Asia", "Eastern", "river", 113.0, 33.0),
    ("indochina", "Indochina", "Asia", "South-eastern", "forest", 102.0, 15.5),
    ("mauretania", "Mauretania", "Africa", "Northern", "coast", -5.0, 33.5),
    ("numidia", "Numidia", "Africa", "Northern", "fertile", 6.5, 35.0),
    ("tripolitania", "Tripolitania", "Africa", "Northern", "desert", 16.0, 31.5),
    ("cyrenaica", "Cyrenaica", "Africa", "Northern", "coast", 24.0, 30.5),
    ("aegyptus", "Aegyptus", "Africa", "Northern", "river", 30.5, 27.0),
    ("nubia", "Nubia", "Africa", "Northern", "desert", 33.0, 20.0),
    ("libya", "Libya", "Africa", "Northern", "desert", 20.0, 24.0),
    ("aethiopia", "Aethiopia", "Africa", "Eastern", "mountain", 39.0, 11.0),
    ("azania", "Azania", "Africa", "Eastern", "coast", 38.0, 0.0),
    ("zimbabwe_plateau", "Zimbabwe Plateau", "Africa", "Southern", "steppe", 30.0, -18.0),
    ("caput", "Caput", "Africa", "Southern", "coast", 24.0, -29.0),
    ("guinea", "Guinea", "Africa", "Western", "forest", 2.0, 8.0),
    ("sahara", "Sahara", "Africa", "Northern", "desert", 8.0, 20.0),
    # --- Europe, finer ---
    ("alba", "Alba", "Europe", "Northern", "mountain", -4.5, 57.0),
    ("frisia", "Frisia", "Europe", "Western", "coast", 5.5, 52.8),
    ("helvetia", "Helvetia", "Europe", "Central", "mountain", 8.2, 46.8),
    ("noricum", "Noricum", "Europe", "Central", "mountain", 14.5, 47.5),
    ("pannonia", "Pannonia", "Europe", "Central", "fertile", 19.0, 46.5),
    ("moesia", "Moesia", "Europe", "Southern", "fertile", 22.0, 44.0),
    ("epirus", "Epirus", "Europe", "Southern", "mountain", 20.5, 39.8),
    ("crete", "Crete", "Europe", "Southern", "coast", 24.9, 35.2),
    ("sardinia", "Sardinia", "Europe", "Southern", "coast", 9.0, 40.0),
    ("baleares", "Baleares", "Europe", "Southern", "coast", 2.9, 39.6),
    ("carpathia", "Carpathia", "Europe", "Central", "forest", 22.3, 48.7),
    ("baltic", "Baltic", "Europe", "Northern", "forest", 24.0, 57.0),
    ("finland", "Finland", "Europe", "Northern", "forest", 26.0, 63.0),
    ("russia_west", "Russia West", "Europe", "Eastern", "forest", 38.0, 57.0),
    ("ural", "Ural", "Asia", "Central", "mountain", 59.0, 58.0),
    # --- Asia, finer ---
    ("siberia_west", "Siberia West", "Asia", "Northern", "forest", 74.0, 60.0),
    ("siberia_east", "Siberia East", "Asia", "Northern", "forest", 128.0, 63.0),
    ("kamchatka", "Kamchatka", "Asia", "Northern", "mountain", 160.0, 58.0),
    ("arctic_siberia", "Arctic Siberia", "Asia", "Northern", "steppe", 110.0, 72.0),
    ("manchuria", "Manchuria", "Asia", "Eastern", "forest", 126.0, 45.0),
    ("korea", "Korea", "Asia", "Eastern", "mountain", 127.5, 37.0),
    ("japan", "Japan", "Asia", "Eastern", "mountain", 138.0, 36.5),
    ("tibet", "Tibet", "Asia", "Central", "mountain", 88.0, 32.0),
    ("sichuan", "Sichuan", "Asia", "Eastern", "river", 104.0, 30.0),
    ("yangtze", "Yangtze", "Asia", "Eastern", "river", 117.0, 30.5),
    ("lingnan", "Lingnan", "Asia", "Eastern", "forest", 111.0, 23.0),
    ("taiwan", "Taiwan", "Asia", "Eastern", "forest", 121.0, 23.7),
    ("philippines", "Philippines", "Asia", "South-eastern", "forest", 122.0, 12.0),
    ("sumatra", "Sumatra", "Asia", "South-eastern", "forest", 101.0, -0.5),
    ("java", "Java", "Asia", "South-eastern", "fertile", 110.0, -7.3),
    ("borneo", "Borneo", "Asia", "South-eastern", "forest", 114.0, 0.5),
    ("sulawesi", "Sulawesi", "Asia", "South-eastern", "forest", 121.0, -2.0),
    ("malaya", "Malaya", "Asia", "South-eastern", "forest", 102.0, 4.0),
    ("ceylon", "Ceylon", "Asia", "Southern", "forest", 80.7, 7.6),
    ("kashmir", "Kashmir", "Asia", "Southern", "mountain", 75.0, 34.0),
    ("arachosia", "Arachosia", "Asia", "Southern", "mountain", 66.0, 32.0),
    ("khorasan", "Khorasan", "Asia", "Southern", "steppe", 59.0, 36.0),
    ("kwarezm", "Kwarezm", "Asia", "Central", "desert", 59.5, 42.0),
    ("ferghana", "Ferghana", "Asia", "Central", "fertile", 71.0, 41.0),
    ("gobi", "Gobi", "Asia", "Eastern", "desert", 105.0, 42.0),
    # --- Africa, finer ---
    ("morocco", "Morocco", "Africa", "Northern", "mountain", -7.0, 31.5),
    ("sahel", "Sahel", "Africa", "Western", "steppe", -4.0, 15.0),
    ("senegambia", "Senegambia", "Africa", "Western", "coast", -15.0, 14.0),
    ("gold_coast", "Gold Coast", "Africa", "Western", "forest", -1.5, 7.0),
    ("niger_bend", "Niger Bend", "Africa", "Western", "river", 6.5, 14.5),
    ("bornu", "Bornu", "Africa", "Western", "steppe", 13.0, 13.0),
    ("darfur", "Darfur", "Africa", "Northern", "desert", 25.0, 13.0),
    ("punt", "Punt", "Africa", "Eastern", "coast", 47.0, 8.0),
    ("madagascar", "Madagascar", "Africa", "Eastern", "forest", 47.0, -19.0),
    ("mozambique", "Mozambique", "Africa", "Eastern", "coast", 35.0, -17.0),
    ("angola", "Angola", "Africa", "Southern", "forest", 17.0, -12.0),
    ("congo", "Congo", "Africa", "Central", "forest", 22.0, -3.0),
    ("namibia", "Namibia", "Africa", "Southern", "desert", 16.0, -22.0),
    ("kalahari", "Kalahari", "Africa", "Southern", "desert", 23.0, -23.0),
    ("natal", "Natal", "Africa", "Southern", "coast", 30.0, -30.0),
    # --- the Americas ---
    ("alaska", "Alaska", "North America", "Northern", "mountain", -152.0, 63.0),
    ("arctic_canada", "Arctic Canada", "North America", "Northern", "mountain", -95.0, 67.0),
    ("pacific_northwest", "Pacific Northwest", "North America", "Western", "forest", -123.0, 48.0),
    ("california", "California", "North America", "Western", "coast", -120.0, 37.0),
    ("great_basin", "Great Basin", "North America", "Western", "desert", -116.0, 40.0),
    ("southwest", "The Southwest", "North America", "Western", "desert", -108.0, 34.0),
    ("great_plains", "Great Plains", "North America", "Central", "steppe", -100.0, 42.0),
    ("mississippi", "Mississippi", "North America", "Central", "river", -90.0, 36.0),
    ("iroquoia", "Iroquoia", "North America", "Eastern", "forest", -76.0, 43.5),
    ("new_england", "New England", "North America", "Eastern", "forest", -70.0, 44.0),
    ("florida", "Florida", "North America", "Eastern", "coast", -81.5, 28.5),
    ("texas", "Texas", "North America", "Central", "steppe", -99.0, 31.0),
    ("mexico_central", "Mexico", "North America", "Central", "mountain", -102.0, 21.0),
    ("yucatan", "Yucatan", "North America", "Central", "forest", -89.0, 18.5),
    ("oaxaca", "Oaxaca", "North America", "Central", "mountain", -96.5, 17.0),
    ("central_america", "Central America", "North America", "Central", "forest", -85.0, 12.0),
    ("cuba", "Cuba", "North America", "Caribbean", "coast", -79.0, 21.8),
    ("hispaniola", "Hispaniola", "North America", "Caribbean", "coast", -71.0, 19.0),
    ("colombia", "Colombia", "South America", "Northern", "mountain", -74.0, 5.0),
    ("venezuela", "Venezuela", "South America", "Northern", "forest", -66.0, 7.0),
    ("guiana", "Guiana", "South America", "Northern", "forest", -58.0, 4.0),
    ("amazon", "Amazon", "South America", "Northern", "forest", -62.0, -4.0),
    ("brazil_north", "Brazil North", "South America", "Eastern", "forest", -45.0, -8.0),
    ("brazil_coast", "Brazil Coast", "South America", "Eastern", "coast", -42.0, -20.0),
    ("mato_grosso", "Mato Grosso", "South America", "Central", "forest", -55.0, -13.0),
    ("paraguay", "Paraguay", "South America", "Central", "river", -58.0, -23.0),
    ("pampas", "Pampas", "South America", "Southern", "steppe", -62.0, -35.0),
    ("patagonia", "Patagonia", "South America", "Southern", "steppe", -69.0, -46.0),
    ("chile", "Chile", "South America", "Western", "coast", -71.0, -33.0),
    ("andes", "The Andes", "South America", "Western", "mountain", -73.0, -13.0),
    ("altiplano", "Altiplano", "South America", "Western", "mountain", -68.0, -20.0),
    ("ecuador", "Ecuador", "South America", "Western", "mountain", -78.5, -1.5),
    # --- Oceania and the poles ---
    ("australia_north", "Australia North", "Oceania", "Australia", "steppe", 133.0, -18.0),
    ("australia_west", "Australia West", "Oceania", "Australia", "desert", 121.0, -25.0),
    ("australia_east", "Australia East", "Oceania", "Australia", "forest", 148.0, -30.0),
    ("australia_south", "Australia South", "Oceania", "Australia", "coast", 138.0, -35.0),
    ("tasmania", "Tasmania", "Oceania", "Australia", "forest", 146.5, -42.0),
    ("new_zealand", "New Zealand", "Oceania", "Polynesia", "forest", 172.0, -41.0),
    ("new_guinea", "New Guinea", "Oceania", "Melanesia", "forest", 143.0, -6.0),
    ("fiji", "Fiji", "Oceania", "Melanesia", "coast", 178.0, -17.8),
    ("hawaii", "Hawaii", "Oceania", "Polynesia", "coast", -157.0, 20.5),
    ("antarctica", "Antarctica", "Antarctica", "Polar", "mountain", 0.0, -78.0),
]

YIELDS = {
    "fertile": {"food": 3, "coin": 2, "manpower": 2, "influence": 1},
    "river": {"food": 4, "coin": 2, "manpower": 1, "influence": 2},
    "coast": {"food": 3, "coin": 3, "manpower": 1, "influence": 1},
    "desert": {"food": 1, "coin": 2, "manpower": 1, "influence": 0},
    "steppe": {"food": 2, "coin": 1, "manpower": 3, "influence": 0},
    "forest": {"food": 3, "coin": 1, "manpower": 2, "influence": 0},
    "mountain": {"food": 1, "coin": 2, "manpower": 2, "influence": 1},
}

KEEP_MIN_AREA = 0.12         # square degrees per ring at 110m
MAX_RINGS = 10
SIMPLIFY_LAND = 0.02
SIMPLIFY_REGION = 0.03


def ring(coords):
    pts = list(coords)
    if pts and pts[0] == pts[-1]:
        pts.pop()
    if len(pts) < 4:
        return None
    return [[round(x, 3), round(y, 3)] for x, y in pts]


def rings_of(geom):
    if geom.is_empty:
        return []
    polys = [g for g in getattr(geom, "geoms", [geom]) if g.geom_type == "Polygon"]
    polys = [g for g in polys if g.area >= KEEP_MIN_AREA]
    polys.sort(key=lambda g: g.area, reverse=True)
    out = []
    for poly in polys[:MAX_RINGS]:
        ext = ring(poly.exterior.coords)
        if ext:
            out.append(ext)
        for interior in poly.interiors:
            hole = ring(interior.coords)
            if hole:
                out.append(hole)
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--land", required=True, type=pathlib.Path)
    ap.add_argument("--lakes", type=pathlib.Path)
    args = ap.parse_args()

    clip = box(-180, -90, 180, 90)
    raw = json.loads(args.land.read_text())
    land = unary_union([shape(f["geometry"]) for f in raw["features"]])
    if args.lakes:
        lakes = json.loads(args.lakes.read_text())
        land = land.difference(unary_union([shape(f["geometry"]) for f in lakes["features"]]))
    land = land.intersection(clip).buffer(0)
    land_simplified = land.simplify(SIMPLIFY_LAND, preserve_topology=True)

    ids = [s[0] for s in SEEDS]
    assert len(ids) == len(set(ids)), "duplicate region id"

    def seed_point(i):
        return SEEDS[i][5], SEEDS[i][6]

    # Voronoi in lon/lat, with every seed mirrored at +/-360 so cells wrap the
    # antimeridian instead of splitting the Pacific down the middle.
    pts = []
    for i in range(len(SEEDS)):
        lng, lat = seed_point(i)
        pts.extend([(lng, lat), (lng - 360, lat), (lng + 360, lat)])
    diagram = voronoi_diagram(MultiPoint(pts), envelope=box(-540, -90, 540, 90))

    cells = {}
    for i in range(len(SEEDS)):
        lng, lat = seed_point(i)
        target = MultiPoint([(lng, lat)]).geoms[0]
        for cell in diagram.geoms:
            if cell.contains(target):
                cells[SEEDS[i][0]] = cell
                break

    regions = []
    for (rid, name, continent, subregion, biome, lng, lat) in SEEDS:
        cell = cells.get(rid)
        piece = cell.intersection(land_simplified).buffer(0) if cell is not None else None
        if piece is not None:
            piece = piece.intersection(clip).buffer(0)
            piece = piece.simplify(SIMPLIFY_REGION, preserve_topology=True)
        rings = rings_of(piece) if piece is not None else []
        if not rings:
            d = 1.2
            rings = [[[round(lng - d, 3), round(lat - d, 3)], [round(lng + d, 3), round(lat - d, 3)],
                      [round(lng + d, 3), round(lat + d, 3)], [round(lng - d, 3), round(lat + d, 3)]]]
        regions.append({
            "id": rid,
            "name": name,
            "continent": continent,
            "subregion": subregion,
            "biome": biome,
            "anchor": None,
            "yields": YIELDS[biome],
            "polygons": rings,
        })

    world = {
        "version": 4,
        "name": "Earth",
        "projection": "equalearth",
        "bounds": {"north": 90, "south": -90, "west": -180, "east": 180},
        "landmasses": [{"id": "earth", "polygons": rings_of(land_simplified)}],
        "regions": regions,
    }
    WORLD.write_text(json.dumps(world, indent=2) + "\n")

    # Adjacency: link each region to its nearest neighbours by outline distance,
    # computed in local degree space so high latitudes are not over-weighted.
    def local_ring(poly):
        cy = sum(p[1] for p in poly) / len(poly)
        scale = max(0.15, math.cos(math.radians(cy)))
        return [(p[0] * scale, p[1]) for p in poly]

    def dist(a, b):
        best = 1e9
        for p in a[::2]:
            for q in b[::2]:
                d = (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2
                if d < best:
                    best = d
        return math.sqrt(best)

    rings = {r["id"]: local_ring(max(r["polygons"], key=len)) for r in regions}
    neighbours = {}
    for a in rings:
        scored = sorted((dist(rings[a], rings[b]), b) for b in rings if b != a)
        neighbours[a] = [b for _, b in scored[:4]]
    for a, ns in neighbours.items():
        for b in ns:
            if a not in neighbours[b]:
                neighbours[b].append(a)
    # Antimeridian pairs cannot be seen by distance in lon space.
    for a, b in [("alaska", "siberia_east"), ("fiji", "new_zealand"), ("hawaii", "california")]:
        if b not in neighbours[a]:
            neighbours[a].append(b)
            neighbours[b].append(a)

    ADJ.write_text(json.dumps({"version": 2, "adjacency": neighbours}, indent=2) + "\n")

    pts_total = sum(len(r) for r in world["landmasses"][0]["polygons"])
    region_pts = sum(len(p) for r in regions for p in r["polygons"])
    empty = [r["id"] for r in regions if len(r["polygons"]) == 1 and len(r["polygons"][0]) == 4]
    print(f"regions={len(regions)} land_pts={pts_total} region_pts={region_pts}")
    print(f"fallback_squares={empty}")
    print(f"wrote {WORLD} ({WORLD.stat().st_size // 1024} KB) and {ADJ}")


if __name__ == "__main__":
    main()
