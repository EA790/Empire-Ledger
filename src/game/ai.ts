/**
 * Utility AI for rival civs. Deliberately small and readable:
 *
 *  1. Economy: no coins are modelled per civ; a region trickle funds armies.
 *  2. Expand: if a neighbour is neutral and the civ can afford a cheap unit,
 *     march into it (unclaimed land is free to take).
 *  3. Defend: if an enemy stack sits next to a capital, raise units there.
 *  4. War: declare when its estimated strength is clearly ahead, and accept
 *     peace once it has lost a region or is outnumbered.
 *
 * Every decision is seeded from the game RNG so turn replays match.
 */

import { Rng } from '../core/rng';
import type { CivsData, ResearchData, UnitsData, WorldData } from '../data/schemas';
import type { GameState, OwnerId, ResourcePool, Stack } from '../game/state';
import type { HistoricalBorders } from './history';
import { totalUnits } from '../game/state';
import { averageMorale, relationOf } from './rules';
import { estimateStrength, resolveBattle } from './war';
import { AI_TRICKLE } from './rules';

export interface AiData {
  world: WorldData;
  units: UnitsData;
  research: ResearchData;
  civs: CivsData;
  adjacency: Record<string, string[]>;
  /** Era-only civs (e.g. Achaemenid Persia) hold land but are not in civs.json. */
  borders?: HistoricalBorders;
}

/** Every civ with a presence: authored civs first, then era-only holdings. */
interface AiCiv {
  id: string;
  name: string;
  aggression: number;
}

/** Authored aggression, or a cautious default for era-only empires. */
const ERA_ONLY_AGGRESSION = 0.42;

function aiCivs(data: AiData, state: GameState): AiCiv[] {
  const seen = new Set<string>();
  const out: AiCiv[] = [];
  for (const civ of data.civs.civs) {
    seen.add(civ.id);
    out.push({ id: civ.id, name: civ.name, aggression: civ.aggression });
  }
  for (const civId of state.activeCivs) {
    if (seen.has(civId)) continue;
    seen.add(civId);
    out.push({
      id: civId,
      name: data.borders?.civs[civId]?.name ?? civId,
      aggression: ERA_ONLY_AGGRESSION,
    });
  }
  return out;
}

/** resolveBattle wants the civ list as an array, not the file wrapper. */
function battleData(data: AiData) {
  return { world: data.world, units: data.units, research: data.research, civs: data.civs.civs };
}

/** averageMorale only reads `units`, but its type is the full rules bundle. */
function full(data: AiData): never {
  return {
    ...battleData(data),
    places: { version: 1, places: [] },
    eras: { version: 2, eras: [] },
    buildings: { version: 2, buildings: [] },
    materials: { version: 1, materials: [], biomes: {}, regions: {}, recipes: [] },
    historical_borders: { version: 1, note: '', civs: {}, snapshots: [] },
  } as never;
}

export interface AiOutcome {
  state: GameState;
  events: string[];
}

interface CivBudget {
  coin: number;
  manpower: number;
}

/** Cheap, era-appropriate unit the AI can always field. */
function recruitUnitId(data: AiData, state: GameState): string {
  const era = data.units.units.filter((u) => u.requiresResearch === 'none' || state.research.completed.includes(u.requiresResearch));
  const affordable = era
    .filter((u) => u.cost.coin <= 60 && u.cost.manpower <= 30)
    .sort((a, b) => b.strength - a.strength);
  return affordable[0]?.id ?? data.units.units[0]!.id;
}

function civRegions(state: GameState, civId: OwnerId): string[] {
  return Object.entries(state.regions)
    .filter(([, r]) => r.owner === civId)
    .map(([id]) => id);
}

/** One stack max per region (MVP rule). */
function stackOf(state: GameState, civId: OwnerId, regionId: string): Stack | undefined {
  return state.stacks.find((s) => s.owner === civId && s.regionId === regionId);
}

function strengthAt(data: AiData, state: GameState, civId: OwnerId, regionId: string, defender: boolean): number {
  const stack = stackOf(state, civId, regionId);
  if (!stack) return 0;
  return estimateStrength(data, state, civId, stack.units, stack.morale, regionId, defender);
}

/** Enemy pressure near a civ's holdings: neighbouring hostile stacks. */
function threatLevel(data: AiData, state: GameState, civId: OwnerId): number {
  const own = new Set(civRegions(state, civId));
  let threat = 0;
  for (const [rid, neighbours] of Object.entries(data.adjacency)) {
    if (!own.has(rid)) continue;
    for (const n of neighbours) {
      for (const s of state.stacks) {
        if (s.owner === civId) continue;
        if (s.regionId !== n) continue;
        if (!state.regions[rid]) continue;
        threat += totalUnits(s);
      }
    }
  }
  return threat;
}

