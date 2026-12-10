/**
 * Real-time tactical battle on the hex field.
 *
 * The strategic map resolves wars with a seeded roll (rules.ts). This is the
 * other half: when the player wants to fight a battle by hand, the same
 * forces become units on a hex grid and the outcome is decided by manoeuvre,
 * match-ups and timing rather than a single roll.
 *
 * Everything here is plain data and pure functions of (state, dt, seed), so a
 * battle runs identically on device and in tests, and can be paused without
 * any hidden timer state.
 */

import type { Rng } from '../core/rng';
import { hexDistance, hexEquals, hexKey, hexNeighbours, hexLine, type Hex } from './hex';

export type Side = 'player' | 'enemy';
export type UnitKind = 'infantry' | 'cavalry' | 'archers';

export interface TacticalUnit {
  id: string;
  side: Side;
  kind: UnitKind;
  hex: Hex;
  hp: number;
  maxHp: number;
  morale: number;
  /** Seconds until this unit may act again. */
  cooldown: number;
  /** Set when the unit is walking; drawn mid-step by the scene. */
  target: Hex | null;
  /** 0..1 swing animation phase for the attack, decayed by the scene. */
  strike: number;
}

export interface TacticalBattle {
  units: TacticalUnit[];
  /** Seconds of simulated battle time (not wall clock). */
  elapsed: number;
  over: boolean;
  winner: Side | null;
  /** Last few events, newest first, for the ticker. */
  log: string[];
  rng: Rng;
  field: { cols: number; rows: number };
}

export const UNIT_META: Record<
  UnitKind,
  { label: string; move: number; range: number; damage: number; cooldown: number; glyph: string }
> = {
  // Cavalry closes fast and hits archers hard; archers outrange infantry;
  // infantry holds the line and breaks cavalry.
  infantry: { label: 'Infantry', move: 1, range: 1, damage: 16, cooldown: 1.15, glyph: '⚔' },
  cavalry: { label: 'Cavalry', move: 2, range: 1, damage: 14, cooldown: 0.85, glyph: '⚑' },
  archers: { label: 'Archers', move: 1, range: 2, damage: 11, cooldown: 1.5, glyph: '➶' },
};

/** Damage multiplier for attacker kind against defender kind. */
const MATCHUP: Record<UnitKind, Record<UnitKind, number>> = {
  infantry: { infantry: 1, cavalry: 1.6, archers: 0.85 },
  cavalry: { infantry: 0.8, cavalry: 1, archers: 1.7 },
  archers: { infantry: 1.35, cavalry: 0.7, archers: 1 },
};

export function makeUnit(
  id: string,
  side: Side,
  kind: UnitKind,
  hex: Hex,
  /** 0..1 from the battle's seeded stream; staggered so lines don't act as one. */
  jitter = 0.5,
): TacticalUnit {
  const hp = kind === 'cavalry' ? 100 : kind === 'archers' ? 80 : 120;
  return {
    id,
    side,
    kind,
    hex,
    hp,
    maxHp: hp,
    morale: 100,
    cooldown: 0.2 + jitter * 0.3,
    target: null,
    strike: 0,
  };
}

export function unitAt(battle: TacticalBattle, hex: Hex): TacticalUnit | null {
  return battle.units.find((u) => u.hp > 0 && hexEquals(u.hex, hex)) ?? null;
}

export function living(battle: TacticalBattle, side: Side): TacticalUnit[] {
  return battle.units.filter((u) => u.hp > 0 && u.side === side);
}

export function sideStrength(battle: TacticalBattle, side: Side): { hp: number; max: number } {
  const units = battle.units.filter((u) => u.side === side);
  return {
    hp: units.reduce((n, u) => n + Math.max(0, u.hp), 0),
    max: units.reduce((n, u) => n + u.maxHp, 0),
  };
}

function nearestEnemy(battle: TacticalBattle, unit: TacticalUnit): TacticalUnit | null {
  let best: TacticalUnit | null = null;
  let bestD = Infinity;
  for (const other of battle.units) {
    if (other.hp <= 0 || other.side === unit.side) continue;
    const d = hexDistance(unit.hex, other.hex);
    if (d < bestD) {
      bestD = d;
      best = other;
    }
  }
  return best;
}

/** One hex step toward the target, avoiding occupied cells. */
function stepToward(battle: TacticalBattle, unit: TacticalUnit, toward: Hex): Hex | null {
  const path = hexLine(unit.hex, toward);
  if (path.length === 0) return null;
  let cursor = unit.hex;
  for (let i = 0; i < Math.min(UNIT_META[unit.kind].move, path.length); i++) {
    const next = path[i]!;
    if (unitAt(battle, next) && !hexEquals(next, toward)) break;
    if (!inField(battle, next)) break;
    cursor = next;
  }
  return hexEquals(cursor, unit.hex) ? null : cursor;
}

