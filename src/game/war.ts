/**
 * War resolver. Every term in the math is captured in `WarDetail` so the
 * result screen can show the exact numbers, not a summary.
 *
 *   side strength = Σ(count × unit.strength × terrainFrontage)
 *                 × moraleFactor × terrainBonus × researchBonus × generalBonus
 *
 * The roll is seeded from the game RNG, so a replay of the same save with the
 * same orders produces the same battle.
 */

import { Rng, type RngState } from '../core/rng';
import type { UnitsData, ResearchData, WorldData } from '../data/schemas';
import type { GameState, OwnerId, RegionState, ResourcePool } from './state';
import { totalUnits, type Stack } from './state';

export interface SideUnitLine {
  unitId: string;
  name: string;
  count: number;
  baseStrength: number;
  frontage: number;
  effectiveStrength: number;
}

export interface SideMath {
  owner: OwnerId;
  label: string;
  units: SideUnitLine[];
  raw: number;
  morale: number;
  moraleFactor: number;
  terrainBonus: number;
  terrainLabel: string;
  researchBonus: number;
  researchLabel: string;
  generalBonus: number;
  generalLabel: string;
  total: number;
}

export interface WarDetail {
  regionId: string;
  regionName: string;
  biome: string;
  attacker: SideMath;
  defender: SideMath;
  attackShare: number;
  /** Seeded d100 roll shown as an integer. */
  roll: number;
  luck: number;
  attackerWon: boolean;
  /** Fraction of each side's units lost. */
  attackerLoss: number;
  defenderLoss: number;
  attackerRemaining: Record<string, number>;
  defenderRemaining: Record<string, number>;
  captured: boolean;
  summary: string;
}

const TERRAIN: Record<string, { defend: number; cavalry: number; infantry: number; ranged: number; label: string }> = {
  mountain: { defend: 1.3, cavalry: 0.45, infantry: 0.9, ranged: 0.8, label: 'Mountain passes' },
  forest: { defend: 1.2, cavalry: 0.5, infantry: 0.95, ranged: 0.85, label: 'Dense forest' },
  desert: { defend: 1.05, cavalry: 0.9, infantry: 0.9, ranged: 1, label: 'Open desert' },
  steppe: { defend: 0.9, cavalry: 1.15, infantry: 0.9, ranged: 0.95, label: 'Open steppe' },
  river: { defend: 1.15, cavalry: 0.8, infantry: 1, ranged: 1, label: 'River crossing' },
  coast: { defend: 1.0, cavalry: 0.95, infantry: 1, ranged: 1, label: 'Coastal plain' },
  fertile: { defend: 0.95, cavalry: 1, infantry: 1, ranged: 1, label: 'Fertile plain' },
};

export function terrainFor(biome: string): (typeof TERRAIN)[string] {
  return TERRAIN[biome] ?? TERRAIN.fertile!;
}

/** Research multiplier and morale bonus from completed nodes. */
export function researchWarBonus(
  state: GameState,
  research: ResearchData,
  owner: OwnerId,
): { multiplier: number; morale: number; labels: string[] } {
  if (owner !== state.player.civId) {
    // Rivals get a flat era-scaled bonus instead of tracking a tree.
    const eraIndex = ['bronze', 'iron', 'classical', 'medieval', 'gunpowder'].indexOf(state.eraId);
    return { multiplier: 1 + Math.max(0, eraIndex) * 0.03, morale: 0, labels: ['Era drill'] };
  }
  let multiplier = 1;
  let morale = 0;
  const labels: string[] = [];
  for (const node of research.research) {
    if (!state.research.completed.includes(node.id)) continue;
    if (node.warBonus > 0) {
      multiplier += node.warBonus;
      labels.push(node.name);
    }
    morale += node.moraleBonus;
  }
  return { multiplier, morale, labels };
}