/** Picks the neutral or weakly-held neighbour with the best yield. */
function bestExpansionTarget(
  data: AiData,
  state: GameState,
  civId: OwnerId,
): { regionId: string; hostile: boolean; targetOwner: OwnerId | null } | null {
  const own = civRegions(state, civId);
  let best: { regionId: string; hostile: boolean; targetOwner: OwnerId | null; score: number } | null = null;
  for (const rid of own) {
    for (const n of data.adjacency[rid] ?? []) {
      const region = state.regions[n];
      if (!region) continue;
      if (region.owner === civId) continue;
      const geo = data.world.regions.find((r) => r.id === n);
      if (!geo) continue;
      const yieldScore = geo.yields.food + geo.yields.coin + geo.yields.manpower + geo.yields.influence;
      const unclaimed = !region.owner;
      // Prefer unclaimed land; attack only when war or clearly stronger.
      let score = yieldScore + (unclaimed ? 12 : 0);
      if (!unclaimed) {
        const defStack = stackOf(state, region.owner!, n);
        const defStrength = defStack
          ? estimateStrength(data, state, region.owner!, defStack.units, defStack.morale, n, true)
          : 6;
        const myStrength = strengthAt(data, state, civId, rid, false);
        const ratio = myStrength / Math.max(1, defStrength);
        score += ratio > 1.5 ? 18 : ratio > 1.15 ? 6 : -10;
        if (relationOf(state, region.owner!) === 'war') score += 6;
      }
      if (!best || score > best.score) {
        best = { regionId: n, hostile: !unclaimed, targetOwner: region.owner, score };
      }
    }
  }
  return best ? { regionId: best.regionId, hostile: best.hostile, targetOwner: best.targetOwner } : null;
}

/** Raises a stack in the civ's capital using its small budget. */
function reinforceCapital(
  data: AiData,
  state: GameState,
  civId: OwnerId,
  budget: CivBudget,
): { state: GameState; events: string[] } {
  const capital =
    data.civs.civs.find((c) => c.id === civId)?.capital ?? data.borders?.civs[civId]?.capital;
  if (!capital || state.regions[capital]?.owner !== civId) return { state, events: [] };
  const unitId = recruitUnitId(data, state);
  const unit = data.units.units.find((u) => u.id === unitId)!;
  const existing = stackOf(state, civId, capital);
  const currentUnits = existing ? totalUnits(existing) : 0;
  // AI fields at most 10 units per stack.
  if (currentUnits >= 10) return { state, events: [] };
  const coins = unit.cost.coin;
  const man = unit.cost.manpower;
  if (budget.coin < coins || budget.manpower < man) return { state, events: [] };
  budget.coin -= coins;
  budget.manpower -= man;

  const events: string[] = [];
  if (existing) {
    const units = { ...existing.units, [unitId]: (existing.units[unitId] ?? 0) + 1 };
    return {
      state: {
        ...state,
        stacks: state.stacks.map((s) =>
          s.id === existing.id ? { ...s, units, morale: averageMorale(full(data), units) } : s,
        ),
      },
      events,
    };
  }
  const rng = Rng.fromState(state.rng);
  const stack: Stack = {
    id: `stack_${capital}_${rng.int(100000, 999999)}`,
    owner: civId,
    regionId: capital,
    units: { [unitId]: 1 },
    morale: averageMorale(full(data), { [unitId]: 1 }),
    movedThisTurn: false,
  };
  return { state: { ...state, stacks: [...state.stacks, stack], rng: rng.getState() }, events };
}

/** Moves every unmoved AI stack once, expanding or attacking. */
function march(
  data: AiData,
  state: GameState,
  civId: OwnerId,
): { state: GameState; events: string[] } {
  let next = state;
  const events: string[] = [];
  const stacks = next.stacks.filter((s) => s.owner === civId && !s.movedThisTurn);
  for (const stack of stacks) {
    if (!next.stacks.some((s) => s.id === stack.id)) continue;
    const target = bestExpansionTarget(data, next, civId);
    if (!target) continue;
    // Only commit when the odds are not hopeless.
    const myStrength = estimateStrength(data, next, civId, stack.units, stack.morale, stack.regionId, false);
    let defStrength = 6;
    if (target.targetOwner) {
      const ds = stackOf(next, target.targetOwner, target.regionId);
      defStrength = ds
        ? estimateStrength(data, next, target.targetOwner, ds.units, ds.morale, target.regionId, true)
        : 8;
    }
    if (myStrength < defStrength * 0.9) continue;

    const moved = next.stacks.map((s) =>
      s.id === stack.id ? { ...s, regionId: target.regionId, movedThisTurn: true } : s,
    );
    next = { ...next, stacks: moved };

    const defender = next.stacks.find(
      (s) => s.regionId === target.regionId && s.owner !== civId,
    );
    const holder = next.regions[target.regionId]?.owner;
    if (defender || (holder && holder !== civId && next.regions[target.regionId]?.cityId)) {
      const battle = resolveBattle(next, battleData(data), {
        attackerId: stack.id,
        defenderId: defender ? defender.id : `garrison:${target.regionId}`,
        rng: next.rng,
      });
      next = battle.state;
      events.push(...battle.events);
    } else if (!holder) {
      // Claim unclaimed land by simple occupation (no city, no battle).
      next = {
        ...next,
        regions: { ...next.regions, [target.regionId]: { owner: civId, cityId: null } },
      };
      const name = data.world.regions.find((r) => r.id === target.regionId)?.name ?? target.regionId;
      events.push(`${civName(data, civId)} settles ${name}`);
    }
  }
  return { state: next, events };
}

