/**
 * Starting political map.
 *
 * The map screen used to open on empty land apart from eight capital cities.
 * Now it opens on the world as it was: data/historical_borders.json is walked
 * to the snapshot at or before the start year, and every region it names gets
 * an owner, a capital (if the civ has one) and a small garrison.
 *
 * This is the only place historical borders enter game state. After the first
 * turn the normal rules take over — the AI may expand, the player may conquer —
 * so the map stays dynamic instead of being a static painting.
 */

import { Rng } from '../core/rng';
import type { MaterialPool } from './state';
import { depositsFor, startingStore } from './materials';
import { generateCityMap, seedStarterTown } from './cityMap';
import { averageMorale } from './rules';
import type { GameState, OwnerId, RegionState, Stack } from './state';
import type { HistoricalBorders } from './history';
import type { BuildingsData, CivsData, PlacesData, RecipesData, UnitsData, WorldData } from '../data/schemas';

export interface SeedingInput {
  borders: HistoricalBorders;
  world: WorldData;
  places: PlacesData;
  civs: CivsData;
  buildings: BuildingsData;
  materials: RecipesData;
  units: UnitsData;
  /** Region -> owner from historicalMap(), plus one for the player's seat. */
  owners: Record<string, string | null>;
  playerCivId: OwnerId;
  /** The player's chosen homeland, claimed for them even though it is unowned. */
  playerRegionId?: string;
  rng: Rng;
  date: { year: number };
}

export interface SeedingResult {
  regions: Record<string, RegionState>;
  cities: GameState['cities'];
  stacks: Stack[];
  activeCivs: string[];
  /** Civ ids that are not playable civs but hold land in this era. */
  extraCivs: string[];
}

/** Rival colours for civs that only exist in the historical file. */
export function civColor(
  borders: HistoricalBorders,
  civs: CivsData,
  civId: string,
): string {
  const authored = civs.civs.find((c) => c.id === civId);
  if (authored) return authored.color;
  return borders.civs[civId]?.color ?? '#8f7a5c';
}

export function civName(
  borders: HistoricalBorders,
  civs: CivsData,
  civId: string,
): string {
  const authored = civs.civs.find((c) => c.id === civId);
  if (authored) return authored.name;
  return borders.civs[civId]?.name ?? civId;
}

function makeCity(
  input: SeedingInput,
  id: string,
  name: string,
  regionId: string,
  owner: OwnerId,
  biome: string,
  population: number,
): GameState['cities'][string] {
  const deposits: Partial<MaterialPool> = depositsFor(input.materials, regionId, biome);
  return {
    id,
    name,
    regionId,
    deposits,
    materials: startingStore(deposits),
    foundedTurn: 0,
    isValidated: true,
    // The player's own capital opens as a small town; rivals are seeded the
    // same way so the map is consistent whichever seat you take.
    map: seedStarterTown(generateCityMap(id, biome), population),
    population,
    owner,
  };
}

/**
 * The capital of a civ: the region that civ was authored with if it holds it,
 * otherwise its first holding. Returns null when the civ holds nothing.
 */
function capitalFor(
  input: SeedingInput,
  civId: string,
  holdings: string[],
): string | null {
  if (holdings.length === 0) return null;
  const authored = input.borders.civs[civId]?.capital;
  if (authored && holdings.includes(authored)) return authored;
  return holdings[0] ?? null;
}

/** Seed political ownership, capitals and garrisons. */
export function seedHistoricalWorld(input: SeedingInput): SeedingResult {
  const { rng } = input;
  const regions: Record<string, RegionState> = {};
  for (const region of input.world.regions) {
    const owner = input.owners[region.id] ?? null;
    regions[region.id] = { owner, cityId: null };
  }

  // The player's seat is claimed, so founding there is legal from turn one.
  if (input.playerRegionId) {
    regions[input.playerRegionId] = { owner: input.playerCivId, cityId: null };
  }

  const byOwner = new Map<string, string[]>();
  for (const [regionId, region] of Object.entries(regions)) {
    const owner = region.owner;
    if (!owner) continue;
    const list = byOwner.get(owner) ?? [];
    list.push(regionId);
    byOwner.set(owner, list);
  }

  const cities: GameState['cities'] = {};
  const stacks: Stack[] = [];
  const activeCivs: string[] = [];
  const extraCivs: string[] = [];

  for (const [civId, holdings] of byOwner) {
    const isPlayer = civId === input.playerCivId;
    // An inherited people keeps its capital city; a synthetic free-play realm
    // founds its own later, so it gets no city here.
    const isAuthoredPeople = input.civs.civs.some((c) => c.id === civId);
    if (isPlayer && !isAuthoredPeople) continue;
    if (!isPlayer) {
      activeCivs.push(civId);
      if (!isAuthoredPeople) extraCivs.push(civId);
    }

    const capital = capitalFor(input, civId, holdings);
    if (!capital) continue;

    const region = input.world.regions.find((r) => r.id === capital);
    const anchor = input.places.places.find((p) => p.regionId === capital);
    const cityId = `city_${capital}_${rng.int(100000, 999999)}`;
    cities[cityId] = makeCity(
      input,
      cityId,
      anchor?.name ?? region?.name ?? capital,
      capital,
      civId,
      region?.biome ?? 'fertile',
      // Empires start urban; a capital is not a village.
      Math.round(40 + Math.min(12, holdings.length) * 4),
    );
    regions[capital] = { owner: civId, cityId };

    // One small garrison per major power, so the map has armies on it.
    const unit = input.units.units.find((u) => u.requiresResearch === 'none') ?? input.units.units[0];
    if (unit) {
      const units = { [unit.id]: Math.max(1, Math.min(4, 1 + Math.floor(holdings.length / 4))) };
      stacks.push({
        id: `stack_${capital}_${rng.int(100000, 999999)}`,
        owner: civId,
        regionId: capital,
        units,
        morale: averageMorale(input, units),
        movedThisTurn: false,
      });
    }
  }

  return { regions, cities, stacks, activeCivs, extraCivs };
}