function inField(battle: TacticalBattle, h: Hex): boolean {
  return h.r >= 0 && h.r < battle.field.rows && h.q + Math.floor(h.r / 2) >= 0 && h.q + Math.floor(h.r / 2) < battle.field.cols;
}

/**
 * Advance the battle by `dt` seconds. Returns a new battle object; the input is
 * never mutated, which keeps React-free rendering and tests simple.
 */
export function advanceBattle(battle: TacticalBattle, dt: number): TacticalBattle {
  if (battle.over) return battle;
  const next: TacticalBattle = {
    ...battle,
    units: battle.units.map((u) => ({ ...u, strike: Math.max(0, u.strike - dt * 2.2) })),
    log: [...battle.log],
    rng: battle.rng,
  };
  next.elapsed += dt;

  for (const unit of next.units) {
    if (unit.hp <= 0) continue;
    unit.cooldown -= dt;
    if (unit.cooldown > 0) continue;

    const meta = UNIT_META[unit.kind];
    const enemy = nearestEnemy(next, unit);
    if (!enemy) break;

    const dist = hexDistance(unit.hex, enemy.hex);
    if (dist <= meta.range) {
      // Attack.
      const mult = MATCHUP[unit.kind][enemy.kind];
      const variance = 0.85 + (next.rng.next() * 0.3);
      const dmg = Math.round(meta.damage * mult * variance);
      enemy.hp = Math.max(0, enemy.hp - dmg);
      enemy.morale = Math.max(0, enemy.morale - dmg * 0.7);
      unit.strike = 1;
      unit.cooldown = meta.cooldown;
      if (enemy.hp <= 0) {
        next.log.unshift(`${meta.label} breaks an enemy ${UNIT_META[enemy.kind].label.toLowerCase()}`);
        if (next.log.length > 5) next.log.pop();
      }
    } else {
      // Move closer.
      const step = stepToward(next, unit, enemy.hex);
      if (step) {
        unit.hex = step;
        unit.cooldown = 0.35;
      } else {
        unit.cooldown = 0.2;
      }
    }
  }

  const player = living(next, 'player');
  const enemy = living(next, 'enemy');
  if (player.length === 0 || enemy.length === 0) {
    next.over = true;
    next.winner = enemy.length === 0 ? 'player' : 'enemy';
  }
  return next;
}

/** Two mirrored battle lines, the classic deployment. */
export function deployBattle(rng: Rng, field = { cols: 9, rows: 7 }): TacticalBattle {
  const mid = Math.floor(field.rows / 2);
  const rowOffset = (r: number) => -Math.floor(r / 2);
  const leftCol = 1;
  const rightCol = field.cols - 2;

  const playerLine: Array<[UnitKind, number]> = [
    ['infantry', mid - 1],
    ['infantry', mid],
    ['infantry', mid + 1],
    ['cavalry', mid + 2],
    ['archers', mid - 2],
  ];
  const enemyLine: Array<[UnitKind, number]> = [
    ['infantry', mid - 1],
    ['infantry', mid],
    ['infantry', mid + 1],
    ['cavalry', mid - 2],
    ['archers', mid + 2],
  ];

  const units: TacticalUnit[] = [];
  playerLine.forEach(([kind, row], i) => {
    units.push(makeUnit(`p${i}`, 'player', kind, { q: leftCol + rowOffset(row), r: row }, rng.next()));
  });
  enemyLine.forEach(([kind, row], i) => {
    units.push(makeUnit(`e${i}`, 'enemy', kind, { q: rightCol + rowOffset(row), r: row }, rng.next()));
  });

  return {
    units,
    elapsed: 0,
    over: false,
    winner: null,
    log: ['The lines close'],
    rng,
    field,
  };
}

/** Suggest a move hex when the player taps one of their units. */
export function reachable(battle: TacticalBattle, unit: TacticalUnit): Hex[] {
  const meta = UNIT_META[unit.kind];
  const out: Hex[] = [];
  const seen = new Set<string>([hexKey(unit.hex)]);
  let frontier: Hex[] = [unit.hex];
  for (let step = 0; step < meta.move; step++) {
    const nextFrontier: Hex[] = [];
    for (const h of frontier) {
      for (const n of hexNeighbours(h)) {
        const k = hexKey(n);
        if (seen.has(k)) continue;
        if (!inField(battle, n)) continue;
        if (unitAt(battle, n)) continue;
        seen.add(k);
        out.push(n);
        nextFrontier.push(n);
      }
    }
    frontier = nextFrontier;
  }
  return out;
}
