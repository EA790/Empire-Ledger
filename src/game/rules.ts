/**
 * Pure state transitions: create, found, research, raise/move armies, advance
 * a turn, check victory. Everything takes and returns plain data so it is
 * trivially testable and saveable.
 */

import { addSeasons } from '../core/histDate';
import { generateCityMap } from './cityMap';
import { computeEconomy } from './cityEconomy';
import { houseCapacity } from './growth';
import { Rng, type RngState } from '../core/rng';
import type { WorldData, PlacesData, CivsData } from '../data/schemas';
import type { UnitsData, ResearchData, ErasData, BuildingsData, RecipesData } from '../data/schemas';
import { depositsFor, startingStore } from './materials';
import {
  FOUNDING_COST,
  NO_INCOME,
  RESOURCE_KEYS,
  totalUnits,
  type GameMode,
  type GameState,
  type ResourcePool,
  type Stack,
  type WinCondition,
  type OwnerId,
} from './state';

import { STARTING_RESEARCH_POINTS } from './state';
import { historicalMap, type HistoricalBorders } from './history';
import { civColor, civName as historicalName, seedHistoricalWorld } from './historicalSeed';
import { resourcesFor, type CharacterSheet } from './talents';

export const STARTING_RESOURCES: ResourcePool = {
  food: 120,
  coin: 260,
  manpower: 60,
  influence: 0,
};

/** Per-region, per-turn trickle for AI civs so they can field armies. */
export const AI_TRICKLE: ResourcePool = { food: 0, coin: 6, manpower: 3, influence: 0 };
/** AI stack upkeep per unit per turn, in coin. */
export const AI_UPKEEP_PER_UNIT = 1;

export function eraForYear(eras: ErasData, year: number): string {
  // HistDate has no year 0; treat 0 as 1 CE-ish for era math.
  const y = year === 0 ? 1 : year;
  for (const era of eras.eras) {
    if (y >= era.startYear && y < era.endYear) return era.id;
  }
  return y < eras.eras[0]!.startYear ? eras.eras[0]!.id : eras.eras[eras.eras.length - 1]!.id;
}

function zero(): ResourcePool {
  return { ...NO_INCOME };
}

export interface RulesData {
  historical_borders: HistoricalBorders;
  world: WorldData;
  places: PlacesData;
  civs: CivsData;
  units: UnitsData;
  research: ResearchData;
  eras: ErasData;
  buildings: BuildingsData;
  adjacency: { adjacency: Record<string, string[]> };
  materials: RecipesData;
}

export interface NewGameOptions {
  seed: string;
  mode?: GameMode;
  startDate: { year: number; season: number };
  /** The player's chosen homeland. Claimed but not yet urbanised. */
  startedRegionId?: string;
  eraId?: string;
  playerName?: string;
  win?: WinCondition;
  playerCivId?: OwnerId;
  /**
   * Start with nothing: no people, no coin, no food. The player must travel to
   * neighbouring cities and recruit before they can found anything.
   */
  founding?: boolean;
  /** Opening stock, used when an existing people is chosen in Free Play. */
  startResources?: ResourcePool;
  /** Free Play talent/trait sheet; its modifiers seed stats and resources. */
  sheet?: CharacterSheet;
}

/**
 * Start a game on the world as it really was.
 *
 * historical_borders.json is resolved at the start year, every named region
 * gets an owner, and major powers get a capital city plus a small garrison.
 * The player starts with their chosen region claimed and nothing else: the
 * empire is built, not granted.
 */
