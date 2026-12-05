/**
 * City economy: placement rules, adjacency, worker output, happiness.
 * Pure functions over plain data so every number on the HUD is testable.
 */

import { CITY_SIZE, TILE_COUNT, type CityMap, type Tile } from './cityMap';
import type { BuildingsData } from '../data/schemas';
import type { ResourceKey, ResourcePool } from './state';

export type BuildingDef = BuildingsData['buildings'][number];
export type AdjacencyDef = BuildingDef['adjacency'][number];

export interface CityEconomy {
  production: ResourcePool;
  /** Per-building contributions, for the sheet + debugging. */
  byBuilding: Array<{ tileIndex: number; buildingId: string; output: ResourcePool; adjacencyBonus: ResourcePool }>;
  employed: number;
  idle: number;
  workerSlots: number;
  /** Happiness 0..100 (stub: no downstream effects yet). */
  happiness: number;
  foodSurplus: number;
  templeCoverage: number;
  unrest: number;
}

const ZERO: ResourcePool = { food: 0, coin: 0, manpower: 0, influence: 0 };

function emptyPool(): ResourcePool {
  return { ...ZERO };
}

function addInto(target: ResourcePool, add: ResourcePool, times = 1): void {
  target.food += add.food * times;
  target.coin += add.coin * times;
  target.manpower += add.manpower * times;
  target.influence += add.influence * times;
}

export function buildingById(defs: BuildingsData, id: string): BuildingDef | undefined {
  return defs.buildings.find((b) => b.id === id);
}

export function footprintOf(def: BuildingDef): Array<[number, number]> {
  const [w, h] = def.footprint;
  const cells: Array<[number, number]> = [];
  for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) cells.push([dx, dy]);
  return cells;
}

/** Can a building be placed with its anchor at (x, y)? */
export function canPlace(
  map: CityMap,
  defs: BuildingsData,
  buildingId: string,
  x: number,
  y: number,
): { ok: boolean; reason?: string; cells: number[] } {
  const def = buildingById(defs, buildingId);
  if (!def) return { ok: false, reason: 'Unknown building', cells: [] };
  const [w, h] = def.footprint;
  if (x < 0 || y < 0 || x + w > CITY_SIZE || y + h > CITY_SIZE) {
    return { ok: false, reason: 'Outside the city limits', cells: [] };
  }
  const cells: number[] = [];
  for (let dy = 0; dy < h; dy++) {
    for (let dx = 0; dx < w; dx++) {
      const t = map.tiles[(y + dy) * CITY_SIZE + (x + dx)];
      if (!t) return { ok: false, reason: 'Invalid tile', cells: [] };
      if (t.terrain === 'water') return { ok: false, reason: 'Cannot build on water', cells: [] };
      if (t.buildingId) return { ok: false, reason: 'Tile already occupied', cells: [] };
      if (t.road) return { ok: false, reason: 'A road is in the way', cells: [] };
      cells.push(t.i);
    }
  }
  return { ok: true, cells };
}

export function canPlaceRoad(map: CityMap, x: number, y: number): { ok: boolean; reason?: string; cells: number[] } {
  if (x < 0 || y < 0 || x >= CITY_SIZE || y >= CITY_SIZE) {
    return { ok: false, reason: 'Outside the city limits', cells: [] };
  }
  const t = map.tiles[y * CITY_SIZE + x];
  if (!t) return { ok: false, reason: 'Invalid tile', cells: [] };
  if (t.terrain === 'water') return { ok: false, reason: 'Roads cannot cross water', cells: [] };
  if (t.buildingId) return { ok: false, reason: 'Tile occupied by a building', cells: [] };
  if (t.road) return { ok: false, reason: 'Already a road', cells: [] };
  return { ok: true, cells: [t.i] };
}

