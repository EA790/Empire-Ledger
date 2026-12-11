/**
 * City tile model + deterministic city generation. Plain data only, so a city
 * serializes with the rest of the game state.
 *
 * Coordinates are grid coords, 0..CITY_SIZE-1 on both axes.
 */

import { Rng } from '../core/rng';

export const CITY_SIZE = 24;
export const TILE_COUNT = CITY_SIZE * CITY_SIZE;

export type Terrain = 'grass' | 'sand' | 'stone' | 'water';

/** Player-painted land use. See game/zones.ts for the rules. */
export type Zone = 'residential' | 'commercial' | 'industrial';

export interface Tile {
  /** Grid index, same as y * CITY_SIZE + x. */
  i: number;
  terrain: Terrain;
  buildingId: string | null;
  road: boolean;
  /** Painted zone, or null. */
  zone?: Zone | null;
  /** Base worker slots for the tile's building (authoritative copy in JSON). */
  workerSlots: number;
  /** How many workers are currently assigned. */
  workers: number;
  /** Building level 1..3; raises output and, for houses, population. */
  level: number;
  /**
   * True on the tile that owns a multi-tile building (sprite, output, sheet).
   * Filler cells of a 2x1 market are false so the footprint produces once.
   * Absent on older saves; treated as true.
   */
  anchor?: boolean;
  /** 0..1 progress toward the next building level. */
  growth?: number;
  /** 0..1 progress toward a painted zone spawning its building. */
  spawn?: number;
}

export interface CityMap {
  size: number;
  tiles: Tile[];
}

export function tileIndex(x: number, y: number): number {
  return y * CITY_SIZE + x;
}

export function inBounds(x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < CITY_SIZE && y < CITY_SIZE;
}

export function tileAt(map: CityMap, x: number, y: number): Tile | null {
  if (!inBounds(x, y)) return null;
  return map.tiles[tileIndex(x, y)] ?? null;
}

export function makeTile(x: number, y: number, terrain: Terrain): Tile {
  return {
    i: tileIndex(x, y),
    terrain,
    buildingId: null,
    road: false,
    zone: null,
    workerSlots: 0,
    workers: 0,
    level: 1,
    anchor: true,
    growth: 0,
    spawn: 0,
  };
}

/**
 * Generates a city map from the region's biome. Deterministic for a seed.
 * A river runs through the middle band, water pockets vary by biome, and
 * everything else is grass/sand/stone.
 */
export function generateCityMap(seed: string, biome: string): CityMap {
  const rng = new Rng(`city:${seed}:${biome}`);
  const tiles: Tile[] = new Array(TILE_COUNT);

  // River: a wandering row, near the middle, with a couple of tiles width.
  const riverRow = 10 + rng.int(-2, 3);
  const drift = rng.int(-1, 1);
  for (let x = 0; x < CITY_SIZE; x++) {
    const row = Math.max(2, Math.min(CITY_SIZE - 3, riverRow + (x > 12 ? drift : 0)));
    const width = rng.chance(0.35) ? 2 : 1;
    for (let w = 0; w < width; w++) {
      const y = row + w;
      if (y < CITY_SIZE) tiles[tileIndex(x, y)] = makeTile(x, y, 'water');
    }
  }

  const waterBias = biome === 'river' || biome === 'coast' ? 0.16 : 0.05;
  const sandBias = biome === 'desert' ? 0.55 : biome === 'steppe' ? 0.2 : 0.06;
  const stoneBias = biome === 'mountain' ? 0.42 : 0.08;

  for (let y = 0; y < CITY_SIZE; y++) {
    for (let x = 0; x < CITY_SIZE; x++) {
      const i = tileIndex(x, y);
      if (tiles[i]) continue;
      const roll = rng.next();
      let terrain: Terrain = 'grass';
      if (roll < waterBias) terrain = 'water';
      else if (roll < waterBias + sandBias) terrain = 'sand';
      else if (roll < waterBias + sandBias + stoneBias) terrain = 'stone';
      tiles[i] = makeTile(x, y, terrain);
    }
  }

  return { size: CITY_SIZE, tiles };
}

/** Ensures a loaded save has all tiles (forward compatibility). */
export function normalizeCityMap(map: CityMap): CityMap {
  for (const t of map.tiles) {
    if (t.zone === undefined) t.zone = null;
    if (t.anchor === undefined) t.anchor = true;
    if (t.growth === undefined) t.growth = 0;
    if (t.spawn === undefined) t.spawn = 0;
    if (!t.level || t.level < 1) t.level = 1;
  }
  if (map.tiles.length === TILE_COUNT) return map;
  const tiles = map.tiles.slice(0, TILE_COUNT);
  for (let i = tiles.length; i < TILE_COUNT; i++) {
    tiles[i] = makeTile(i % CITY_SIZE, Math.floor(i / CITY_SIZE), 'grass');
  }
  return { size: CITY_SIZE, tiles };
}

/**
 * Stamp a small township onto a fresh city map.
 *
 * A new capital otherwise opens as bare terrain, which reads as a bug rather
 * than a frontier. This lays a crossroads and a handful of buildings on the
 * driest patch nearest the middle, so the first thing a player sees is a town
 * they can extend. Deterministic: the layout is fixed, not random.
 */
export function seedStarterTown(map: CityMap, population: number): CityMap {
  const dry = (x: number, y: number): boolean => {
    const t = tileAt(map, x, y);
    return !!t && t.terrain !== 'water';
  };

  // Find the 5x5 dry block closest to the map centre.
  let best: { x: number; y: number; d: number } | null = null;
  for (let y = 2; y < CITY_SIZE - 2; y++) {
    for (let x = 2; x < CITY_SIZE - 2; x++) {
      let ok = true;
      for (let dy = -2; dy <= 2 && ok; dy++) {
        for (let dx = -2; dx <= 2 && ok; dx++) if (!dry(x + dx, y + dy)) ok = false;
      }
      if (!ok) continue;
      const d = Math.hypot(x - (CITY_SIZE - 1) / 2, y - (CITY_SIZE - 1) / 2);
      if (!best || d < best.d) best = { x, y, d };
    }
  }
  if (!best) return map;

  const cx = best.x;
  const cy = best.y;
  const put = (x: number, y: number, id: string): void => {
    const t = tileAt(map, x, y);
    if (!t || t.terrain === 'water' || t.buildingId) return;
    t.buildingId = id;
    t.anchor = true;
  };

  // Crossroads through the town centre.
  for (let i = -2; i <= 2; i++) {
    put(cx + i, cy, 'road');
    put(cx, cy + i, 'road');
  }

  put(cx - 1, cy - 1, 'house');
  put(cx + 1, cy - 1, 'house');
  put(cx - 1, cy + 1, 'farm');
  put(cx + 1, cy + 1, 'market');
  if (population >= 120) put(cx + 2, cy - 1, 'house');
  if (population >= 180) put(cx - 2, cy + 1, 'workshop');
  return map;
}