export function createGame(
  data: RulesData,
  opts: NewGameOptions,
): GameState {
  const rng = new Rng(opts.seed);
  const { world } = data;

  const historical = historicalMap(
    data.historical_borders,
    opts.startDate.year,
    world.regions.map((r) => r.id),
  );

  const playerCivId = opts.playerCivId ?? 'player';
  const seeded = seedHistoricalWorld({
    borders: data.historical_borders,
    world,
    places: data.places,
    civs: data.civs,
    buildings: data.buildings,
    materials: data.materials,
    units: data.units,
    owners: historical.owners,
    playerCivId,
    playerRegionId: opts.startedRegionId,
    rng,
    date: opts.startDate,
  });

  // The player's own region must not count as a rival holding.
  const activeCivs = seeded.activeCivs.filter((c) => c !== playerCivId);

  const state: GameState = {
    version: 6,
    seed: opts.seed,
    mode: opts.mode ?? 'free',
    turn: 0,
    date: { year: opts.startDate.year, season: opts.startDate.season as 0 | 1 | 2 | 3 },
    player: { civId: playerCivId, name: opts.playerName ?? 'Your Realm', color: '#d9a441' },
    // A new people begins with nothing at all; an inherited empire begins with
    // the era strength published for it in civs.json.
    resources: opts.founding
      ? {
          food: 0,
          coin: opts.sheet ? resourcesFor(opts.sheet).coin : 0,
          manpower: 0,
          influence: opts.sheet ? resourcesFor(opts.sheet).influence : 0,
        }
      : {
          ...(opts.startResources ?? STARTING_RESOURCES),
          ...(opts.sheet ? { influence: resourcesFor(opts.sheet).influence } : {}),
        },
    income: { ...NO_INCOME },
    researchPoints: STARTING_RESEARCH_POINTS,
    researchIncome: 0,
    craftQueue: [],
    regions: seeded.regions,
    cities: seeded.cities,
    stacks: seeded.stacks,
    research: { completed: [] },
    diplomacy: Object.fromEntries(activeCivs.map((c) => [c, 'peace' as const])),
    win: opts.win ?? { kind: 'sandbox', target: 0 },
    ...(opts.founding
      ? { flags: { founding: true }, journey: { toRegionId: '', seasonsLeft: 0, supplies: 4 } }
      : {}),
    winAchievedTurn: null,
    flags: { historicalSnapshot: true },
    rng: rng.getState(),
    eraId: opts.eraId ?? eraForYear(data.eras, opts.startDate.year),
    activeCivs,
    ...(opts.sheet ? { sheet: opts.sheet } : {}),
  };
  return recomputeIncome(state, data);
}

/**
 * Claim the player's seat at game start. Called from the map's "choose your
 * country" step: the region becomes the player's, empty, ready to found a city.
 * Refuses land already held by a rival so the choice is meaningful.
 */
export function claimSeat(
  state: GameState,
  regionId: string,
): { ok: boolean; reason?: string; state: GameState } {
  const region = state.regions[regionId];
  if (!region) return { ok: false, reason: 'Unknown region', state };
  if (region.owner && region.owner !== state.player.civId) {
    return { ok: false, reason: 'That land is held by a rival', state };
  }
  return {
    ok: true,
    state: {
      ...state,
      flags: { ...state.flags, seatChosen: true },
      regions: { ...state.regions, [regionId]: { owner: state.player.civId, cityId: region.cityId ?? null } },
    },
  };
}

/**
 * Found the player's first city on land they have just claimed. Unlike
 * foundCity this accepts a region already owned by the player with no city,
 * which is exactly the state left by choose-your-country.
 */
export function foundCapital(
  state: GameState,
  data: RulesData,
  regionId: string,
  opts: { free?: boolean } = {},
): FoundResult {
  const region = state.regions[regionId];
  if (!region) return { ok: false, reason: 'Unknown region', state };
  if (region.cityId) return { ok: false, reason: 'Already a city here', state };
  if (region.owner && region.owner !== state.player.civId) {
    return { ok: false, reason: 'Held by a rival', state };
  }
  if (!opts.free && !canAfford(state.resources, FOUNDING_COST)) {
    return { ok: false, reason: 'Not enough resources to found a city', state };
  }
  const withOwner: GameState = region.owner
    ? state
    : { ...state, regions: { ...state.regions, [regionId]: { ...region, owner: state.player.civId } } };
  return foundCity(withOwner, data, regionId);
}

export function canAfford(pool: ResourcePool, cost: ResourcePool): boolean {
  return RESOURCE_KEYS.every((k) => pool[k] >= cost[k]);
}

export function subtract(pool: ResourcePool, cost: ResourcePool): ResourcePool {
  const next = { ...pool };
  for (const k of RESOURCE_KEYS) next[k] = pool[k] - cost[k];
  return next;
}

export function add(a: ResourcePool, b: ResourcePool): ResourcePool {
  const next = { ...a };
  for (const k of RESOURCE_KEYS) next[k] = a[k] + b[k];
  return next;
}

export interface FoundResult {
  ok: boolean;
  reason?: string;
  state: GameState;
}

