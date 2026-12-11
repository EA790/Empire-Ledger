/**
 * Game state: one plain, JSON-serializable object. No classes, no Maps, no
 * Dates — so saves are a `JSON.stringify` away and determinism is auditable.
 *
 * Shape (also recorded in DECISIONS.md):
 *   seed, turn, date, mode, player, resources, income,
 *   regions {id -> {owner, cityId}},
 *   cities[id -> City],
 *   research {completed, active},
 *   stacks[] (armies in the field),
 *   diplomacy {civId -> 'peace' | 'war'},
 *   win, flags, rng
 */

import type { HistDate } from '../core/histDate';
import type { RngState } from '../core/rng';
import type { CityMap } from './cityMap';
import { MATERIAL_IDS, type MaterialId } from '../data/schemas';

export const RESOURCE_KEYS = ['food', 'coin', 'manpower', 'influence'] as const;
export type ResourceKey = (typeof RESOURCE_KEYS)[number];
export type ResourcePool = Record<ResourceKey, number>;

/** Physical stock: raw materials plus crafted goods, all plain numbers. */
export type MaterialPool = Record<MaterialId, number>;
export type MaterialStore = Record<MaterialId, number> & Record<string, number>;

export function emptyMaterials(): MaterialPool {
  return { wood: 0, stone: 0, clay: 0, copper: 0, tin: 0, iron: 0, marble: 0 };
}

export { MATERIAL_IDS };
export type { MaterialId };

/** A queued craft order. Materials are paid when the order is placed. */
export interface CraftOrder {
  id: string;
  recipeId: string;
  goodId: string;
  goodName: string;
  qty: number;
  done: number;
  /** Sim seconds still needed for the unit in progress. */
  remaining: number;
  /** Sim seconds each unit takes, after station/tooling modifiers. */
  perUnit: number;
  station: string;
  /** Materials spent, kept for the queue UI. */
  spent: Partial<Record<MaterialId, number>>;
}

export type OwnerId = string; // civ id, or 'player'

export interface RegionState {
  owner: OwnerId | null;
  cityId: string | null;
}

export interface City {
  id: string;
  name: string;
  regionId: string;
  /** Materials this city's land actually yields; geography gates the build. */
  deposits?: Partial<Record<MaterialId, number>>;
  /** Unspent stockpile, per city. Absent on older saves until normalized. */
  materials?: MaterialStore;
  foundedTurn: number;
  isValidated: boolean;
  /** 24x24 tile grid, persisted with the save. */
  map: CityMap;
  /** Working-age population; houses add to it (v1 rule, see DECISIONS). */
  population: number;
  /** Civ that owns the city, 'player' for the human. */
  owner: OwnerId;
}

/** A field army. Units are a plain count map so saves stay compact. */
export interface Stack {
  id: string;
  owner: OwnerId;
  regionId: string;
  units: Record<string, number>;
  /** Aggregate morale 0..100, captured when the stack is raised/merged. */
  morale: number;
  /** A stack may move once per turn (merged stacks inherit false). */
  movedThisTurn: boolean;
}

export interface ResearchState {
  completed: string[];
}

import type { CharacterSheet } from './talents';

export type WinKind = 'sandbox' | 'survive' | 'regions' | 'population';

export interface WinCondition {
  kind: WinKind;
  /** Turns to survive, regions to control, or population to reach. */
  target: number;
}

export type Relation = 'peace' | 'war';

export interface GameState {
  version: 6;
  seed: string;
  mode: GameMode;
  turn: number;
  date: HistDate;
  player: { civId: OwnerId; name: string; color: string };
  resources: ResourcePool;
  /** Projected per-turn delta, recomputed after every change. */
  income: ResourcePool;
  /** Research Points, spent by the research tab instead of coin. */
  researchPoints: number;
  /** RP earned per turn, from academies, temples and scholars. */
  researchIncome: number;
  /** Production queue, oldest first; only the head is being worked. */
  craftQueue: CraftOrder[];
  regions: Record<string, RegionState>;
  cities: Record<string, City>;
  stacks: Stack[];
  research: ResearchState;
  /** Player-facing relations only; AI-vs-AI diplomacy is out of scope for M4. */
  diplomacy: Record<string, Relation>;
  win: WinCondition;
  winAchievedTurn: number | null;
  /** Flag set for story events; unused in Free Mode but saved for symmetry. */
  flags: Record<string, boolean>;
  /**
   * Founding mode only. An empty `toRegionId` means the band is at home with
   * `supplies` journeys left; otherwise it is on the road for `seasonsLeft`.
   */
  journey?: { toRegionId: string; seasonsLeft: number; supplies: number };
  rng: RngState;
  /** Chosen era id, resolved from the picker's year. */
  eraId: string;
  /** Free Play character sheet; absent in Story Mode and old saves. */
  sheet?: CharacterSheet;
  /** Civs that hold at least one region, for fast HUD lookups. */
  activeCivs: string[];
}

export type GameMode = 'free' | 'story';

export const FOUNDING_COST: ResourcePool = { food: 20, coin: 60, manpower: 10, influence: 0 };
/** Coin the treasury starts with: trades, bribes and donations only. */
export const STARTING_RESEARCH_POINTS = 12;
export const NO_INCOME: ResourcePool = { food: 0, coin: 0, manpower: 0, influence: 0 };

export type RegionYields = ResourcePool;

export function playerOwnsRegion(state: GameState, regionId: string): boolean {
  return state.regions[regionId]?.owner === state.player.civId;
}

export function stacksInRegion(state: GameState, regionId: string, owner?: OwnerId): Stack[] {
  return state.stacks.filter((s) => s.regionId === regionId && (!owner || s.owner === owner));
}

export function totalUnits(stack: Stack): number {
  let n = 0;
  for (const count of Object.values(stack.units)) n += count;
  return n;
}