export function hasNeighbor(
  map: CityMap,
  x: number,
  y: number,
  predicate: (t: Tile) => boolean,
): boolean {
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (dx === 0 && dy === 0) continue;
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= CITY_SIZE || ny >= CITY_SIZE) continue;
      const t = map.tiles[ny * CITY_SIZE + nx];
      if (t && predicate(t)) return true;
    }
  }
  return false;
}

/** Adjacency rule matching for a tile. */
function adjacencyBonusFor(
  map: CityMap,
  def: BuildingDef,
  anchorX: number,
  anchorY: number,
): ResourcePool {
  const bonus = emptyPool();
  for (const rule of def.adjacency) {
    const near = rule.near;
    const matched = hasNeighbor(map, anchorX, anchorY, (t) => {
      switch (near) {
        case 'water':
          return t.terrain === 'water';
        case 'road':
          return t.road || t.buildingId === 'road';
        case 'temple':
          return t.buildingId === 'temple';
        case 'market':
          return t.buildingId === 'market';
        case 'wall':
          return t.buildingId === 'wall';
        case 'academy':
          return t.buildingId === 'academy';
        default:
          return false;
      }
    });
    if (matched) bonus[rule.yield] += rule.amount;
  }
  return bonus;
}

export function computeEconomy(
  map: CityMap,
  defs: BuildingsData,
  opts: { warExhaustion?: number } = {},
): CityEconomy {
  const production = emptyPool();
  const byBuilding: CityEconomy['byBuilding'] = [];
  let employed = 0;
  let slots = 0;
  let temples = 0;
  let houses = 0;

  for (let i = 0; i < map.tiles.length; i++) {
    const t = map.tiles[i];
    if (!t) continue;
    if (t.buildingId === 'temple') temples++;
    if (t.buildingId === 'house') houses++;
    if (!t.buildingId) continue;
    const def = buildingById(defs, t.buildingId);
    if (!def) continue;

    const adj = adjacencyBonusFor(map, def, t.i % CITY_SIZE, Math.floor(t.i / CITY_SIZE));
    const output = { ...def.effects };
    // Worker bonus: +50% of base production when fully staffed (v1 rule).
    const slotCount = def.workers;
    slots += slotCount;
    employed += Math.min(t.workers, slotCount);
    const staffing = slotCount === 0 ? 1 : Math.min(1, t.workers / slotCount);
    const workerBonus: ResourcePool = { ...ZERO };
    if (slotCount > 0 && staffing > 0) {
      for (const k of ['food', 'coin', 'manpower', 'influence'] as ResourceKey[]) {
        workerBonus[k] = Math.round(output[k] * staffing * 0.5);
      }
    }
    addInto(production, output);
    addInto(production, workerBonus);
    addInto(production, adj);
    byBuilding.push({ tileIndex: i, buildingId: def.id, output, adjacencyBonus: adj });
  }

  const totalSlots = Math.max(slots, employed);
  const idle = Math.max(0, 1); // placeholder, replaced by caller pop math
  void idle;

  const foodSurplus = production.food;
  // Temple coverage: 1 temple per 12 tiles = full coverage.
  const templeCoverage = Math.min(1, temples / Math.max(1, houses / 6 || 1));
  const warExhaustion = opts.warExhaustion ?? 0;
  const unrest = Math.max(0, -foodSurplus * 4 + (1 - templeCoverage) * 20 + warExhaustion * 30);
  const happiness = Math.max(0, Math.min(100, 60 + templeCoverage * 25 + Math.min(20, foodSurplus * 3) - unrest));

  return {
    production,
    byBuilding,
    employed,
    idle: 0,
    workerSlots: totalSlots,
    happiness: Math.round(happiness),
    foodSurplus,
    templeCoverage,
    unrest: Math.round(unrest),
  };
}

export function totalTilesUsed(map: CityMap): number {
  let used = 0;
  for (const t of map.tiles) {
    if (t.buildingId || t.road) used++;
  }
  return used;
}

export type { Tile };
export { TILE_COUNT };
