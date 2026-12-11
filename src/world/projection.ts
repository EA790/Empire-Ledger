/**
 * Geo + Equal Earth projection. Everything is precomputed once at load:
 * lng/lat -> "map space" pixels, bounding boxes, and polygon point arrays.
 * Hit testing then happens in map space with no per-frame trig.
 *
 * Equal Earth rather than Mercator because the map is the whole planet: under
 * Mercator the poles run to infinity and Antarctica cannot be drawn at all.
 * Equal Earth keeps every continent's area roughly proportional and folds the
 * poles into finite arcs, so the Arctic and Antarctica are both playable.
 */

export interface LngLat {
  lng: number;
  lat: number;
}

export interface WorldPoint {
  x: number;
  y: number;
}

export interface Bounds {
  north: number;
  south: number;
  west: number;
  east: number;
}

export interface ProjectedPolygon {
  /** First ring, kept for code that only needs a representative outline. */
  points: ReadonlyArray<WorldPoint>;
  /**
   * Every ring of the shape, in even-odd order. A ring nested inside another
   * is a hole: the Caspian, the Great Lakes, Lake Victoria.
   */
  rings: ReadonlyArray<ReadonlyArray<WorldPoint>>;
  bbox: { minX: number; minY: number; maxX: number; maxY: number };
  /** Closed path string; scenes rebuild Path2D lazily (not in tests/DOM-free runs). */
  path: string;
}

export const MAP_WIDTH = 2400;

/** Equal Earth constants (Savrič, Patterson & Jenny, 2018). */
const EE_A1 = 1.340264;
const EE_A2 = -0.081106;
const EE_A3 = 0.000893;
const EE_A4 = 0.003796;
const EE_M = Math.sqrt(3) / 2;

/** Project a point to normalized Equal Earth coordinates (x in [-1,1]-ish). */
function equalEarth(lng: number, lat: number): { x: number; y: number } {
  const phi = (Math.max(-90, Math.min(90, lat)) * Math.PI) / 180;
  const lam = (lng * Math.PI) / 180;
  const theta = Math.asin(EE_M * Math.sin(phi));
  const t2 = theta * theta;
  const t6 = t2 * t2 * t2;
  const denom = EE_M * (EE_A1 + 3 * EE_A2 * t2 + t6 * (7 * EE_A3 + 9 * EE_A4 * t2));
  return {
    x: (lam * Math.cos(theta)) / denom,
    y: theta * (EE_A1 + EE_A2 * t2 + t6 * (EE_A3 + EE_A4 * t2)),
  };
}

/** Inverse Equal Earth: map point back to lng/lat, used by reverse taps. */
function equalEarthInverse(x: number, y: number): { lng: number; lat: number } {
  let theta = y;
  let t2 = 0;
  for (let i = 0; i < 8; i++) {
    t2 = theta * theta;
    const t6 = t2 * t2 * t2;
    const denom = EE_A1 + 3 * EE_A2 * t2 + t6 * (7 * EE_A3 + 9 * EE_A4 * t2);
    const f = theta * (EE_A1 + EE_A2 * t2 + t6 * (EE_A3 + EE_A4 * t2)) - y;
    const df = denom;
    theta -= f / (df || 1e-9);
  }
  t2 = theta * theta;
  const t6 = t2 * t2 * t2;
  const denom = EE_M * (EE_A1 + 3 * EE_A2 * t2 + t6 * (7 * EE_A3 + 9 * EE_A4 * t2));
  const lat = (Math.asin(Math.sin(theta) / EE_M) * 180) / Math.PI;
  const lng = ((x * denom) / Math.cos(theta)) * 180 / Math.PI;
  return { lng, lat };
}

export class Projection {
  readonly bounds: Bounds;
  readonly width: number;
  readonly height: number;
  private readonly yNorth: number;
  private readonly ySouth: number;

  constructor(bounds: Bounds) {
    this.bounds = bounds;
    // Frame the map from the projection's real extremes: width from the
    // equator span (the widest line of latitude) and height from the pole
    // extremes. Deriving the width from a south-latitude corner used to
    // compress the map to a 1.64 aspect and squash every continent; Equal
    // Earth's true world aspect is 2.05.
    const xWest = equalEarth(bounds.west, 0);
    const xEast = equalEarth(bounds.east, 0);
    this.yNorth = equalEarth(0, bounds.north).y;
    this.ySouth = equalEarth(0, bounds.south).y;
    const yRange = Math.max(1e-6, this.yNorth - this.ySouth);
    const xRange = Math.max(1e-6, xEast.x - xWest.x);
    this.width = MAP_WIDTH;
    this.height = (MAP_WIDTH * yRange) / xRange;
  }

