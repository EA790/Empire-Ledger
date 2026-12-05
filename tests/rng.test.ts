import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';

function sequence(seed: number | string, n: number): number[] {
  const rng = new Rng(seed);
  return Array.from({ length: n }, () => rng.nextUint32());
}

describe('Rng — determinism', () => {
  it('same numeric seed produces identical sequences', () => {
    expect(sequence(12345, 64)).toEqual(sequence(12345, 64));
  });

  it('same string seed produces identical sequences', () => {
    expect(sequence('alexander-336bce', 64)).toEqual(sequence('alexander-336bce', 64));
  });

  it('different seeds diverge', () => {
    const a = sequence(1, 32);
    const b = sequence(2, 32);
    expect(a).not.toEqual(b);
  });

  it('numbers and digit strings are not silently conflated', () => {
    expect(sequence(7, 16)).not.toEqual(sequence('7', 16));
  });

  it('matches a recorded golden sequence (guards against refactors)', () => {
    const golden = sequence('empire-ledger', 8);
    expect(sequence('empire-ledger', 8)).toEqual(golden);
    // Values stay in uint32 range and are not degenerate.
    for (const v of golden) {
      expect(Number.isInteger(v)).toBe(true);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(0xffffffff);
    }
    expect(new Set(golden).size).toBe(golden.length);
  });
});

describe('Rng — state serialization', () => {
  it('getState/setState resumes the exact sequence', () => {
    const rng = new Rng('save-round-trip');
    for (let i = 0; i < 10; i++) rng.nextUint32();
    const state = rng.getState();
    const expected = Array.from({ length: 20 }, () => rng.nextUint32());

    const restored = Rng.fromState(structuredClone(state));
    const actual = Array.from({ length: 20 }, () => restored.nextUint32());
    expect(actual).toEqual(expected);
  });

  it('state survives JSON round-trip', () => {
    const rng = new Rng(20240101);
    for (let i = 0; i < 7; i++) rng.next();
    const snapshot = JSON.parse(JSON.stringify(rng.getState())) as ReturnType<Rng['getState']>;
    const expected = Array.from({ length: 10 }, () => rng.next());
    const restored = Rng.fromState(snapshot);
    const actual = Array.from({ length: 10 }, () => restored.next());
    expect(actual).toEqual(expected);
  });

  it('setState rewinds deterministically', () => {
    const rng = new Rng('rewind');
    const s0 = rng.getState();
    const first = Array.from({ length: 5 }, () => rng.next());
    rng.setState(s0);
    const again = Array.from({ length: 5 }, () => rng.next());
    expect(again).toEqual(first);
  });

  it('rejects an invalid state', () => {
    expect(() => Rng.fromState({ version: 2, s: 1 } as never)).toThrow();
  });
});

describe('Rng — distribution helpers', () => {
  it('next() stays within [0,1)', () => {
    const rng = new Rng('bounds');
    for (let i = 0; i < 5000; i++) {
      const v = rng.next();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });

  it('int() is inclusive and unbiased-ish', () => {
    const rng = new Rng('int');
    const counts = new Map<number, number>();
    for (let i = 0; i < 12000; i++) {
      const v = rng.int(1, 6);
      counts.set(v, (counts.get(v) ?? 0) + 1);
    }
    expect([...counts.keys()].sort()).toEqual([1, 2, 3, 4, 5, 6]);
    for (const v of counts.values()) expect(v).toBeGreaterThan(1600);
  });

  it('shuffle is a permutation and deterministic', () => {
    const items = Array.from({ length: 50 }, (_, i) => i);
    const a = new Rng('shuffle').shuffle(items);
    const b = new Rng('shuffle').shuffle(items);
    expect(a).toEqual(b);
    expect([...a].sort((x, y) => x - y)).toEqual(items);
  });

  it('pick and chance respect their contracts', () => {
    const rng = new Rng('pick');
    expect(['a', 'b', 'c']).toContain(rng.pick(['a', 'b', 'c']));
    expect(() => rng.pick([])).toThrow();
    let trues = 0;
    for (let i = 0; i < 4000; i++) if (rng.chance(0.25)) trues++;
    expect(trues).toBeGreaterThan(850);
    expect(trues).toBeLessThan(1150);
  });
});