function civName(data: AiData, civId: OwnerId): string {
  return (
    data.civs.civs.find((c) => c.id === civId)?.name ??
    data.borders?.civs[civId]?.name ??
    civId
  );
}

/**
 * Runs one AI turn. Budgets are derived from holdings, so bigger empires
 * field bigger armies, which keeps the pressure curve sane over 50 turns.
 */
export function runAiTurn(state: GameState, data: AiData): AiOutcome {
  let next = state;
  const events: string[] = [];
  const rng = Rng.fromState(next.rng);

  for (const civ of aiCivs(data, state)) {
    if (civ.id === state.player.civId) continue;
    const holdings = civRegions(next, civ.id);
    if (holdings.length === 0) continue;

    // Budget from land plus a small base.
    const budget: CivBudget = {
      coin: 14 + holdings.length * 9 + rng.int(0, 18),
      manpower: 6 + holdings.length * 3 + rng.int(0, 6),
    };
    void AI_TRICKLE;

    // 1. War declaration: ahead in strength and aggressive enough.
    for (const other of aiCivs(data, state)) {
      if (other.id === civ.id) continue;
      if (!civRegions(next, other.id).length) continue;
      if (relationOf(next, other.id) === 'war') continue;
      const myPower = civRegions(next, civ.id).reduce(
        (sum, r) => sum + strengthAt(data, next, civ.id, r, true),
        0,
      );
      const theirPower = civRegions(next, other.id).reduce(
        (sum, r) => sum + strengthAt(data, next, other.id, r, true),
        0,
      );
      if (myPower > 0 && myPower > theirPower * (1.6 - civ.aggression * 0.5) && rng.chance(civ.aggression)) {
        next = {
          ...next,
          diplomacy: { ...next.diplomacy, [other.id]: 'war' },
        };
        events.push(`${civ.name} declares war on ${other.name}`);
      }
    }

    // 2. Peace: losing a region or badly outnumbered ends the war.
    for (const other of aiCivs(data, state)) {
      if (other.id === civ.id) continue;
      if (relationOf(next, other.id) !== 'war') continue;
      const myPower = civRegions(next, civ.id).reduce(
        (sum, r) => sum + strengthAt(data, next, civ.id, r, true),
        0,
      );
      const theirPower = civRegions(next, other.id).reduce(
        (sum, r) => sum + strengthAt(data, next, other.id, r, true),
        0,
      );
      const threatened = threatLevel(data, next, civ.id) > 2;
      if (myPower === 0 || theirPower > myPower * 1.4 || (threatened && rng.chance(0.35))) {
        next = { ...next, diplomacy: { ...next.diplomacy, [other.id]: 'peace' } };
        events.push(`${civ.name} sues for peace with ${other.name}`);
      }
    }

    // 3. Defend: threatened capital gets reinforced hard.
    const threat = threatLevel(data, next, civ.id);
    if (threat > 0) {
      budget.coin += 30;
      budget.manpower += 10;
    }

    // 4. Build up, then march.
    for (let i = 0; i < 3; i++) {
      const r = reinforceCapital(data, next, civ.id, budget);
      next = r.state;
      events.push(...r.events);
    }
    const m = march(data, next, civ.id);
    next = m.state;
    events.push(...m.events);
  }

  next = { ...next, rng: rng.getState() };
  return { state: next, events };
}

/** Peace overtures the player can accept: AI asks for peace when losing. */
export function offeredPeaces(state: GameState, data: AiData): string[] {
  const out: string[] = [];
  for (const civ of aiCivs(data, state)) {
    if (civ.id === state.player.civId) continue;
    if (relationOf(state, civ.id) !== 'war') continue;
    const theirPower = civRegions(state, civ.id).reduce(
      (sum, r) => sum + strengthAt(data, state, civ.id, r, true),
      0,
    );
    const playerPower = Object.values(state.stacks)
      .filter((s) => s.owner === state.player.civId)
      .reduce((sum, s) => sum + totalUnits(s), 0);
    if (theirPower === 0 || playerPower > theirPower * 1.5) out.push(civ.id);
  }
  return out;
}

export function aiTrickleFor(holdings: number): ResourcePool {
  return {
    food: 0,
    coin: AI_TRICKLE.coin * holdings,
    manpower: AI_TRICKLE.manpower * holdings,
    influence: 0,
  };
}

export function rngFromState(state: GameState): Rng {
  return Rng.fromState(state.rng);
}
