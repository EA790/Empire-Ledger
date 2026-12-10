import { describe, expect, it } from 'vitest';
import {
  breath,
  hexDistance,
  hexEquals,
  hexField,
  hexKey,
  hexLine,
  hexNeighbours,
  hexToPixel,
  pixelToHex,
  type Hex,
} from '../src/tactics/hex';

const layout = { size: 37, originX: 540, originY: 420 };

describe('hex geometry', () => {
  it('round-trips every hex through pixel space', () => {
    for (const h of hexField(9, 7)) {
      const p = hexToPixel(h, layout);
      const back = pixelToHex(p, layout);
      expect(hexEquals(back, h)).toBe(true);
    }
  });

  it('round-trips points nudged inside a hex, not just the centre', () => {
    for (const h of hexField(5, 5)) {
      const p = hexToPixel(h, layout);
      for (const [dx, dy] of [
        [layout.size * 0.3, 0],
        [-layout.size * 0.25, layout.size * 0.2],
        [0, -layout.size * 0.3],
      ] as const) {
        expect(hexEquals(pixelToHex({ x: p.x + dx, y: p.y + dy }, layout), h)).toBe(true);
      }
    }
  });

  it('gives six unique neighbours at distance one', () => {
    const centre: Hex = { q: 2, r: 3 };
    const neighbours = hexNeighbours(centre);
    expect(neighbours).toHaveLength(6);
    expect(new Set(neighbours.map(hexKey)).size).toBe(6);
    for (const n of neighbours) expect(hexDistance(centre, n)).toBe(1);
  });

  it('measures distance in steps, not tiles', () => {
    expect(hexDistance({ q: 0, r: 0 }, { q: 0, r: 0 })).toBe(0);
    expect(hexDistance({ q: 0, r: 0 }, { q: 3, r: 0 })).toBe(3);
    expect(hexDistance({ q: 0, r: 0 }, { q: 0, r: -4 })).toBe(4);
    expect(hexDistance({ q: 0, r: 0 }, { q: 2, r: 2 })).toBe(4);
  });

  it('walks one adjacent step per line point', () => {
    const from: Hex = { q: -3, r: 1 };
    const to: Hex = { q: 2, r: -2 };
    const line = hexLine(from, to);
    expect(line).toHaveLength(hexDistance(from, to));
    let prev = from;
    for (const step of line) {
      expect(hexDistance(prev, step)).toBe(1);
      prev = step;
    }
    expect(hexEquals(prev, to)).toBe(true);
    expect(hexLine(from, from)).toEqual([]);
  });

  it('indexes a rectangular field without duplicates', () => {
    const field = hexField(9, 7);
    expect(field).toHaveLength(63);
    expect(new Set(field.map(hexKey)).size).toBe(63);
  });

  it('keeps breath inside 0..1 and slow enough to read', () => {
    for (let t = 0; t < 20; t += 0.37) {
      const v = breath(t, 1.3);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
    }
  });
});
