/**
 * Deterministic seeded RNG (mulberry32). Same seed + same call order = same
 * sequence, on every engine and run. State is a single uint32 and is
 * serializable so saves round-trip exactly.
 *
 * Note: mulberry32 advances by a fixed increment (0x6d2b79f5), so consecutive
 * raw values can correlate for the first outputs; we warm up and use the
 * high bits via Math.imul finalizers, which is fine for game-scale use.
 */

export interface RngState {
  readonly version: 1;
  readonly s: number;
}

export function hashSeed(seed: number | string): number {
  if (typeof seed === 'number') {
    if (!Number.isFinite(seed)) throw new Error('RNG seed must be finite');
    return (Math.floor(seed) >>> 0) || 0x9e3779b9;
  }
  // FNV-1a 32-bit over UTF-16 code units, then a final mix.
  let h = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  return h >>> 0 || 0x9e3779b9;
}

export class Rng {
  private s: number;

  constructor(seed: number | string) {
    this.s = hashSeed(seed);
    // Discard a few outputs so small/seeded values are already mixed.
    for (let i = 0; i < 4; i++) this.nextUint32();
  }

  /** mulberry32 step. */
  nextUint32(): number {
    this.s = (this.s + 0x6d2b79f5) >>> 0;
    let t = this.s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return (t ^ (t >>> 14)) >>> 0;
  }

  /** Uniform float in [0, 1). */
  next(): number {
    return this.nextUint32() / 4294967296;
  }

  /** Uniform float in [min, max). */
  float(min: number, max: number): number {
    if (max <= min) throw new Error('float(min,max) needs max > min');
    return min + this.next() * (max - min);
  }

  /** Uniform integer in [min, max] inclusive. */
  int(min: number, max: number): number {
    if (!Number.isInteger(min) || !Number.isInteger(max) || max < min) {
      throw new Error(`int(min,max) needs integers with max >= min, got ${min}..${max}`);
    }
    return min + Math.floor(this.next() * (max - min + 1));
  }

  /** true with probability p. */
  chance(p: number): boolean {
    return this.next() < p;
  }

  pick<T>(items: readonly T[]): T {
    if (items.length === 0) throw new Error('pick() on empty array');
    return items[this.int(0, items.length - 1)] as T;
  }

  shuffle<T>(items: readonly T[]): T[] {
    const out = items.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = this.int(0, i);
      const tmp = out[i] as T;
      out[i] = out[j] as T;
      out[j] = tmp;
    }
    return out;
  }

  getState(): RngState {
    return { version: 1, s: this.s >>> 0 };
  }

  setState(state: RngState): void {
    if (state.version !== 1 || !Number.isInteger(state.s)) {
      throw new Error('Invalid RNG state');
    }
    this.s = state.s >>> 0;
  }

  static fromState(state: RngState): Rng {
    if (!state || state.version !== 1 || !Number.isInteger(state.s)) {
      throw new Error('Invalid RNG state');
    }
    const rng = Object.create(Rng.prototype) as Rng;
    // Bypass the constructor warm-up so state restores exactly.
    (rng as unknown as { s: number }).s = state.s >>> 0;
    return rng;
  }
}