export function foundCity(
  state: GameState,
  data: RulesData,
  regionId: string,
): FoundResult {
  const region = state.regions[regionId];
  if (!region) return { ok: false, reason: 'Unknown region', state };
  if (region.owner && region.owner !== state.player.civId) {
    return { ok: false, reason: 'Held by a rival', state };
  }
  if (region.cityId) {
    return { ok: false, reason: 'There is already a city here', state };
  }
  if (!canAfford(state.resources, FOUNDING_COST)) {
    return { ok: false, reason: 'Not enough resources to found a city', state };
  }

  const rng = Rng.fromState(state.rng);
  // Deterministic id: seed-derived, never a module-level counter (that would
  // make foundings depend on call order, not on save state).
  let id = `city_${regionId}_${rng.int(100000, 999999)}`;
  while (state.cities[id]) id = `city_${regionId}_${rng.int(100000, 999999)}`;
  const anchor = data.places.places.find((p) => p.regionId === regionId);
  const name = anchor ? anchor.name : regionName(data.world, regionId);

  const regions = { ...state.regions, [regionId]: { owner: state.player.civId, cityId: id } };
  const biome = data.world.regions.find((r) => r.id === regionId)?.biome ?? 'fertile';
  const cities = {
    ...state.cities,
    [id]: {
      id,
      name,
      regionId,
      foundedTurn: state.turn,
      isValidated: true,
      map: generateCityMap(id, biome),
      population: 40,
      owner: state.player.civId,
      deposits: depositsFor(data.materials, regionId, biome),
      materials: startingStore(depositsFor(data.materials, regionId, biome)),
    },
  };
  const next: GameState = {
    ...state,
    resources: subtract(state.resources, FOUNDING_COST),
    regions,
    cities,
    rng: rng.getState(),
  };
  return { ok: true, state: recomputeIncome(next, data) };
}

/** House-driven population plus the city's working-age base. */
export function cityPopulation(city: GameState['cities'][string]): number {
  return city.population + houseCapacity(city.map);
}

export function totalPopulation(state: GameState): number {
  let total = 0;
  for (const city of Object.values(state.cities)) {
    if (city.owner !== state.player.civId) continue;
    total += cityPopulation(city);
  }
  return total;
}

/** Sum of completed research effects (ongoing yield bonuses). */
export function researchYield(state: GameState, research: ResearchData): ResourcePool {
  const out = zero();
  for (const node of research.research) {
    if (!state.research.completed.includes(node.id)) continue;
    for (const k of RESOURCE_KEYS) out[k] += node.effects[k];
  }
  return out;
}

export function recomputeIncome(state: GameState, data: RulesData): GameState {
  const income = zero();
  let researchIncome = 0;

  for (const region of data.world.regions) {
    const owned = state.regions[region.id]?.owner === state.player.civId;
    if (!owned) continue;
    // Region baseline (the land itself), plus the city's built economy.
    for (const k of RESOURCE_KEYS) income[k] += region.yields[k];
  }
  for (const city of Object.values(state.cities)) {
    if (city.owner !== state.player.civId) continue;
    const eco = computeEconomy(city.map, data.buildings);
    for (const k of RESOURCE_KEYS) income[k] += eco.production[k];
    researchIncome += eco.researchPoints;
  }
  const bonus = researchYield(state, data.research);
  for (const k of RESOURCE_KEYS) income[k] += bonus[k];

  return { ...state, income, researchIncome };
}

// ---------------------------------------------------------------- research

export interface ResearchResult {
  ok: boolean;
  reason?: string;
  state: GameState;
}

export function canResearch(state: GameState, research: ResearchData, nodeId: string): boolean {
  const node = research.research.find((r) => r.id === nodeId);
  if (!node) return false;
  if (state.research.completed.includes(nodeId)) return false;
  return node.requires.every((req) => state.research.completed.includes(req));
}

/** Cost in Research Points. Coin plays no part in learning. */
export function researchCost(research: ResearchData, nodeId: string): number {
  return research.research.find((r) => r.id === nodeId)?.rp ?? 0;
}

