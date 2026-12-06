/**
 * City growth: demand, auto-spawning from painted zones, and building upgrades.
 *
 * The whole simulation is a pure function of the map plus a time step, so it can
 * be tested without a canvas, replayed from a save, and paused by simply not
 * calling it. Every spawn/upgrade is reported as an event so the scene can
 * badge the tile and refresh the economy exactly once.
 */

import { CITY_SIZE, TILE_COUNT, type CityMap, type Tile } from './cityMap';
import {
  LAND_BASE,
  MAX_BUILDING_LEVEL,
  UPGRADE_LAND_REQUIRED,
  landValueAt,
  roadAccess,
  levelMultiplier,
} from './landValue';
import type { ZoneType } from './zones';

/** Building that a zone grows, in palette order of preference. */
export const ZONE_BUILDINGS: Record<ZoneType, string> = {
  residential: 'house',
  commercial: 'market',
  industrial: 'workshop',
};

/** People a house shelters at each level. */
export const HOUSE_CAPACITY = [0, 4, 7, 11] as const;

/** People one service building keeps supplied, per level. */
const SERVICE_REACH: Record<string, number> = {
  market: 45,
  workshop: 60,
};

export interface Demand {
  residential: number;
  commercial: number;
  industrial: number;
}

/** Deterministic per-tile jitter 0.75..1.25 so a whole block does not pop at once. */
function tileJitter(i: number): number {
  const h = (i * 2654435761) >>> 0;
  return 0.75 + ((h % 1000) / 1000) * 0.5;
}

export function houseCapacity(map: CityMap): number {
  let people = 0;
  for (const t of map.tiles) {
    if (t.buildingId !== 'house' || t.anchor === false) continue;
    people += HOUSE_CAPACITY[Math.max(1, Math.min(3, t.level))] ?? 4;
  }
  return people;
}

/** People the city's houses can hold. Used by the People tab and the sim. */
export function cityPopulationFromMap(map: CityMap): number {
  return houseCapacity(map);
}

/**
 * Demand 0..1 per zone.
 *
 * Residential demand follows jobs (people want to be near work); commercial
 * follows population not served by shops; industrial follows the same
 * population because workshops supply the goods those people buy.
 */
export function computeDemand(map: CityMap): Demand {
  let jobs = 0;
  let residents = 0;
  let shops = 0;
  let workshops = 0;
  let zonedRes = 0;
  let zonedCom = 0;
  let zonedInd = 0;

  for (const t of map.tiles) {
    if (t.zone === 'residential') zonedRes++;
    else if (t.zone === 'commercial') zonedCom++;
    else if (t.zone === 'industrial') zonedInd++;
    if (!t.buildingId || t.anchor === false) continue;
    residents +=
      t.buildingId === 'house'
        ? (HOUSE_CAPACITY[Math.max(1, Math.min(3, t.level))] ?? 4)
        : 0;
    if (t.buildingId !== 'house') jobs += t.workerSlots;
    if (t.buildingId === 'market') shops += 1;
    if (t.buildingId === 'workshop') workshops += 1;
  }

  const people = Math.max(residents, 40);
  // Empty lots still create pressure: a painted zone with nothing on it is a
  // promise the city wants kept.
  const housingShortage = Math.max(0, jobs - residents) / Math.max(20, jobs);
  // A settlement with no houses at all still wants them: that is the founding
  // need. Once houses exist, demand follows jobs instead of a permanent floor.
  const founding = residents === 0 ? 0.5 : 0;
  const res = Math.max(founding, housingShortage * 0.85) + Math.min(0.35, zonedRes * 0.01);

  const shopReach = shops * (SERVICE_REACH.market ?? 45);
  const com = Math.max(0, people - shopReach) / Math.max(30, people) + Math.min(0.3, zonedCom * 0.01);

  const workshopReach = workshops * (SERVICE_REACH.workshop ?? 60);
  const ind =
    Math.max(0, people * 0.7 - workshopReach) / Math.max(30, people * 0.7) +
    Math.min(0.3, zonedInd * 0.01);

  const clamp = (v: number): number => Math.max(0, Math.min(1, v));
  return { residential: clamp(res), commercial: clamp(com), industrial: clamp(ind) };
}

