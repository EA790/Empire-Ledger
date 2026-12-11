import { describe, expect, it } from 'vitest';
import {
  CAMPAIGN_START,
  choose,
  currentEvent,
  deltaOf,
  formatDelta,
  isComplete,
  legacyScore,
  startRun,
} from '../src/game/campaign';
import type { Story } from '../src/data/storySchema';
import alexanderJson from '../data/stories/alexander.json';

const story = alexanderJson as unknown as Story;

describe('campaign run', () => {
  it('starts at the first event with the opening resources', () => {
    const run = startRun(story);
    expect(run.index).toBe(0);
    expect(run.resources).toEqual({ ...CAMPAIGN_START });
    expect(currentEvent(story, run)?.id).toBe('atg-001');
  });

  it('applies the canon effects and advances exactly one event', () => {
    const run = choose(story, startRun(story), 'canon');
    const first = story.events[0]!;
    const canon = first.options.find((o) => o.id === 'canon')!;
    const expected = CAMPAIGN_START.influence + (deltaOf(canon.effects).influence ?? 0);
    expect(run.index).toBe(1);
    expect(run.resources.influence).toBe(expected);
    expect(run.choices).toHaveLength(1);
    expect(run.choices[0]!.eventId).toBe(first.id);
    expect(currentEvent(story, run)?.id).toBe('atg-002');
  });

  it('trades influence for coin on a divergence and records the flag', () => {
    const run = choose(story, startRun(story), 'diverge');
    expect(run.resources.coin).toBeGreaterThan(CAMPAIGN_START.coin);
    expect(run.resources.influence).toBeLessThan(CAMPAIGN_START.influence);
    expect(run.flags).toContain('timeline:alexander-diverged');
  });

  it('never lets a resource fall below zero', () => {
    let run = startRun(story);
    // Diverge all the way through: influence losses would go negative.
    for (let i = 0; i < 12; i++) run = choose(story, run, 'diverge');
    expect(run.resources.influence).toBeGreaterThanOrEqual(0);
    expect(run.resources.coin).toBeGreaterThanOrEqual(0);
  });

  it('finishes after the last event and refuses further choices', () => {
    let run = startRun(story);
    while (!isComplete(story, run)) run = choose(story, run, 'canon');
    expect(run.index).toBe(story.events.length);
    expect(run.choices).toHaveLength(story.events.length);
    expect(currentEvent(story, run)).toBeNull();
    expect(choose(story, run, 'canon')).toBe(run);
    expect(legacyScore(run)).toBeGreaterThan(0);
  });

  it('does not mutate the run it was given', () => {
    const run = startRun(story);
    const before = JSON.stringify(run);
    choose(story, run, 'canon');
    expect(JSON.stringify(run)).toBe(before);
  });

  it('formats signed deltas for the choice buttons', () => {
    expect(formatDelta('influence', 6)).toBe('+6 Influence');
    expect(formatDelta('coin', -2)).toBe('−2 Coin');
    expect(formatDelta('manpower', 0)).toBe('±0 Manpower');
  });
});