/** A general bonus from a Monument/Academy in the defending or staging city. */
function generalBonusFor(state: GameState, owner: OwnerId, regionId: string): { bonus: number; label: string } {
  if (owner !== state.player.civId) return { bonus: 1, label: 'No general' };
  const region = state.regions[regionId];
  const city = region?.cityId ? state.cities[region.cityId] : undefined;
  if (!city) return { bonus: 1, label: 'No general' };
  let academies = 0;
  let monuments = 0;
  for (const t of city.map.tiles) {
    if (t.buildingId === 'academy') academies++;
    if (t.buildingId === 'monument') monuments++;
  }
  const bonus = 1 + Math.min(0.15, academies * 0.05 + monuments * 0.02);
  return {
    bonus,
    label: bonus > 1 ? `${academies} academy, ${monuments} monument` : 'No general',
  };
}

export function unitsFor(data: UnitsData, units: Record<string, number>): SideUnitLine[] {
  const lines: SideUnitLine[] = [];
  for (const [uid, count] of Object.entries(units)) {
    if (count <= 0) continue;
    const def = data.units.find((u) => u.id === uid);
    if (!def) continue;
    lines.push({
      unitId: uid,
      name: def.name,
      count,
      baseStrength: def.strength,
      frontage: def.frontage,
      effectiveStrength: 0,
    });
  }
  return lines;
}

function computeSide(
  data: UnitsData,
  research: ResearchData,
  state: GameState,
  world: WorldData,
  owner: OwnerId,
  label: string,
  units: Record<string, number>,
  morale: number,
  regionId: string,
  isDefender: boolean,
): SideMath {
  const biome = world.regions.find((r) => r.id === regionId)?.biome ?? 'fertile';
  const terrain = terrainFor(biome);
  const lines = unitsFor(data, units);
  let raw = 0;
  for (const line of lines) {
    const def = data.units.find((u) => u.id === line.unitId)!;
    const kindFactor =
      def.kind === 'cavalry' ? terrain.cavalry : def.kind === 'ranged' ? terrain.ranged : terrain.infantry;
    // Frontage is the unit's share of fighting strength in rough terrain.
    const frontage = Math.min(1, def.frontage * kindFactor + (1 - def.frontage) * kindFactor * 0.5);
    line.frontage = Number(frontage.toFixed(2));
    line.effectiveStrength = line.count * def.strength * frontage;
    raw += line.effectiveStrength;
  }

  const moraleFactor = 0.6 + (Math.max(0, Math.min(100, morale)) / 100) * 0.6;
  const researchInfo = researchWarBonus(state, research, owner);
  const terrainBonus = isDefender ? terrain.defend : 1;
  const general = generalBonusFor(state, owner, regionId);
  const total =
    raw * moraleFactor * terrainBonus * researchInfo.multiplier * general.bonus;

  return {
    owner,
    label,
    units: lines,
    raw: Number(raw.toFixed(2)),
    morale,
    moraleFactor: Number(moraleFactor.toFixed(3)),
    terrainBonus,
    terrainLabel: isDefender ? terrain.label : `${terrain.label} (attacking)`,
    researchBonus: Number(researchInfo.multiplier.toFixed(3)),
    researchLabel: researchInfo.labels.length ? researchInfo.labels.join(', ') : 'None',
    generalBonus: Number(general.bonus.toFixed(3)),
    generalLabel: general.label,
    total: Number(total.toFixed(2)),
  };
}

/** Garrison strength when a city has no field army. */
function garrisonUnits(state: GameState, regionId: string): { units: Record<string, number>; morale: number } {
  const region = state.regions[regionId];
  const city = region?.cityId ? state.cities[region.cityId] : undefined;
  if (!city) return { units: {}, morale: 50 };
  let walls = 0;
  for (const t of city.map.tiles) if (t.buildingId === 'wall') walls++;
  const pop = city.population;
  const militia = Math.max(1, Math.round(pop / 25) + walls);
  return { units: { spearmen: militia }, morale: 45 + Math.min(20, walls * 4) };
}