export interface GrowthRates {
  /** Spawn progress per second at full demand. */
  spawnPerSecond: number;
  /** Upgrade progress per second at ideal land value. */
  upgradePerSecond: number;
  /** Minimum land value for a zone to grow at all. */
  minSpawnLand: number;
}

export const DEFAULT_GROWTH: GrowthRates = {
  spawnPerSecond: 0.42,
  upgradePerSecond: 0.055,
  minSpawnLand: 30,
};

export interface GrowthEvent {
  kind: 'spawn' | 'upgrade';
  tileIndex: number;
  buildingId: string;
  level: number;
  zone: ZoneType | null;
}

export interface GrowthResult {
  events: GrowthEvent[];
  /** True when a tile changed and the caller should recompute the economy. */
  changed: boolean;
}

/**
 * Advance growth by `dtMs`.
 *
 * Spawning: an empty painted tile grows its zone's building when it has road
 * access, the zone has demand, and the land is not repellent. Progress is per
 * tile and persists in the save, so pausing freezes the city mid-growth.
 *
 * Upgrading: anchored buildings level up when they have road access, the land
 * meets the next level's threshold, and the city is supplied. The house keeps
 * its population gain through HOUSE_CAPACITY.
 */
export function advanceGrowth(
  map: CityMap,
  dtMs: number,
  opts: {
    demand?: Demand;
    supply?: number;
    rates?: Partial<GrowthRates>;
    /** Cap events per call so a long frame cannot spawn a whole district. */
    maxEvents?: number;
  } = {},
): GrowthResult {
  const rates = { ...DEFAULT_GROWTH, ...opts.rates };
  const demand = opts.demand ?? computeDemand(map);
  const supply = Math.max(0, Math.min(1, opts.supply ?? 0.75));
  const dt = Math.max(0, Math.min(500, dtMs)) / 1000;
  const maxEvents = opts.maxEvents ?? 6;
  const events: GrowthEvent[] = [];

  const zoneDemand: Record<ZoneType, number> = {
    residential: demand.residential,
    commercial: demand.commercial,
    industrial: demand.industrial,
  };

  for (const t of map.tiles) {
    if (events.length >= maxEvents) break;
    const x = t.i % CITY_SIZE;
    const y = Math.floor(t.i / CITY_SIZE);
    if (t.terrain === 'water') continue;

    // ---- spawn: empty zoned land grows a building
    if (t.zone && !t.buildingId && !t.road) {
      const d = zoneDemand[t.zone];
      const value = landValueAt(map, x, y);
      const road = roadAccess(map, x, y);
      if (d <= 0.05 || !road || value < rates.minSpawnLand) {
        // Decay slowly so neglected land does not bank progress forever.
        t.spawn = Math.max(0, (t.spawn ?? 0) - dt * 0.05);
        continue;
      }
      // Better land builds faster; the base 46 value is 1x.
      const landFactor = 0.6 + Math.min(1.4, value / LAND_BASE) * 0.6;
      t.spawn = (t.spawn ?? 0) + dt * rates.spawnPerSecond * d * landFactor * tileJitter(t.i);
      if (t.spawn >= 1) {
        t.spawn = 0;
        t.buildingId = ZONE_BUILDINGS[t.zone];
        t.level = 1;
        t.anchor = true;
        t.growth = 0;
        t.workers = 0;
        t.workerSlots = 0;
        events.push({
          kind: 'spawn',
          tileIndex: t.i,
          buildingId: t.buildingId,
          level: 1,
          zone: t.zone,
        });
      }
      continue;
    }

    // ---- upgrade: existing anchors climb toward level 3
    if (!t.buildingId || t.anchor === false) continue;
    if (t.buildingId === 'road') continue;
    if (t.level >= MAX_BUILDING_LEVEL) continue;
    const nextLevel = t.level + 1;
    const required = UPGRADE_LAND_REQUIRED[nextLevel] ?? 999;
    const value = landValueAt(map, x, y);
    if (value < required || !roadAccess(map, x, y) || supply <= 0.15) {
      t.growth = Math.max(0, (t.growth ?? 0) - dt * 0.01);
      continue;
    }
    const landFactor = Math.min(1.6, 0.5 + (value - required) / 30);
    t.growth = (t.growth ?? 0) + dt * rates.upgradePerSecond * landFactor * supply * tileJitter(t.i);
    if (t.growth >= 1) {
      t.growth = 0;
      t.level = Math.min(MAX_BUILDING_LEVEL, nextLevel);
      events.push({
        kind: 'upgrade',
        tileIndex: t.i,
        buildingId: t.buildingId,
        level: t.level,
        zone: t.zone ?? null,
      });
    }
  }

  return { events, changed: events.length > 0 };
}