export function startResearch(
  state: GameState,
  data: RulesData,
  nodeId: string,
): ResearchResult {
  if (!canResearch(state, data.research, nodeId)) {
    return { ok: false, reason: 'Prerequisites not met', state };
  }
  const cost = researchCost(data.research, nodeId);
  if (state.researchPoints < cost) {
    return { ok: false, reason: `Need ${cost} RP (you have ${Math.floor(state.researchPoints)})`, state };
  }
  const next: GameState = {
    ...state,
    researchPoints: state.researchPoints - cost,
    research: { completed: [...state.research.completed, nodeId] },
  };
  return { ok: true, state: recomputeIncome(next, data) };
}

// ------------------------------------------------------------------ armies

export interface RaiseResult {
  ok: boolean;
  reason?: string;
  state: GameState;
}

export function unitCost(data: RulesData, unitId: string): ResourcePool {
  const unit = data.units.units.find((u) => u.id === unitId);
  if (!unit) return zero();
  return { food: 0, coin: unit.cost.coin, manpower: unit.cost.manpower, influence: 0 };
}

export function unitAvailable(state: GameState, data: RulesData, unitId: string): boolean {
  const unit = data.units.units.find((u) => u.id === unitId);
  if (!unit) return false;
  const era = data.eras.eras.find((e) => e.id === state.eraId);
  if (!era || !era.units.includes(unitId)) return false;
  if (unit.requiresResearch !== 'none' && !state.research.completed.includes(unit.requiresResearch)) {
    return false;
  }
  return true;
}

/** Barracks count across the player's cities; each adds one unit per turn of capacity. */
export function barracksCount(state: GameState): number {
  let n = 0;
  for (const city of Object.values(state.cities)) {
    if (city.owner !== state.player.civId) continue;
    for (const t of city.map.tiles) if (t.buildingId === 'barracks') n++;
  }
  return n;
}

export function stackInRegion(state: GameState, regionId: string, owner: OwnerId): Stack | undefined {
  return state.stacks.find((s) => s.regionId === regionId && s.owner === owner);
}

export function averageMorale(
  data: { units: { units: ReadonlyArray<{ id: string; morale: number }> } },
  units: Record<string, number>,
): number {
  let total = 0;
  let weight = 0;
  for (const [uid, count] of Object.entries(units)) {
    const unit = data.units.units.find((u) => u.id === uid);
    if (!unit || count <= 0) continue;
    total += unit.morale * count;
    weight += count;
  }
  return weight === 0 ? 60 : Math.round(total / weight);
}

export function raiseUnits(
  state: GameState,
  data: RulesData,
  regionId: string,
  unitId: string,
  count: number,
): RaiseResult {
  if (count <= 0) return { ok: false, reason: 'Nothing to raise', state };
  if (state.regions[regionId]?.owner !== state.player.civId) {
    return { ok: false, reason: 'Raise armies inside your own territory', state };
  }
  if (barracksCount(state) === 0) {
    return { ok: false, reason: 'Build a Barracks first', state };
  }
  if (!unitAvailable(state, data, unitId)) {
    return { ok: false, reason: 'That unit is not available yet', state };
  }
  const cost = unitCost(data, unitId);
  const total: ResourcePool = {
    food: 0,
    coin: cost.coin * count,
    manpower: cost.manpower * count,
    influence: 0,
  };
  if (!canAfford(state.resources, total)) {
    return { ok: false, reason: `Need ${total.coin} coin and ${total.manpower} manpower`, state };
  }

  const existing = stackInRegion(state, regionId, state.player.civId);
  let stacks: Stack[];
  if (existing) {
    const units = { ...existing.units, [unitId]: (existing.units[unitId] ?? 0) + count };
    stacks = state.stacks.map((s) =>
      s.id === existing.id ? { ...s, units, morale: averageMorale(data, units) } : s,
    );
  } else {
    const rng = Rng.fromState(state.rng);
    stacks = [
      ...state.stacks,
      {
        id: `stack_${regionId}_${rng.int(100000, 999999)}`,
        owner: state.player.civId,
        regionId,
        units: { [unitId]: count },
        morale: averageMorale(data, { [unitId]: count }),
        movedThisTurn: false,
      },
    ];
    return {
      ok: true,
      state: {
        ...state,
        resources: subtract(state.resources, total),
        stacks,
        rng: rng.getState(),
      },
    };
  }
  return { ok: true, state: { ...state, resources: subtract(state.resources, total), stacks } };
}

export interface MoveResult {
  ok: boolean;
  reason?: string;
  state: GameState;
  /** Set when the destination held enemies; the caller resolves the battle. */
  battle?: { attackerId: string; defenderId: string };
}