export interface BattleInput {
  attackerId: string;
  /** Stack id, or "garrison:<regionId>". */
  defenderId: string;
  rng: RngState;
}

export interface BattleResult {
  detail: WarDetail;
  rng: RngState;
  state: GameState;
  events: string[];
}

function applyLosses(units: Record<string, number>, loss: number): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [uid, count] of Object.entries(units)) {
    const keep = Math.max(0, Math.round(count * (1 - loss)));
    if (keep > 0) out[uid] = keep;
  }
  return out;
}

function ownerLabel(state: GameState, owner: OwnerId, civs: { id: string; name: string }[]): string {
  if (owner === state.player.civId) return state.player.name;
  return civs.find((c) => c.id === owner)?.name ?? owner;
}

export function resolveBattle(
  state: GameState,
  data: { world: WorldData; units: UnitsData; research: ResearchData; civs: { id: string; name: string; color: string }[] },
  input: BattleInput,
): BattleResult {
  const rng = Rng.fromState(input.rng);
  const events: string[] = [];

  const attacker = state.stacks.find((s) => s.id === input.attackerId);
  if (!attacker) throw new Error(`resolveBattle: unknown attacker ${input.attackerId}`);

  let defenderUnits: Record<string, number>;
  let defenderMorale: number;
  let defenderOwner: OwnerId;
  let defenderRegion = attacker.regionId;
  let isGarrison = false;

  if (input.defenderId.startsWith('garrison:')) {
    const regionId = input.defenderId.slice('garrison:'.length);
    defenderRegion = regionId;
    defenderOwner = state.regions[regionId]?.owner ?? 'neutral';
    const g = garrisonUnits(state, regionId);
    defenderUnits = g.units;
    defenderMorale = g.morale;
    isGarrison = true;
  } else {
    const defender = state.stacks.find((s) => s.id === input.defenderId);
    if (!defender) throw new Error(`resolveBattle: unknown defender ${input.defenderId}`);
    defenderUnits = defender.units;
    defenderMorale = defender.morale;
    defenderOwner = defender.owner;
    defenderRegion = defender.regionId;
  }

  const regionName = data.world.regions.find((r) => r.id === defenderRegion)?.name ?? defenderRegion;
  const biome = data.world.regions.find((r) => r.id === defenderRegion)?.biome ?? 'fertile';

  const attackerSide = computeSide(
    data.units, data.research, state, data.world,
    attacker.owner, ownerLabel(state, attacker.owner, data.civs),
    attacker.units, attacker.morale, attacker.regionId, false,
  );
  const defenderSide = computeSide(
    data.units, data.research, state, data.world,
    defenderOwner, ownerLabel(state, defenderOwner, data.civs) + (isGarrison ? ' garrison' : ''),
    defenderUnits, defenderMorale, defenderRegion, true,
  );

  const attackShare = attackerSide.total / Math.max(1, attackerSide.total + defenderSide.total);
  // ±9 points of seeded luck, so a 55/45 matchup is not a coin flip but an
  // upset is possible. Stronger odds survive most rolls.
  const luck = (rng.next() - 0.5) * 0.18;
  const roll = Number(((attackShare + luck) * 100).toFixed(1));
  const attackerWon = roll >= 50;

  const winnerShare = attackerWon ? attackShare : 1 - attackShare;
  // The loser is hurt harder; the winner's losses fall as their advantage grows.
  const loserLoss = Math.min(0.75, 0.35 + (1 - winnerShare) * 0.5);
  const winnerLoss = Math.max(0.05, 0.35 - winnerShare * 0.3) * 0.7;
  const attackerLoss = attackerWon ? winnerLoss : loserLoss;
  const defenderLoss = attackerWon ? loserLoss : winnerLoss;

  const attackerRemaining = applyLosses(attacker.units, attackerLoss);
  const defenderRemaining = applyLosses(defenderUnits, defenderLoss);

  let next: GameState = state;
  let captured = false;
  const stacks = [...state.stacks];

  // Update the attacker's stack in place.
  const atkIndex = stacks.findIndex((s) => s.id === attacker.id);
  if (atkIndex >= 0) {
    stacks[atkIndex] = {
      ...stacks[atkIndex]!,
      units: attackerRemaining,
      morale: Math.max(20, Math.round(attacker.morale * (attackerWon ? 0.9 : 0.6))),
    };
  }

  if (!isGarrison) {
    const defIndex = stacks.findIndex((s) => s.id === input.defenderId);
    if (defIndex >= 0) {
      if (Object.keys(defenderRemaining).length === 0) stacks.splice(defIndex, 1);
      else {
        stacks[defIndex] = {
          ...stacks[defIndex]!,
          units: defenderRemaining,
          morale: Math.max(20, Math.round(defenderMorale * (attackerWon ? 0.55 : 0.9))),
        };
      }
    }
  }

  // Remove the attacker entirely if wiped out.
  const cleaned = stacks.filter((s) => totalUnits(s) > 0);

  let regions = state.regions;
  let cities = state.cities;
  let diplomacy = state.diplomacy;

  if (attackerWon) {
    const newOwner = attacker.owner;
    const prev = state.regions[defenderRegion]!;
    const cityId = prev.cityId;
    regions = { ...state.regions, [defenderRegion]: { owner: newOwner, cityId } as RegionState };
    if (cityId && cities[cityId]) {
      cities = { ...cities, [cityId]: { ...cities[cityId]!, owner: newOwner } };
    }
    captured = true;
    // Defenders fully committed; a garrison city falls when its militia breaks.
    events.push(
      `${ownerLabel(state, attacker.owner, data.civs)} took ${regionName} from ${ownerLabel(state, defenderOwner, data.civs)}`,
    );
  } else {
    events.push(`${ownerLabel(state, defenderOwner, data.civs)} held ${regionName}`);
  }

  // A failed attack against a city's owner makes the war real.
  if (defenderOwner !== 'neutral' && diplomacy[defenderOwner] !== 'war' && attacker.owner === state.player.civId) {
    diplomacy = { ...diplomacy, [defenderOwner]: 'war' };
  }

  next = { ...next, stacks: cleaned, regions, cities, diplomacy, rng: rng.getState() };

  const summary = attackerWon
    ? `${attackerSide.label} defeats ${defenderSide.label} and takes ${regionName}.`
    : `${defenderSide.label} repels ${attackerSide.label} at ${regionName}.`;

  const detail: WarDetail = {
    regionId: defenderRegion,
    regionName,
    biome,
    attacker: attackerSide,
    defender: defenderSide,
    attackShare: Number(attackShare.toFixed(3)),
    roll,
    luck: Number(luck.toFixed(3)),
    attackerWon,
    attackerLoss: Number(attackerLoss.toFixed(3)),
    defenderLoss: Number(defenderLoss.toFixed(3)),
    attackerRemaining,
    defenderRemaining,
    captured,
    summary,
  };

  return { detail, rng: rng.getState(), state: next, events };
}

/** Rough strength number for UI and AI, no randomness. */
export function estimateStrength(
  data: { world: WorldData; units: UnitsData; research: ResearchData },
  state: GameState,
  owner: OwnerId,
  units: Record<string, number>,
  morale: number,
  regionId: string,
  isDefender: boolean,
): number {
  return computeSide(
    data.units, data.research, state, data.world,
    owner, owner, units, morale, regionId, isDefender,
  ).total;
}

export function stacksToUnits(stacks: Stack[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const s of stacks) for (const [uid, c] of Object.entries(s.units)) out[uid] = (out[uid] ?? 0) + c;
  return out;
}

export function emptyPool(): ResourcePool {
  return { food: 0, coin: 0, manpower: 0, influence: 0 };
}