/** Places a building on its anchor tile and marks its footprint cells. */
export function stampBuilding(
  map: CityMap,
  cells: number[],
  buildingId: string,
  workerSlots: number,
): void {
  cells.forEach((cell, index) => {
    const t = map.tiles[cell];
    if (!t) return;
    t.buildingId = buildingId;
    t.anchor = index === 0;
    t.level = 1;
    t.growth = 0;
    t.spawn = 0;
    t.workerSlots = index === 0 ? workerSlots : 0;
    t.workers = 0;
  });
}

/** Clears a building from every cell of its footprint (anchor lookup). */
export function clearBuilding(map: CityMap, anchorIndex: number): number[] {
  const cleared: number[] = [];
  const anchor = map.tiles[anchorIndex];
  if (!anchor || !anchor.buildingId) return cleared;
  const id = anchor.buildingId;
  for (const t of map.tiles) {
    if (t.buildingId !== id) continue;
    // Only clear contiguous cells around the anchor; the same building id may
    // appear elsewhere in the city, so bound the search by adjacency.
    if (Math.abs(t.i % CITY_SIZE - (anchorIndex % CITY_SIZE)) > 3) continue;
    if (Math.abs(Math.floor(t.i / CITY_SIZE) - Math.floor(anchorIndex / CITY_SIZE)) > 3) continue;
    t.buildingId = null;
    t.anchor = true;
    t.workerSlots = 0;
    t.workers = 0;
    t.level = 1;
    t.growth = 0;
    t.spawn = 0;
    cleared.push(t.i);
  }
  return cleared;
}

/** Anchor tile for a cell (the top-left of its footprint), or null. */
export function anchorOf(map: CityMap, index: number): Tile | null {
  const t = map.tiles[index];
  if (!t?.buildingId) return null;
  if (t.anchor !== false) return t;
  // A filler cell: walk back up to 2 cells left/up to find the anchor.
  const x = index % CITY_SIZE;
  const y = Math.floor(index / CITY_SIZE);
  for (let dy = 0; dy <= 2; dy++) {
    for (let dx = 0; dx <= 2; dx++) {
      const nx = x - dx;
      const ny = y - dy;
      if (nx < 0 || ny < 0) continue;
      const cand = map.tiles[ny * CITY_SIZE + nx];
      if (cand?.buildingId === t.buildingId && cand.anchor !== false) return cand;
    }
  }
  return t;
}

/** Yield multiplier hooks so output scales with level without touching data. */
export function levelOutput(level: number): number {
  return levelMultiplier(level);
}

/** Empty-grid helper for tests and for the spawn preview. */
export function emptyGridCheck(map: CityMap): boolean {
  return map.tiles.length === TILE_COUNT;
}

export { TILE_COUNT, CITY_SIZE };
