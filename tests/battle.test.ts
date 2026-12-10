import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import {
  advanceBattle,
  deployBattle,
  living,
  makeUnit,
  reachable,
  sideStrength,
  unitAt,
  UNIT_META,
  type TacticalBattle,
} from '../src/tactics/battle';
import { hexEquals, hexKey } from '../src/tactics/hex';

const FIELD = { cols: 9, rows: 9 };

function run(seed: string): TacticalBattle {
  let battle = deployBattle(new Rng(seed), FIELD);
  // 0.05 s steps, capped: a real battle should resolve well inside this.
  for (let i = 0; i < 2000 && !battle.over; i++) battle = advanceBattle(battle, 0.05);
  return battle;
}

describe('tactical battle', () => {
  it('deploys two mirrored lines on unique hexes', () => {
    const battle = deployBattle(new Rng('deploy'), FIELD);
    expect(battle.units).toHaveLength(10);
    expect(living(battle, 'player')).toHaveLength(5);
    expect(living(battle, 'enemy')).toHaveLength(5);
    const keys = battle.units.map((u) => hexKey(u.hex));
    expect(new Set(keys).size).toBe(keys.length);
    expect(battle.over).toBe(false);
  });

  it('gives the same deployment for the same seed', () => {
    const a = deployBattle(new Rng('same'), FIELD);
    const b = deployBattle(new Rng('same'), FIELD);
    expect(a.units.map((u) => [u.id, u.kind, hexKey(u.hex), u.cooldown])).toEqual(
      b.units.map((u) => [u.id, u.kind, hexKey(u.hex), u.cooldown]),
    );
    // ...and a different arrangement for a different seed.
    const c = deployBattle(new Rng('other'), FIELD);
    expect(c.units.map((u) => u.cooldown)).not.toEqual(a.units.map((u) => u.cooldown));
  });

  it('never mutates the battle it is given', () => {
    const before = deployBattle(new Rng('pure'), FIELD);
    const snapshot = JSON.stringify(before.units);
    advanceBattle(before, 2);
    expect(JSON.stringify(before.units)).toBe(snapshot);
    expect(before.elapsed).toBe(0);
  });

  it('resolves every seeded battle to a winner', () => {
    for (const seed of ['a', 'b', 'c', 'd', 'e', 'f']) {
      const battle = run(seed);
      expect(battle.over).toBe(true);
      expect(battle.winner === 'player' || battle.winner === 'enemy').toBe(true);
      expect(living(battle, battle.winner!).length).toBeGreaterThan(0);
      expect(living(battle, battle.winner === 'player' ? 'enemy' : 'player')).toHaveLength(0);
    }
  });

  it('plays the same battle identically from the same seed', () => {
    const a = run('identical');
    const b = run('identical');
    expect(a.winner).toBe(b.winner);
    expect(a.elapsed).toBeCloseTo(b.elapsed, 6);
    expect(a.units.map((u) => [u.id, u.hp, hexKey(u.hex)])).toEqual(
      b.units.map((u) => [u.id, u.hp, hexKey(u.hex)]),
    );
  });

  it('loses strength as the fight goes on', () => {
    let battle = deployBattle(new Rng('attrition'), FIELD);
    const start = sideStrength(battle, 'player').hp + sideStrength(battle, 'enemy').hp;
    for (let i = 0; i < 120; i++) battle = advanceBattle(battle, 0.05);
    const now = sideStrength(battle, 'player').hp + sideStrength(battle, 'enemy').hp;
    expect(now).toBeLessThan(start);
  });

  it('offers reachable cells that are empty, in field and within range', () => {
    const battle = deployBattle(new Rng('reach'), FIELD);
    const unit = battle.units.find((u) => u.side === 'player' && u.kind === 'cavalry')!;
    const cells = reachable(battle, unit);
    expect(cells.length).toBeGreaterThan(0);
    for (const h of cells) {
      expect(unitAt(battle, h)).toBeNull();
      expect(h.r).toBeGreaterThanOrEqual(0);
      expect(h.r).toBeLessThan(FIELD.rows);
      expect(hexEquals(h, unit.hex)).toBe(false);
    }
  });

  it('counts a unit as hit only once it is destroyed', () => {
    const battle = deployBattle(new Rng('unit-at'), FIELD);
    const unit = battle.units[0]!;
    expect(unitAt(battle, unit.hex)?.id).toBe(unit.id);
    const dead = { ...unit, hp: 0 };
    const withDead = { ...battle, units: [dead] };
    expect(unitAt(withDead, unit.hex)).toBeNull();
  });

  it('uses distinct movement and range for each arm', () => {
    expect(UNIT_META.cavalry.move).toBeGreaterThan(UNIT_META.infantry.move);
    expect(UNIT_META.archers.range).toBeGreaterThan(UNIT_META.infantry.range);
    const u = makeUnit('x', 'player', 'infantry', { q: 0, r: 0 });
    expect(u.hp).toBe(u.maxHp);
    expect(u.cooldown).toBeGreaterThanOrEqual(0.2);
    expect(u.cooldown).toBeLessThanOrEqual(0.5);
  });
});
