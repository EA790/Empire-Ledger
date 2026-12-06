/**
 * Land value: how desirable a tile is to live or trade on.
 *
 * Pure function of the map. Each tile scores 0..100 from the things around it:
 * water, temples and monuments raise it; industry, workshops and missing roads
 * lower it. Growth and tax both read this, so the number the player sees on a
 * tile is the same number the simulation uses.
 */

import { CITY_SIZE, type CityMap, type Tile } from './cityMap';

export const LAND_MIN = 0;
export const LAND_MAX = 100;
/** Neutral ground: no amenities, no nuisances, road access. */
export const LAND_BASE = 46;

export interface LandValueBreakdown {
  value: number;
  water: number;
  monument: number;
  temple: number;
  market: number;
  industry: number;
  road: number;
}

export function isWater(map: CityMap, x: number, y: number): boolean {
  if (x < 0 || y < 0 || x >= CITY_SIZE || y >= CITY_SIZE) return false;
  return map.tiles[y * CITY_SIZE + x]?.terrain === 'water';
}

export function hasRoad(map: CityMap, x: number, y: number): boolean {
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (dx === 0 && dy === 0) continue;
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= CITY_SIZE || ny >= CITY_SIZE) continue;
      const t = map.tiles[ny * CITY_SIZE + nx];
      if (t && (t.road || t.buildingId === 'road')) return true;
    }
  }
  return false;
}

/** Road frontage a builder can use: the tile itself or any of its 8 neighbours. */
export function roadAccess(map: CityMap, x: number, y: number): boolean {
  const self = map.tiles[y * CITY_SIZE + x];
  if (self && (self.road || self.buildingId === 'road')) return true;
  return hasRoad(map, x, y);
}

/**
 * Distance to the nearest tile matching `match`, up to `max` (Chebyshev, so it
 * matches the isometric footprint of a building).
 */
function nearest(
  map: CityMap,
  x: number,
  y: number,
  max: number,
  match: (t: Tile) => boolean,
): number {
  for (let r = 1; r <= max; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= CITY_SIZE || ny >= CITY_SIZE) continue;
        const t = map.tiles[ny * CITY_SIZE + nx];
        if (t && match(t)) return r;
      }
    }
  }
  return 0;
}

/** Falloff: full strength next door, fading to 0 at `max`. */
function falloff(distance: number, max: number): number {
  if (distance <= 0 || distance > max) return 0;
  return 1 - (distance - 1) / max;
}

export function landValueBreakdown(map: CityMap, x: number, y: number): LandValueBreakdown {
  const out: LandValueBreakdown = {
    value: 0,
    water: 0,
    monument: 0,
    temple: 0,
    market: 0,
    industry: 0,
    road: 0,
  };
  if (x < 0 || y < 0 || x >= CITY_SIZE || y >= CITY_SIZE) return out;
  const tile = map.tiles[y * CITY_SIZE + x];
  if (!tile) return out;

  // Terrain itself: sand and bare rock are less comfortable than grass.
  const terrainBase = tile.terrain === 'sand' ? -6 : tile.terrain === 'stone' ? -4 : 0;

  const water = nearest(map, x, y, 4, (t) => t.terrain === 'water');
  out.water = water ? Math.round(16 * falloff(water, 4)) : 0;

  const monument = nearest(map, x, y, 5, (t) => t.buildingId === 'monument');
  out.monument = monument ? Math.round(20 * falloff(monument, 5)) : 0;

  const temple = nearest(map, x, y, 4, (t) => t.buildingId === 'temple');
  out.temple = temple ? Math.round(11 * falloff(temple, 4)) : 0;

  const market = nearest(map, x, y, 3, (t) => t.buildingId === 'market');
  out.market = market ? Math.round(7 * falloff(market, 3)) : 0;

  // Pollution: every industrial tile and workshop within 3 tiles contributes.
  const industry = nearest(map, x, y, 3, (t) => t.zone === 'industrial' || t.buildingId === 'workshop');
  const industrialTiles = countNearby(
    map,
    x,
    y,
    3,
    (t) => t.zone === 'industrial' || t.buildingId === 'workshop',
  );
  out.industry = -(industry ? Math.round(10 * falloff(industry, 3)) : 0) - industrialTiles * 2;

  out.road = roadAccess(map, x, y) ? 6 : -12;

  const raw =
    LAND_BASE +
    terrainBase +
    out.water +
    out.monument +
    out.temple +
    out.market +
    out.industry +
    out.road;
  out.value = Math.max(LAND_MIN, Math.min(LAND_MAX, Math.round(raw)));
  return out;
}

function countNearby(
  map: CityMap,
  x: number,
  y: number,
  radius: number,
  match: (t: Tile) => boolean,
): number {
  let n = 0;
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      if (dx === 0 && dy === 0) continue;
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= CITY_SIZE || ny >= CITY_SIZE) continue;
      const t = map.tiles[ny * CITY_SIZE + nx];
      if (t && match(t)) n++;
    }
  }
  return n;
}

export function landValueAt(map: CityMap, x: number, y: number): number {
  return landValueBreakdown(map, x, y).value;
}

/** One pass over the grid, for rendering and for the growth tick. */
export function landValueMap(map: CityMap): Uint8Array {
  const out = new Uint8Array(CITY_SIZE * CITY_SIZE);
  for (let y = 0; y < CITY_SIZE; y++) {
    for (let x = 0; x < CITY_SIZE; x++) {
      out[y * CITY_SIZE + x] = landValueAt(map, x, y);
    }
  }
  return out;
}

/** Average land value of the zoned, built-up land; 0 when there is none yet. */
export function averageLandValue(map: CityMap): number {
  let total = 0;
  let count = 0;
  for (const t of map.tiles) {
    if (t.terrain === 'water') continue;
    if (!t.zone && !t.buildingId && !t.road) continue;
    total += landValueAt(map, t.i % CITY_SIZE, Math.floor(t.i / CITY_SIZE));
    count++;
  }
  return count === 0 ? 0 : Math.round(total / count);
}

/**
 * Tax: high-value land pays more, but only above the neutral line. Kept as a
 * separate additive term so a bare map still produces exactly its base yield.
 */
export function taxBonusFor(coinOutput: number, landValue: number): number {
  if (coinOutput <= 0 || landValue <= LAND_BASE) return 0;
  const lift = (landValue - LAND_BASE) / (LAND_MAX - LAND_BASE); // 0..1
  return Math.round(coinOutput * lift * 0.6);
}

/** Upgrade gates. Level 2 needs good land; level 3 needs excellent land. */
export const UPGRADE_LAND_REQUIRED: Record<number, number> = {
  2: 55,
  3: 72,
};

export const MAX_BUILDING_LEVEL = 3;

/** Output multiplier for a building level: 1x, 1.5x, 2x. */
export function levelMultiplier(level: number): number {
  return 1 + (Math.max(1, Math.min(MAX_BUILDING_LEVEL, level)) - 1) * 0.5;
}
