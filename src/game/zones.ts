/**
 * Zones: player-painted land use (residential / commercial / industrial).
 *
 * Zones are separate from buildings. A zone tile can still hold a building
 * (a house inside a residential zone makes the people happier), and zones are
 * what the People tab reports on. All pure functions over plain data so the
 * rules are testable without a canvas.
 */

import { CITY_SIZE, type CityMap, type Tile } from './cityMap';

export type ZoneType = 'residential' | 'commercial' | 'industrial';

export const ZONES: ZoneType[] = ['residential', 'commercial', 'industrial'];

export const ZONE_META: Record<
  ZoneType,
  { label: string; short: string; tint: string; outline: string; icon: string }
> = {
  residential: {
    label: 'Residential',
    short: 'RES',
    tint: 'rgba(94, 140, 210, 0.22)',
    outline: 'rgba(120, 170, 235, 0.55)',
    icon: '&#8962;',
  },
  commercial: {
    label: 'Commercial',
    short: 'COM',
    tint: 'rgba(224, 178, 74, 0.22)',
    outline: 'rgba(240, 200, 110, 0.6)',
    icon: '&#9873;',
  },
  industrial: {
    label: 'Industrial',
    short: 'IND',
    tint: 'rgba(180, 96, 74, 0.22)',
    outline: 'rgba(210, 125, 100, 0.6)',
    icon: '&#9881;',
  },
};

/** A zone can be painted on land that is not water and has no building. */
export function canZone(map: CityMap, x: number, y: number, zone: ZoneType): { ok: boolean; reason?: string } {
  if (x < 0 || y < 0 || x >= CITY_SIZE || y >= CITY_SIZE) {
    return { ok: false, reason: 'Outside the city limits' };
  }
  const t = map.tiles[y * CITY_SIZE + x];
  if (!t) return { ok: false, reason: 'Invalid tile' };
  if (t.terrain === 'water') return { ok: false, reason: 'Cannot zone water' };
  if (t.buildingId) return { ok: false, reason: 'A building is in the way' };
  if (t.zone === zone) return { ok: false, reason: 'Already zoned' };
  return { ok: true };
}

/** Paint one tile. Mutates the map and returns true when it changed. */
export function paintZone(map: CityMap, x: number, y: number, zone: ZoneType): boolean {
  if (!canZone(map, x, y, zone).ok) return false;
  const t = map.tiles[y * CITY_SIZE + x];
  if (!t) return false;
  t.zone = zone;
  return true;
}

export function clearZone(map: CityMap, x: number, y: number): boolean {
  const t = map.tiles[y * CITY_SIZE + x];
  if (!t || !t.zone) return false;
  t.zone = null;
  return true;
}

export interface ZoneCounts {
  residential: number;
  commercial: number;
  industrial: number;
  unzoned: number;
}

export function countZones(map: CityMap): ZoneCounts {
  const counts: ZoneCounts = { residential: 0, commercial: 0, industrial: 0, unzoned: 0 };
  for (const t of map.tiles) {
    if (t.zone) counts[t.zone] += 1;
    else if (!t.buildingId && !t.road && t.terrain !== 'water') counts.unzoned += 1;
  }
  return counts;
}

/** Zone coverage 0..1 per type, against the land area available. */
export function zoneCoverage(map: CityMap): Record<ZoneType, number> {
  const land = map.tiles.filter((t) => t.terrain !== 'water').length;
  const counts = countZones(map);
  const denom = Math.max(1, land);
  return {
    residential: counts.residential / denom,
    commercial: counts.commercial / denom,
    industrial: counts.industrial / denom,
  };
}

/**
 * Balance pressure: a healthy city mixes zones. Returns 0..1 where 1 is
 * hopelessly lopsided (all industry, no housing).
 */
export function zoningImbalance(map: CityMap): number {
  const c = countZones(map);
  const total = c.residential + c.commercial + c.industrial;
  if (total < 6) return 0;
  const shares = [c.residential, c.commercial, c.industrial].map((n) => n / total);
  const ideal = 1 / 3;
  const deviation = shares.reduce((acc, s) => acc + Math.abs(s - ideal), 0) / 2;
  return Math.max(0, Math.min(1, deviation));
}

/** Zones touch the tile above/below/left/right (not diagonals). */
export function adjacentTiles(map: CityMap, x: number, y: number): Tile[] {
  const out: Tile[] = [];
  const deltas: Array<[number, number]> = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  for (const [dx, dy] of deltas) {
    const nx = x + dx;
    const ny = y + dy;
    if (nx < 0 || ny < 0 || nx >= CITY_SIZE || ny >= CITY_SIZE) continue;
    const t = map.tiles[ny * CITY_SIZE + nx];
    if (t) out.push(t);
  }
  return out;
}

export function countRoadAdjacent(map: CityMap, x: number, y: number): number {
  return adjacentTiles(map, x, y).filter((t) => t.road || t.buildingId === 'road').length;
}

/** Residents that can live in a residential zone tile (4 per zoned tile). */
export const RESIDENTS_PER_ZONE = 4;

export function zoneCapacity(map: CityMap): number {
  return countZones(map).residential * RESIDENTS_PER_ZONE;
}