  project(lng: number, lat: number): WorldPoint {
    const p = equalEarth(lng, lat);
    const origin = equalEarth(this.bounds.west, 0);
    const right = equalEarth(this.bounds.east, 0);
    const x = ((p.x - origin.x) / Math.max(1e-9, right.x - origin.x)) * this.width;
    const y = ((this.yNorth - p.y) / (this.yNorth - this.ySouth)) * this.height;
    return { x, y };
  }

  unproject(x: number, y: number): LngLat {
    const origin = equalEarth(this.bounds.west, 0);
    const right = equalEarth(this.bounds.east, 0);
    const ex = origin.x + (x / this.width) * (right.x - origin.x);
    const ey = this.yNorth - (y / this.height) * (this.yNorth - this.ySouth);
    return equalEarthInverse(ex, ey);
  }

  /**
   * Projects one ring or a list of rings. Every ring closes with Z, which keeps
   * the even-odd nesting intact: islands and lakes both come out right.
   */
  projectPolygon(
    input: ReadonlyArray<readonly [number, number]> | ReadonlyArray<ReadonlyArray<readonly [number, number]>>,
  ): ProjectedPolygon {
    const list: ReadonlyArray<ReadonlyArray<readonly [number, number]>> =
      Array.isArray(input[0]?.[0]) ? (input as ReadonlyArray<ReadonlyArray<readonly [number, number]>>) : [input as ReadonlyArray<readonly [number, number]>];

    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    let d = '';
    const rings: WorldPoint[][] = [];

    for (const ring of list) {
      if (ring.length < 3) continue;
      const projected = ring.map(([lng, lat]) => this.project(lng, lat));
      rings.push(projected);
      projected.forEach((p, i) => {
        if (p.x < minX) minX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.x > maxX) maxX = p.x;
        if (p.y > maxY) maxY = p.y;
        d += `${i === 0 ? 'M' : 'L'}${p.x.toFixed(2)} ${p.y.toFixed(2)}`;
      });
      d += 'Z';
    }

    return {
      points: rings[0] ?? [],
      rings,
      bbox: { minX, minY, maxX, maxY },
      path: d,
    };
  }
}

/** Even-odd containment across every ring: holes subtract, islands add. */
export function pointInShape(polygon: ProjectedPolygon, x: number, y: number): boolean {
  let inside = false;
  for (const ring of polygon.rings) {
    if (pointInPolygon(ring, x, y)) inside = !inside;
  }
  return inside;
}

/** Even-odd point in polygon. Polygon may be open or closed. */
export function pointInPolygon(
  points: ReadonlyArray<WorldPoint>,
  x: number,
  y: number,
): boolean {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const pi = points[i];
    const pj = points[j];
    if (!pi || !pj) continue;
    const intersects =
      pi.y > y !== pj.y > y && x < ((pj.x - pi.x) * (y - pi.y)) / (pj.y - pi.y) + pi.x;
    if (intersects) inside = !inside;
  }
  return inside;
}

export function bboxIntersects(
  a: { minX: number; minY: number; maxX: number; maxY: number },
  b: { minX: number; minY: number; maxX: number; maxY: number },
): boolean {
  return a.minX <= b.maxX && a.maxX >= b.minX && a.minY <= b.maxY && a.maxY >= b.minY;
}

/** Topmost region that contains the point, preferring smaller polygons. */
export function hitTestRegions<T extends { polygon: ProjectedPolygon }>(
  regions: ReadonlyArray<T>,
  x: number,
  y: number,
): T | null {
  let best: T | null = null;
  let bestArea = Infinity;
  for (const r of regions) {
    const bb = r.polygon.bbox;
    if (x < bb.minX || x > bb.maxX || y < bb.minY || y > bb.maxY) continue;
    if (!pointInShape(r.polygon, x, y)) continue;
    const area = (bb.maxX - bb.minX) * (bb.maxY - bb.minY);
    if (area < bestArea) {
      bestArea = area;
      best = r;
    }
  }
  return best;
}