export function canMoveTo(
  adjacency: Record<string, string[]>,
  fromId: string,
  toId: string,
): boolean {
  if (fromId === toId) return false;
  return (adjacency[fromId] ?? []).includes(toId);
}

/**
 * Moves a stack one hop. If the destination belongs to another owner and has a
 * defending stack (or a city), a battle is flagged for the caller to resolve.
 */
export function moveStack(
  state: GameState,
  adjacency: Record<string, string[]>,
  stackId: string,
  toRegionId: string,
): MoveResult {
  const stack = state.stacks.find((s) => s.id === stackId);
  if (!stack) return { ok: false, reason: 'No such army', state };
  if (stack.owner !== state.player.civId) return { ok: false, reason: 'Not your army', state };
  if (stack.movedThisTurn) return { ok: false, reason: 'This army has already moved', state };
  if (!canMoveTo(adjacency, stack.regionId, toRegionId)) {
    return { ok: false, reason: 'Not an adjacent region', state };
  }
  const target = state.regions[toRegionId];
  const hostile = target?.owner && target.owner !== state.player.civId;
  const defender = state.stacks.find(
    (s) => s.regionId === toRegionId && s.owner !== state.player.civId,
  );
  if (hostile && state.diplomacy[target.owner!] !== 'war') {
    return { ok: false, reason: 'Declare war first', state };
  }
  const stacks = state.stacks.map((s) =>
    s.id === stackId ? { ...s, regionId: toRegionId, movedThisTurn: true } : s,
  );
  if (defender) {
    return {
      ok: true,
      state: { ...state, stacks },
      battle: { attackerId: stackId, defenderId: defender.id },
    };
  }
  if (hostile && target.cityId) {
    return {
      ok: true,
      state: { ...state, stacks },
      battle: { attackerId: stackId, defenderId: `garrison:${toRegionId}` },
    };
  }
  return { ok: true, state: { ...state, stacks } };
}

/** Splits a stack, leaving the named units behind in the same region. */
export function splitStack(
  state: GameState,
  data: RulesData,
  stackId: string,
  unitsToSplit: Record<string, number>,
): RaiseResult {
  const stack = state.stacks.find((s) => s.id === stackId);
  if (!stack) return { ok: false, reason: 'No such army', state };
  if (stack.owner !== state.player.civId) return { ok: false, reason: 'Not your army', state };
  const left: Record<string, number> = {};
  const moved: Record<string, number> = {};
  for (const [uid, count] of Object.entries(stack.units)) {
    const take = Math.max(0, Math.min(count, Math.floor(unitsToSplit[uid] ?? 0)));
    if (take > 0) moved[uid] = take;
    if (count - take > 0) left[uid] = count - take;
  }
  if (totalUnits({ ...stack, units: moved }) === 0) {
    return { ok: false, reason: 'Select units to split off', state };
  }
  const rng = Rng.fromState(state.rng);
  const newStack: Stack = {
    id: `stack_${stack.regionId}_${rng.int(100000, 999999)}`,
    owner: stack.owner,
    regionId: stack.regionId,
    units: moved,
    morale: averageMorale(data, moved),
    movedThisTurn: true,
  };
  const stacks = state.stacks
    .map((s) =>
      s.id === stackId
        ? { ...s, units: left, morale: averageMorale(data, left), movedThisTurn: true }
        : s,
    )
    .concat(newStack)
    .filter((s) => totalUnits(s) > 0);
  return { ok: true, state: { ...state, stacks, rng: rng.getState() } };
}

/** Merges two friendly stacks in the same region into the older one. */
export function mergeStacks(state: GameState, data: RulesData, aId: string, bId: string): RaiseResult {
  const a = state.stacks.find((s) => s.id === aId);
  const b = state.stacks.find((s) => s.id === bId);
  if (!a || !b) return { ok: false, reason: 'No such army', state };
  if (a.owner !== b.owner || a.regionId !== b.regionId) {
    return { ok: false, reason: 'Armies must be friendly and in the same region', state };
  }
  const units = { ...a.units };
  for (const [uid, count] of Object.entries(b.units)) units[uid] = (units[uid] ?? 0) + count;
  const stacks = state.stacks
    .map((s) =>
      s.id === aId
        ? { ...s, units, morale: averageMorale(data, units), movedThisTurn: a.movedThisTurn && b.movedThisTurn }
        : s,
    )
    .filter((s) => s.id !== bId);
  return { ok: true, state: { ...state, stacks } };
}

