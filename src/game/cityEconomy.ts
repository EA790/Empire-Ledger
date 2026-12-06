/**
 * City economy: placement rules, adjacency, worker output, happiness.
 * Pure functions over plain data so every number on the HUD is testable.
 */

import { CITY_SIZE, TILE_COUNT, type CityMap, type Tile } from './cityMap';
import type { BuildingsData } from '../data/schemas';
import type { ResourceKey, ResourcePool } from './state';
import { landValueAt, levelMultiplier, taxBonusFor } from './landValue';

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
  /** Mean land value of built-up tiles, 0..100. Drives growth + tax. */
  landValue: number;
  /** Extra coin per turn from high-value land, already inside production. */
  taxBonus: number;
  /** Buildings at each level, for the HUD. */
  levels: { one: number; two: number; three: number };
  /** Research Points per turn from academies and temples. */
  researchPoints: number;
  /** Crafting stations the city can staff, from workshop levels. */
  stations: string[];
  /** Scholars and priests feeding the RP trickle. */
  scholars: number;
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
  let taxBonus = 0;
  let landTotal = 0;
  let landCount = 0;
  const levels = { one: 0, two: 0, three: 0 };
  let researchPoints = 0;
  let scholars = 0;
  const stations = new Set<string>();

  for (let i = 0; i < map.tiles.length; i++) {
    const t = map.tiles[i];
    if (!t) continue;
    const x = t.i % CITY_SIZE;
    const y = Math.floor(t.i / CITY_SIZE);
    if (t.buildingId === 'temple' && t.anchor !== false) temples++;
    if (t.buildingId === 'house' && t.anchor !== false) houses++;

    // Research Points: an academy is the engine, a temple a slow trickle.
    // Both scale with level and with how well they are staffed, because a
    // half-empty academy should not read as a full one.
    if ((t.buildingId === 'academy' || t.buildingId === 'temple') && t.anchor !== false) {
      const def = buildingById(defs, t.buildingId);
      const lvl = Math.max(1, Math.min(3, t.level || 1));
      const staff = def && def.workers > 0 ? Math.min(1, t.workers / def.workers) : 1;
      const seat = def?.workers ?? 0;
      if (t.buildingId === 'academy') {
        researchPoints += Math.round((2 + seat * 1.2) * lvl * staff);
        scholars += Math.round(seat * staff);
      } else {
        researchPoints += Math.round(0.6 * lvl * (0.5 + staff * 0.5));
        scholars += Math.round(staff);
      }
    }

    // A workshop is the town's general industry. Its level gates the tools:
    // a kiln at level 1, a forge at 2, a smithy at 3.
    if (t.buildingId === 'workshop' && t.anchor !== false) {
      const lvl = Math.max(1, Math.min(3, t.level || 1));
      stations.add('workshop');
      if (lvl >= 1) stations.add('kiln');
      if (lvl >= 2) stations.add('forge');
      if (lvl >= 3) stations.add('smithy');
    }
    if (!t.buildingId || t.anchor === false) continue;
    const def = buildingById(defs, t.buildingId);
    if (!def) continue;

    const level = Math.max(1, Math.min(3, t.level || 1));
    if (level === 1) levels.one++;
    else if (level === 2) levels.two++;
    else levels.three++;

    const adj = adjacencyBonusFor(map, def, x, y);
    const mult = levelMultiplier(level);
    const output = { ...def.effects };
    for (const k of ['food', 'coin', 'manpower', 'influence'] as ResourceKey[]) {
      output[k] = Math.round(output[k] * mult);
    }

    // Tax on desirable land: only above the neutral line, so a bare map is
    // unchanged and the bonus always reads as a gain the player earned.
    const land = landValueAt(map, x, y);
    const tax = taxBonusFor(output.coin, land);
    taxBonus += tax;
    landTotal += land;
    landCount++;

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
    if (tax > 0) production.coin += tax;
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
    landValue: landCount === 0 ? 0 : Math.round(landTotal / landCount),
    taxBonus,
    levels,
    researchPoints,
    stations: [...stations],
    scholars,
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
