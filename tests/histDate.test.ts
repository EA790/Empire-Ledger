import { describe, expect, it } from 'vitest';
import {
  HistDateError,
  addSeasons,
  addYears,
  compare,
  eraLabel,
  format,
  fromAbsoluteSeason,
  isBefore,
  makeDate,
  parse,
  seasonName,
  toAbsoluteSeason,
  toKey,
} from '../src/core/histDate';

describe('HistDate — construction', () => {
  it('rejects year zero', () => {
    expect(() => makeDate(0, 0)).toThrow(HistDateError);
  });

  it('rejects non-integer years and bad seasons', () => {
    expect(() => makeDate(1.5, 0)).toThrow(/integer/);
    expect(() => makeDate(100, 4)).toThrow(/season/);
    expect(() => makeDate(100, -1)).toThrow(/season/);
  });
});

describe('HistDate — BCE to CE transition', () => {
  it('goes 1 BCE Winter -> 1 CE Spring with no year zero', () => {
    const winterBce = makeDate(-1, 3);
    const springCe = addSeasons(winterBce, 1);
    expect(springCe).toEqual({ year: 1, season: 0 });
  });

  it('crosses multiple years backwards from CE into BCE', () => {
    // 2 CE - 1y = 1 CE, -2y = 1 BCE, -3y = 2 BCE (no year zero)
    const d = addYears(makeDate(2, 0), -3);
    expect(d).toEqual({ year: -2, season: 0 });
  });

  it('absolute season is strictly increasing across the era boundary', () => {
    const seq = [
      makeDate(-1, 2),
      makeDate(-1, 3),
      makeDate(1, 0),
      makeDate(1, 1),
    ] as const;
    for (let i = 1; i < seq.length; i++) {
      expect(compare(seq[i]!, seq[i - 1]!)).toBe(1);
      expect(toAbsoluteSeason(seq[i]!)).toBe(toAbsoluteSeason(seq[i - 1]!) + 1);
    }
  });

  it('round-trips absolute season indices', () => {
    for (let abs = -40; abs <= 40; abs++) {
      const d = fromAbsoluteSeason(abs);
      expect(toAbsoluteSeason(d)).toBe(abs);
      expect(d.year).not.toBe(0);
    }
  });

  it('never produces year zero while walking 200 seasons from 3 BCE', () => {
    let d = makeDate(-3, 0);
    for (let i = 0; i < 200; i++) {
      d = addSeasons(d, 1);
      expect(d.year).not.toBe(0);
    }
  });
});

describe('HistDate — leap-free arithmetic', () => {
  it('adds whole years by seasons, season preserved', () => {
    expect(addYears(makeDate(-356, 1), 20)).toEqual({ year: -336, season: 1 });
    expect(addYears(makeDate(1162, 3), 44)).toEqual({ year: 1206, season: 3 });
  });

  it('is exact over long spans (no floating error)', () => {
    const start = makeDate(-3000, 0);
    const end = addYears(start, 4899);
    expect(end).toEqual({ year: 1900, season: 0 });
    expect(toAbsoluteSeason(end) - toAbsoluteSeason(start)).toBe(4899 * 4);
  });

  it('handles negative season deltas', () => {
    expect(addSeasons(makeDate(1, 0), -1)).toEqual({ year: -1, season: 3 });
    expect(addSeasons(makeDate(1, 0), -4)).toEqual({ year: -1, season: 0 });
  });
});

describe('HistDate — season wraparound', () => {
  it('wraps Winter -> Spring within a year', () => {
    expect(addSeasons(makeDate(44, 3), 1)).toEqual({ year: 45, season: 0 });
  });

  it('wraps Spring -> Winter going back', () => {
    expect(addSeasons(makeDate(44, 0), -1)).toEqual({ year: 43, season: 3 });
  });

  it('keeps season names in canonical order', () => {
    expect([0, 1, 2, 3].map((s) => seasonName(makeDate(100, s)))).toEqual([
      'Spring',
      'Summer',
      'Autumn',
      'Winter',
    ]);
  });
});

describe('HistDate — formatting', () => {
  it('formats BCE and CE with the middle dot', () => {
    expect(format(makeDate(-325, 1))).toBe('325 BCE · Summer');
    expect(format(makeDate(-44, 0))).toBe('44 BCE · Spring');
    expect(format(makeDate(1162, 2))).toBe('1162 CE · Autumn');
  });

  it('labels eras', () => {
    expect(eraLabel(-1)).toBe('BCE');
    expect(eraLabel(1)).toBe('CE');
  });

  it('produces a compact key', () => {
    expect(toKey(makeDate(-356, 1))).toBe('356BCE-S1');
    expect(toKey(makeDate(1769, 3))).toBe('1769CE-S3');
  });
});

describe('HistDate — parsing', () => {
  it('parses formatted strings', () => {
    expect(parse('325 BCE · Summer')).toEqual(makeDate(-325, 1));
    expect(parse('44 BCE · Spring')).toEqual(makeDate(-44, 0));
    expect(parse('1162 CE · Autumn')).toEqual(makeDate(1162, 2));
  });

  it('is case- and separator-tolerant', () => {
    expect(parse('325bc summer')).toEqual(makeDate(-325, 1));
    expect(parse('325 BC · autumn')).toEqual(makeDate(-325, 2));
    expect(parse('1162 AD Winter')).toEqual(makeDate(1162, 3));
  });

  it('parses compact keys used by JSON', () => {
    expect(parse('356BCE-S2')).toEqual(makeDate(-356, 2));
    expect(parse('1918CE-S3')).toBeInstanceOf(Object);
    expect(parse('1918CE-S3')).toEqual(makeDate(1918, 3));
  });

  it('defaults to Spring when no season is given', () => {
    expect(parse('1492')).toEqual(makeDate(1492, 0));
    expect(parse('44 BCE')).toEqual(makeDate(-44, 0));
  });

  it('rejects zero, unknown seasons and garbage', () => {
    expect(() => parse('0 CE')).toThrow(/Year 0/);
    expect(() => parse('100 BCE · Monsoon')).toThrow(/Unknown season/);
    expect(() => parse('whenever')).toThrow(HistDateError);
    expect(() => parse('')).toThrow(HistDateError);
  });

  it('round-trips format -> parse', () => {
    const dates = [makeDate(-3000, 0), makeDate(-356, 1), makeDate(-1, 3), makeDate(1, 0), makeDate(1900, 2)];
    for (const d of dates) expect(parse(format(d))).toEqual(d);
  });
});

describe('HistDate — ordering', () => {
  it('orders correctly across eras', () => {
    expect(isBefore(makeDate(-44, 0), makeDate(1, 0))).toBe(true);
    expect(isBefore(makeDate(1, 3), makeDate(-1, 0))).toBe(false);
    expect(compare(makeDate(100, 2), makeDate(100, 2))).toBe(0);
    expect(compare(makeDate(100, 3), makeDate(100, 2))).toBe(1);
  });
});
