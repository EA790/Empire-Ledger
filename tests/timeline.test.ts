import { describe, expect, it } from 'vitest';
import {
  GLYPH_RATIO,
  currentCardHeight,
  endingAccent,
  endingLabel,
  epilogueHeight,
  estimateLines,
  pastCardHeight,
} from '../src/game/timeline';
import { STAT_KEYS, STAT_TINT, clampStat, statColor, strongestStat } from '../src/game/stats';
import { easeInOutCubic, easeOutCubic, easeOutQuad, progress } from '../src/ui/ease';
import type { StoryEnding, StoryEvent } from '../src/data/storySchema';

const event = {
  id: 'e1',
  year: -334,
  season: 0,
  place: { name: 'Pella', lat: 40.7, lng: 22.5 },
  title: 'A son born in Macedon',
  summary: 'A short summary.',
  why: 'Because it mattered.',
  choice: 'What do you do?',
  people: ['Alexander'],
  war: null,
  source: 'https://example.org',
  verified: true,
  mechanics: '',
  options: [],
} as unknown as StoryEvent;

const ending = {
  id: 'end-1',
  type: 'battle',
  title: 'The Last Line',
  text: 'A long enough ending text to wrap once or twice on a phone.',
  eventId: 'e1',
} as StoryEnding;

describe('line estimation', () => {
  it('keeps a short line on one row', () => {
    expect(estimateLines('Short', 600, '400 24px Inter')).toHaveLength(1);
  });

  it('wraps once the column is too narrow for the words', () => {
    const long = estimateLines('one two three four five six seven eight', 100, '400 24px Inter');
    expect(long.length).toBeGreaterThan(1);
  });

  it('never returns an empty array for real text', () => {
    expect(estimateLines('a', 20, '400 24px Inter').length).toBe(1);
  });

  it('reads the font size out of the css string, defaulting when absent', () => {
    const wide = estimateLines('alpha beta gamma delta', 300, '700 12px Inter');
    const narrow = estimateLines('alpha beta gamma delta', 80, '700 12px Inter');
    expect(narrow.length).toBeGreaterThan(wide.length);
    expect(estimateLines('alpha', 300, 'Inter').length).toBe(1);
  });

  it('uses the documented glyph ratio', () => {
    expect(GLYPH_RATIO).toBeCloseTo(0.52);
  });
});

describe('card heights', () => {
  it('gives a past card a floor so short chapters do not collapse', () => {
    expect(pastCardHeight(event, 700)).toBeGreaterThanOrEqual(210);
  });

  it('makes the current card taller than the same card once answered', () => {
    expect(currentCardHeight(event, 700)).toBeGreaterThan(pastCardHeight(event, 700));
  });

  it('grows when the text has to wrap more', () => {
    expect(currentCardHeight(event, 200)).toBeGreaterThan(currentCardHeight(event, 900));
  });

  it('reserves space for both options on the current card', () => {
    // Two 120px buttons plus their 12px gap and padding.
    expect(currentCardHeight(event, 700)).toBeGreaterThan(2 * 132);
  });

  it('sizes the epilogue from the ending text and falls back without one', () => {
    const short = epilogueHeight(ending, 700);
    const long = epilogueHeight({ ...ending, text: ending.text.repeat(6) }, 700);
    expect(long).toBeGreaterThan(short);
    expect(epilogueHeight(null, 700)).toBe(420);
  });

  it('is stable: the same input twice gives the same height', () => {
    expect(currentCardHeight(event, 640)).toBe(currentCardHeight(event, 640));
  });
});

describe('ending presentation', () => {
  it('colours each ending type distinctly', () => {
    const types: Array<StoryEnding['type']> = [
      'battle',
      'assassination',
      'old-age',
      'alt-history',
      'canon',
    ];
    const colours = types.map((t) => endingAccent(t));
    expect(new Set(colours).size).toBe(types.length);
  });

  it('labels every type in capitals', () => {
    expect(endingLabel('battle')).toBe('BATTLE ENDING');
    expect(endingLabel('canon')).toBe('CANON ENDING');
    for (const t of ['battle', 'assassination', 'old-age', 'alt-history', 'canon'] as const) {
      expect(endingLabel(t)).toBe(endingLabel(t).toUpperCase());
    }
  });
});

describe('stat presentation', () => {
  it('has a tint for every stat and nothing else', () => {
    for (const key of STAT_KEYS) expect(STAT_TINT[key]).toMatch(/^#[0-9A-F]{6}$/i);
    expect(Object.keys(STAT_TINT).sort()).toEqual([...STAT_KEYS].sort());
  });

  it('falls back for an unknown key', () => {
    expect(statColor('charisma')).toBe('#E2DBCC');
    expect(statColor('charisma', '#000000')).toBe('#000000');
  });

  it('clamps to the 0..100 band and rejects nonsense', () => {
    expect(clampStat(140)).toBe(100);
    expect(clampStat(-5)).toBe(0);
    expect(clampStat(Number.NaN)).toBe(0);
    expect(clampStat(51.6)).toBe(52);
  });

  it('names the strongest stat, resolving ties by declaration order', () => {
    expect(
      strongestStat({ smart: 10, looks: 10, happiness: 10, sadness: 10, fitness: 10 }),
    ).toBe('smart');
    expect(
      strongestStat({ smart: 10, looks: 40, happiness: 10, sadness: 10, fitness: 10 }),
    ).toBe('looks');
  });
});

describe('easing', () => {
  it('pins both ends', () => {
    for (const fn of [easeOutCubic, easeOutQuad, easeInOutCubic]) {
      expect(fn(0)).toBe(0);
      expect(fn(1)).toBe(1);
    }
  });

  it('clamps beyond the range instead of overshooting', () => {
    expect(easeOutCubic(-3)).toBe(0);
    expect(easeOutCubic(9)).toBe(1);
  });

  it('moves fastest at the start for ease-out', () => {
    expect(easeOutCubic(0.25)).toBeGreaterThan(0.25);
    expect(easeOutQuad(0.25)).toBeGreaterThan(0.25);
  });

  it('is symmetric for in-out', () => {
    expect(easeInOutCubic(0.5)).toBeCloseTo(0.5);
    expect(easeInOutCubic(0.2) + easeInOutCubic(0.8)).toBeCloseTo(1);
  });

  it('measures progress and handles a zero duration', () => {
    expect(progress(50, 0, 100)).toBeCloseTo(0.5);
    expect(progress(-10, 0, 100)).toBe(0);
    expect(progress(500, 0, 100)).toBe(1);
    expect(progress(5, 0, 0)).toBe(1);
  });
});
