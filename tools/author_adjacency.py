"""Derive data/adjacency.json from world.json polygons.

Armies move region-to-region, so the map needs a neighbour graph. We measure
the closest distance between polygon outlines in local degree space (longitude
scaled by cos(latitude)) and link regions closer than a threshold. Each region
keeps its nearest few neighbours so the graph stays readable on a phone.

Run: python3 tools/author_adjacency.py
"""

import json
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MAX_NEIGHBOURS = 5
THRESHOLD = 3.2  # local degrees


def poly_distance(a, b):
    """Min distance between two polygons: edges to vertices in both directions."""
    best = 1e9

    def seg_dist(p, q, r):
        px, py = p
        qx, qy = q
        rx, ry = r
        dx, dy = qx - px, qy - py
        if dx == 0 and dy == 0:
            return math.hypot(rx - px, ry - py)
        t = ((rx - px) * dx + (ry - py) * dy) / (dx * dx + dy * dy)
        t = max(0.0, min(1.0, t))
        return math.hypot(rx - (px + t * dx), ry - (py + t * dy))

    for i in range(len(a)):
        p1 = a[i]
        p2 = a[(i + 1) % len(a)]
        for r in b:
            best = min(best, seg_dist(p1, p2, r))
    for j in range(len(b)):
        q1 = b[j]
        q2 = b[(j + 1) % len(b)]
        for r in a:
            best = min(best, seg_dist(q1, q2, r))
    return best


def local(poly):
    cy = sum(p[1] for p in poly) / len(poly)
    scale = math.cos(math.radians(cy))
    return [(lng * scale, lat) for lng, lat in poly]


def main() -> None:
    world = json.loads((ROOT / "data" / "world.json").read_text())
    regions = world["regions"]
    local_polys = {r["id"]: local(r["polygon"]) for r in regions}
    ids = [r["id"] for r in regions]

    # Full distance matrix once; 44x44 polygons is trivial.
    dist = {}
    for i, a in enumerate(ids):
        for b in ids[i + 1:]:
            d = poly_distance(local_polys[a], local_polys[b])
            dist[(a, b)] = d
            dist[(b, a)] = d

    graph = {rid: set() for rid in ids}
    for (a, b), d in dist.items():
        if a < b and d <= THRESHOLD:
            graph[a].add(b)
            graph[b].add(a)

    # Guarantee connectivity: Prim's MST over the distance matrix. Coarse
    # authored polygons leave sea gaps, and every region should be reachable.
    in_tree = {ids[0]}
    while len(in_tree) < len(ids):
        best = None
        for a in in_tree:
            for b in ids:
                if b in in_tree:
                    continue
                d = dist[(a, b)]
                if best is None or d < best[0]:
                    best = (d, a, b)
        if best is None:
            raise SystemExit("could not connect regions")
        _, a, b = best
        graph[a].add(b)
        graph[b].add(a)
        in_tree.add(b)

    # Trim to the nearest few, then re-symmetrise.
    out = {}
    for rid in ids:
        near = sorted(graph[rid], key=lambda n: dist[(rid, n)])[:MAX_NEIGHBOURS]
        out[rid] = near
    changed = True
    while changed:
        changed = False
        for rid in ids:
            for n in list(out[rid]):
                if rid not in out[n]:
                    out[n].append(rid)
                    changed = True

    for rid in ids:
        if not out[rid]:
            raise SystemExit(f"{rid} has no neighbours")

    payload = {"version": 1, "adjacency": out}
    path = ROOT / "data" / "adjacency.json"
    path.write_text(json.dumps(payload, indent=2) + "\n")
    print(f"wrote {path.relative_to(ROOT)}: {len(out)} regions, "
          f"{sum(len(v) for v in out.values()) // 2} edges")
    for rid in ids:
        print(f"  {rid}: {', '.join(out[rid])}")


if __name__ == "__main__":
    main()