// -------------------------------------------------------------- diplomacy

export function declareWar(state: GameState, civId: string): GameState {
  return { ...state, diplomacy: { ...state.diplomacy, [civId]: 'war' } };
}

export function makePeace(state: GameState, civId: string): GameState {
  return { ...state, diplomacy: { ...state.diplomacy, [civId]: 'peace' } };
}

/** Display name for any owner, including era-only historical civs. */
export function ownerName(state: GameState, data: RulesData, civId: string): string {
  if (civId === state.player.civId) return state.player.name;
  return historicalName(data.historical_borders, data.civs, civId);
}

/** Display colour for any owner. */
export function ownerColor(state: GameState, data: RulesData, civId: string): string {
  if (civId === state.player.civId) return state.player.color;
  return civColor(data.historical_borders, data.civs, civId);
}

export function relationOf(state: GameState, civId: string): 'peace' | 'war' {
  return state.diplomacy[civId] ?? 'peace';
}

// ------------------------------------------------------------ turn advance

export interface TurnResult {
  state: GameState;
  /** One line per battle/event that happened during the turn, for the log. */
  events: string[];
}

/**
 * Applies income, resets movement, and ticks the win condition. AI orders are
 * applied by the caller (see ai.ts) so this stays a pure economy step.
 */
export function advanceTurn(state: GameState, data: RulesData): GameState {
  const next: GameState = {
    ...state,
    turn: state.turn + 1,
    date: addSeasons(state.date, 1),
    resources: add(state.resources, state.income),
    // Scholars deliver their RP on the same beat as tax and harvest.
    researchPoints: state.researchPoints + Math.max(0, state.researchIncome),
    cities: accrueMaterials(state.cities, data.materials),
    stacks: state.stacks.map((s) => ({ ...s, movedThisTurn: false })),
  };
  return checkWin(recomputeIncome(next, data));
}

/**
 * Each city digs its own deposits every turn. This is the geography gate: a
 * river city accumulates clay, a forest city timber, a desert city almost
 * nothing and must buy wood from a caravan.
 */
function accrueMaterials(
  cities: GameState['cities'],
  recipes: RecipesData,
): GameState['cities'] {
  const out: GameState['cities'] = {};
  for (const [id, city] of Object.entries(cities)) {
    if (!city.deposits || !city.materials) {
      out[id] = city;
      continue;
    }
    const store = { ...city.materials };
    for (const [mat, per] of Object.entries(city.deposits)) {
      if (per > 0) store[mat] = (store[mat] ?? 0) + per;
    }
    out[id] = { ...city, materials: store };
  }
  void recipes;
  return out;
}

export function winProgress(state: GameState): { current: number; target: number; label: string } {
  const owned = Object.values(state.regions).filter((r) => r.owner === state.player.civId).length;
  switch (state.win.kind) {
    case 'survive':
      return { current: state.turn, target: state.win.target, label: `survive ${state.win.target} turns` };
    case 'regions':
      return { current: owned, target: state.win.target, label: `control ${state.win.target} regions` };
    case 'population':
      return {
        current: totalPopulation(state),
        target: state.win.target,
        label: `reach ${state.win.target} population`,
      };
    default:
      return { current: 0, target: 0, label: 'sandbox' };
  }
}

export function isWinMet(state: GameState): boolean {
  const p = winProgress(state);
  if (state.win.kind === 'sandbox') return false;
  return p.current >= p.target && p.target > 0;
}

export function checkWin(state: GameState): GameState {
  if (state.winAchievedTurn !== null) return state;
  if (!isWinMet(state)) return state;
  return { ...state, winAchievedTurn: state.turn };
}

export function regionName(world: WorldData, regionId: string): string {
  return world.regions.find((r) => r.id === regionId)?.name ?? regionId;
}

/** Round-trip helper used by save/load and its checksum test. */
export function serialize(state: GameState): string {
  return JSON.stringify(state);
}

export function deserialize(json: string): GameState {
  return JSON.parse(json) as GameState;
}

export function rngStateOf(state: GameState): RngState {
  return state.rng;
}
