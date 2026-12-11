/**
 * WorldModel: everything derived from world.json + places.json, computed once
 * at load. Projection, bboxes, path strings, biome tint, and lookup maps.
 */

import type { ProjectedPolygon } from './projection';
import { pointInShape } from './projection';
import { Projection as ProjectionClass } from './projection';
import type { WorldData, PlacesData, Biome } from '../data/schemas';

export interface RegionGeo {
  id: string;
  name: string;
  continent: string;
  subregion: string;
  biome: Biome;
  yields: { food: number; coin: number; manpower: number; influence: number };
  polygon: ProjectedPolygon;
  label: { x: number; y: number };
  /** Label size hint: bigger regions get bigger type. */
  weight: number;
}

export interface PlaceGeo {
  id: string;
  name: string;
  kind: string;
  regionId: string;
  x: number;
  y: number;
  note?: string;
}

export interface LandmassGeo {
  id: string;
  polygon: ProjectedPolygon;
}

/**
 * Muted beige/olive land. The palette is deliberately low-saturation so the
 * ocean stays the dominant colour and gold player borders are the brightest
 * thing on screen. These are land tints, not biome illustrations.
 */
const BIOME_TINT: Record<Biome, string> = {
  desert: '#C9B78C',
  steppe: '#B4B183',
  forest: '#95A07B',
  mountain: '#B7B0A0',
  coast: '#C6BC96',
  river: '#A6B388',
  fertile: '#B0B17E',
};

export function biomeTint(biome: Biome): string {
  return BIOME_TINT[biome];
}

/**
 * Some low-poly regions are coarse, so a historically correct lat/lng can fall
 * a few pixels outside its declared region. Snap such anchors toward the
 * polygon centroid until they sit inside, so tapping a pin always resolves to
 * the right region.
 */
function snapIntoPolygon(
  poly: ProjectedPolygon,
  p: { x: number; y: number },
): { x: number; y: number } {
  if (pointInShape(poly, p.x, p.y)) return p;
  let cx = 0;
  let cy = 0;
  for (const q of poly.points) {
    cx += q.x;
    cy += q.y;
  }
  cx /= Math.max(1, poly.points.length);
  cy /= Math.max(1, poly.points.length);
  for (let step = 1; step <= 40; step++) {
    const t = step / 40;
    const x = p.x + (cx - p.x) * t;
    const y = p.y + (cy - p.y) * t;
    if (pointInShape(poly, x, y)) return { x, y };
  }
  return { x: cx, y: cy };
}

export class WorldModel {
  readonly projection: ProjectionClass;
  readonly width: number;
  readonly height: number;
  readonly regions: RegionGeo[];
  readonly regionById: Map<string, RegionGeo>;
  readonly places: PlaceGeo[];
  readonly placesByRegion: Map<string, PlaceGeo[]>;
  readonly landmasses: LandmassGeo[];

  constructor(world: WorldData, places: PlacesData) {
    this.projection = new ProjectionClass(world.bounds);
    this.width = this.projection.width;
    this.height = this.projection.height;

    this.regions = world.regions.map((r) => {
      const polygon = this.projection.projectPolygon(r.polygons);
      const bb = polygon.bbox;
      // Label at the centre of the largest ring, not the average of every ring
      // (which drifts out to sea when a region has far-flung islands).
      const main = polygon.rings.reduce<ReadonlyArray<{ x: number; y: number }> | null>(
        (best, ring) => (best === null || ring.length > best.length ? ring : best),
        null,
      );
      let sumX = 0;
      let sumY = 0;
      for (const p of main ?? polygon.points) {
        sumX += p.x;
        sumY += p.y;
      }
      const n = Math.max(1, (main ?? polygon.points).length);
      const area = (bb.maxX - bb.minX) * (bb.maxY - bb.minY);
      return {
        id: r.id,
        name: r.name,
        continent: r.continent,
        subregion: r.subregion,
        biome: r.biome,
        yields: r.yields,
        polygon,
        label: { x: sumX / n, y: sumY / n },
        weight: Math.sqrt(area),
      };
    });
    this.regionById = new Map(this.regions.map((r) => [r.id, r]));

    this.places = places.places.map((p) => {
      const pt = this.projection.project(p.lng, p.lat);
      const owningRegion = this.regionById.get(p.regionId);
      const snapped = owningRegion ? snapIntoPolygon(owningRegion.polygon, pt) : pt;
      const geo: PlaceGeo = {
        id: p.id,
        name: p.name,
        kind: p.kind,
        regionId: p.regionId,
        x: snapped.x,
        y: snapped.y,
      };
      if (p.note) geo.note = p.note;
      return geo;
    });
    this.placesByRegion = new Map();
    for (const p of this.places) {
      const list = this.placesByRegion.get(p.regionId) ?? [];
      list.push(p);
      this.placesByRegion.set(p.regionId, list);
    }

    this.landmasses = world.landmasses.map((l) => ({
      id: l.id,
      polygon: this.projection.projectPolygon(l.polygons),
    }));
  }

  region(id: string): RegionGeo | undefined {
    return this.regionById.get(id);
  }
}
