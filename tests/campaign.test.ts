import { describe, expect, it } from 'vitest';
import {
  CAMPAIGN_START,
  STATS_START,
  buildTree,
  choose,
  currentEvent,
  deltaOf,
  endingFor,
  formatDelta,
  formatStatDelta,
  isComplete,
  legacyScore,
  startRun,
} from '../src/game/campaign';
import type { Story } from '../src/data/storySchema';
import alexanderJson from '../data/stories/alexander.json';
import { storyProfile } from '../src/game/profiles';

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
    expect(formatStatDelta('smart', 3)).toBe('+3 Smart');
    expect(formatStatDelta('sadness', -1)).toBe('−1 Sadness');
  });

  it('carries the five Free Play stats into the run and clamps them', () => {
    const run = choose(story, startRun(story), 'canon');
    const first = story.events[0]!;
    const canon = first.options.find((o) => o.id === 'canon')!;
    // Story Mode starts from the figure's fixed historical baseline: the
    // profile replaces the generic STATS_START opener.
    const baseline = storyProfile(story.character)?.stats ?? STATS_START;
    expect(run.stats.smart).toBe(baseline.smart + canon.stats.smart);
    expect(run.stats.fitness).toBe(baseline.fitness + canon.stats.fitness);
    expect(run.choices[0]!.statDeltas).toEqual(
      expect.objectContaining({ smart: canon.stats.smart }),
    );
  });

  it('ends a diverged life at its authored alternate ending', () => {
    const run = choose(story, startRun(story), 'diverge');
    const ending = endingFor(story, run);
    expect(run.endingId).toBeTruthy();
    expect(isComplete(story, run)).toBe(true);
    expect(currentEvent(story, run)).toBeNull();
    expect(ending?.id).toBe(run.endingId);
    expect(ending?.type).not.toBe('canon');
    expect(ending?.title.length).toBeGreaterThan(2);
    expect(choose(story, run, 'canon')).toBe(run);
  });

  it('closes a canon playthrough with the historical ending', () => {
    let run = startRun(story);
    while (!isComplete(story, run)) run = choose(story, run, 'canon');
    expect(run.endingId).toBeNull();
    const ending = endingFor(story, run);
    expect(ending?.type).toBe('canon');
    expect(ending?.id).toBe(story.canonEnding.id);
  });

  it('builds a tree with a spine and one branch per divergence', () => {
    const run = startRun(story);
    const tree = buildTree(story, run);
    expect(tree.nodes.filter((n) => n.kind === 'event')).toHaveLength(story.events.length);
    expect(tree.nodes.filter((n) => n.kind === 'ending')).toHaveLength(
      story.endings.length + 1,
    );
    expect(tree.edges).toHaveLength(story.events.length * 2);
    const first = tree.nodes.find((n) => n.id === `event:${story.events[0]!.id}`);
    expect(first && first.kind === 'event' ? first.current : null).toBe(true);
    expect(tree.nodes.filter((n) => n.reached)).toHaveLength(1);
  });

  it('marks reached nodes and the taken edge as the run advances', () => {
    const run = choose(story, startRun(story), 'diverge');
    const tree = buildTree(story, run);
    const first = tree.nodes.find((n) => n.id === `event:${story.events[0]!.id}`);
    expect(first?.reached).toBe(true);
    expect(first && first.kind === 'event' ? first.taken : null).toBe('diverge');
    const branch = tree.edges.find((e) => e.kind === 'diverge' && e.from === first?.id);
    expect(branch?.reached).toBe(true);
    const ending = tree.nodes.find((n) => n.id === `ending:${run.endingId}`);
    expect(ending?.reached).toBe(true);
    expect(ending && ending.kind === 'ending' ? ending.canon : true).toBe(false);
  });
});
