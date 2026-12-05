/**
 * Geo + Mercator projection. Everything is precomputed once at load:
 * lng/lat -> "map space" pixels, bounding boxes, and polygon point arrays.
 * Hit testing then happens in map space with no per-frame trig.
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
  points: ReadonlyArray<WorldPoint>;
  bbox: { minX: number; minY: number; maxX: number; maxY: number };
  /** Closed path string; scenes rebuild Path2D lazily (not in tests/DOM-free runs). */
  path: string;
}

export const MAP_WIDTH = 2400;

function mercatorY(lat: number): number {
  const clamped = Math.max(-85, Math.min(85, lat));
  return Math.log(Math.tan(Math.PI / 4 + (clamped * Math.PI) / 360));
}

export class Projection {
  readonly bounds: Bounds;
  readonly width: number;
  readonly height: number;
  private readonly xRange: number;
  private readonly yNorth: number;
  private readonly ySouth: number;

  constructor(bounds: Bounds) {
    this.bounds = bounds;
    this.xRange = Math.max(1e-6, bounds.east - bounds.west);
    this.yNorth = mercatorY(bounds.north);
    this.ySouth = mercatorY(bounds.south);
    const yRange = Math.max(1e-6, this.yNorth - this.ySouth);
    this.width = MAP_WIDTH;
    this.height = (MAP_WIDTH * yRange) / ((this.xRange * Math.PI) / 180);
  }

  project(lng: number, lat: number): WorldPoint {
    const x = ((lng - this.bounds.west) / this.xRange) * this.width;
    const y = ((this.yNorth - mercatorY(lat)) / (this.yNorth - this.ySouth)) * this.height;
    return { x, y };
  }

  unproject(x: number, y: number): LngLat {
    const lng = this.bounds.west + (x / this.width) * this.xRange;
    const my = this.yNorth - (y / this.height) * (this.yNorth - this.ySouth);
    const lat = (Math.atan(Math.exp(my)) * 360) / Math.PI - 90;
    return { lng, lat };
  }

  projectPolygon(points: ReadonlyArray<readonly [number, number]>): ProjectedPolygon {
    const projected = points.map(([lng, lat]) => this.project(lng, lat));
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const p of projected) {
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.x > maxX) maxX = p.x;
      if (p.y > maxY) maxY = p.y;
    }
    let d = '';
    projected.forEach((p, i) => {
      d += `${i === 0 ? 'M' : 'L'}${p.x.toFixed(2)} ${p.y.toFixed(2)}`;
    });
    d += 'Z';
    return { points: projected, bbox: { minX, minY, maxX, maxY }, path: d };
  }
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
    if (!pointInPolygon(r.polygon.points, x, y)) continue;
    const area = (bb.maxX - bb.minX) * (bb.maxY - bb.minY);
    if (area < bestArea) {
      bestArea = area;
      best = r;
    }
  }
  return best;
}
