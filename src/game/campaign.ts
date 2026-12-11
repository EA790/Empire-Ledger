/**
 * Campaign run state for Story Mode.
 *
 * A run is a cursor into one authored story plus the resources, five character
 * stats, the name the player chose, and the choices made so far. It is pure
 * data and pure functions: the scene renders it, tests exercise it, and nothing
 * here touches the DOM, Date or Math.random.
 *
 * Effects and stat deltas come from data (tools/add_branches.py), never from
 * this file. Endings are counterfactual fiction unless `type` is "canon".
 */

import type { Effect } from '../data/effects';
import type { Story, StoryEnding, StoryEvent } from '../data/storySchema';
import { storyProfile } from './profiles';

export interface CampaignResources {
  influence: number;
  coin: number;
  manpower: number;
  food: number;
}

/** Free Play's character stats, carried through a story life. */
export interface CampaignStats {
  smart: number;
  looks: number;
  happiness: number;
  sadness: number;
  fitness: number;
}

export const STAT_KEYS = ['smart', 'looks', 'happiness', 'sadness', 'fitness'] as const;
export const STAT_LABELS: Record<keyof CampaignStats, string> = {
  smart: 'Smart',
  looks: 'Looks',
  happiness: 'Happiness',
  sadness: 'Sadness',
  fitness: 'Fitness',
};

export interface CampaignChoice {
  eventId: string;
  optionId: 'canon' | 'diverge';
  label: string;
  outcome: string;
  deltas: Partial<CampaignResources>;
  statDeltas: Partial<CampaignStats>;
}

export interface CampaignRun {
  storyId: string;
  /** Index of the next unanswered event; equals events.length when finished. */
  index: number;
  resources: CampaignResources;
  stats: CampaignStats;
  /** Set when a divergence ends the life early. */
  endingId: string | null;
  choices: CampaignChoice[];
  flags: string[];
}

export const CAMPAIGN_START: Readonly<CampaignResources> = {
  influence: 10,
  coin: 20,
  manpower: 10,
  food: 20,
};

export const STATS_START: Readonly<CampaignStats> = {
  smart: 50,
  looks: 50,
  happiness: 50,
  sadness: 15,
  fitness: 50,
};

/**
 * A run starts from the figure's fixed historical baseline. There is no naming
 * step and no reroll: Story Mode is a biography, not a character sheet.
 */
export function startRun(story: Story): CampaignRun {
  const profile = storyProfile(story.character);
  return {
    storyId: story.character,
    index: 0,
    resources: { ...CAMPAIGN_START },
    stats: { ...(profile?.stats ?? STATS_START) },
    endingId: null,
    choices: [],
    flags: [],
  };
}

export function currentEvent(story: Story, run: CampaignRun): StoryEvent | null {
  if (isComplete(story, run)) return null;
  return run.index < story.events.length ? (story.events[run.index] ?? null) : null;
}

export function isComplete(story: Story, run: CampaignRun): boolean {
  return run.endingId !== null || run.index >= story.events.length;
}

/** Total effect of an option across its effect list, ignoring flags. */
export function deltaOf(effects: readonly Effect[]): Partial<CampaignResources> {
  const out: Partial<CampaignResources> = {};
  for (const e of effects) {
    if (!e.resource || typeof e.amount !== 'number') continue;
    out[e.resource] = (out[e.resource] ?? 0) + e.amount;
  }
  return out;
}

/** Stat totals of an option, dropping zeroes for tidy chips. */
export function statDeltaOf(
  stats: Partial<Record<keyof CampaignStats, number>>,
): Partial<CampaignStats> {
  const out: Partial<CampaignStats> = {};
  for (const key of STAT_KEYS) {
    const value = stats[key] ?? 0;
    if (value !== 0) out[key] = value;
  }
  return out;
}

function clamp(value: number, min = 0, max = 100): number {
  return Math.max(min, Math.min(max, value));
}

/**
 * Applies one option and advances the cursor, or ends the run when the option
 * carries an ending. Returns a new run: the caller's snapshot is never mutated,
 * which keeps the timeline rendering honest.
 */
export function choose(story: Story, run: CampaignRun, optionId: 'canon' | 'diverge'): CampaignRun {
  const event = currentEvent(story, run);
  if (!event) return run;
  const option = event.options.find((o) => o.id === optionId);
  if (!option) return run;

  const resources = { ...run.resources };
  const stats = { ...run.stats };
  const flags = [...run.flags];
  for (const effect of option.effects) {
    if (effect.flag && !flags.includes(effect.flag)) flags.push(effect.flag);
    if (effect.resource && typeof effect.amount === 'number') {
      // Resources never go below zero: a bad century should not soft-lock.
      resources[effect.resource] = Math.max(0, resources[effect.resource] + effect.amount);
    }
  }
  for (const key of STAT_KEYS) {
    stats[key] = clamp(stats[key] + (option.stats[key] ?? 0));
  }

  const ended = option.ending ?? null;
  if (ended) {
    const target =
      story.endings.find((e) => e.id === ended) ??
      (story.canonEnding.id === ended ? story.canonEnding : null);
    // A gated branch cannot be taken on stats it does not have. The UI disables
    // the button too; this guard keeps saved or scripted input honest.
    if (target && !endingRequirementMet(target, run)) return run;
  }
  return {
    ...run,
    index: ended ? story.events.length : run.index + 1,
    endingId: ended,
    resources,
    stats,
    flags,
    choices: [
      ...run.choices,
      {
        eventId: event.id,
        optionId,
        label: option.label,
        outcome: option.outcome,
        deltas: deltaOf(option.effects),
        statDeltas: statDeltaOf(option.stats),
      },
    ],
  };
}

/**
 * The ending this run arrived at: an attached divergence ending when the run
 * left the record early, otherwise the historical close once every chapter has
 * been answered. Null while the life is still running.
 */
export function endingFor(story: Story, run: CampaignRun): StoryEnding | null {
  if (run.endingId) {
    return (
      story.endings.find((e) => e.id === run.endingId) ??
      (story.canonEnding.id === run.endingId ? story.canonEnding : null)
    );
  }
  if (run.index >= story.events.length) return story.canonEnding;
  return null;
}

/** A single legacy score for the epilogue: Influence plus wealth and character. */
export function legacyScore(run: CampaignRun): number {
  const character =
    run.stats.smart + run.stats.looks + run.stats.happiness + run.stats.fitness - run.stats.sadness;
  return run.resources.influence * 3 + run.resources.coin + run.resources.manpower * 2 + character;
}

export function runFor(story: Story, runs: Readonly<Record<string, CampaignRun>>): CampaignRun {
  return runs[story.character] ?? startRun(story);
}

/** Human label for a resource delta chip, e.g. "+6 Influence". */
export function formatDelta(resource: keyof CampaignResources, amount: number): string {
  const sign = amount > 0 ? '+' : amount < 0 ? '−' : '±';
  const name = resource.charAt(0).toUpperCase() + resource.slice(1);
  return `${sign}${Math.abs(amount)} ${name}`;
}

/** Short "+2 Smart" chip for a stat. */
export function formatStatDelta(key: keyof CampaignStats, amount: number): string {
  const sign = amount > 0 ? '+' : amount < 0 ? '−' : '±';
  return `${sign}${Math.abs(amount)} ${STAT_LABELS[key]}`;
}

// ---------------------------------------------------------------- story tree

export interface TreeEventNode {
  id: string;
  kind: 'event';
  eventId: string;
  /** Chapter index, 0-based. */
  depth: number;
  year: number;
  title: string;
  /** True once the player has seen this card (answered or currently open). */
  reached: boolean;
  current: boolean;
  /** The choice taken here, for a reached node. */
  taken: 'canon' | 'diverge' | null;
  /** Ending attached to the divergence option, if one exists. */
  branchEndingId: string | null;
}

export interface TreeEndingNode {
  id: string;
  kind: 'ending';
  endingId: string;
  eventId: string;
  endingType: StoryEnding['type'];
  title: string;
  depth: number;
  reached: boolean;
  current: boolean;
  canon: boolean;
}

export type TreeNode = TreeEventNode | TreeEndingNode;

export interface TreeEdge {
  from: string;
  to: string;
  kind: 'canon' | 'diverge';
  reached: boolean;
}

/**
 * True when a run carries what an ending asks for. Story endings gate on stats
 * only; the requirement is checked before the choice's own deltas are applied,
 * so the hint the player sees is the rule that is enforced.
 */
export function endingRequirementMet(ending: StoryEnding, run: CampaignRun): boolean {
  const req = ending.requires;
  if (!req?.stats) return true;
  return req.stats.every((want) => run.stats[want.key] >= want.min);
}

/** "Fitness 80+" — the short label used on locked branches and ending cards. */
export function endingRequirementLabel(ending: StoryEnding): string | null {
  const stats = ending.requires?.stats;
  if (!stats?.length) return null;
  return stats.map((want) => `${STAT_LABELS[want.key]} ${want.min}+`).join(' · ');
}

export interface StoryTree {
  nodes: TreeNode[];
  edges: TreeEdge[];
  /** Highest chapter index the player has touched. */
  frontier: number;
}

/**
 * Builds the directed graph the tree screen draws.
 *
 * The spine is canon A -> B -> C. A divergence that carries an ending branches
 * off to an ending node; a divergence without one rejoins the spine, which the
 * scene draws as the same edge with the diverge style. Unreached nodes keep
 * their titles in data but the scene must render only "?" for them.
 */
export function buildTree(story: Story, run: CampaignRun): StoryTree {
  const nodes: TreeNode[] = [];
  const edges: TreeEdge[] = [];
  const reachedCount = run.choices.length;
  const complete = isComplete(story, run);
  const endingId = run.endingId;
  const canonReached = complete && endingId === null;

  const eventNodeId = (eventId: string) => `event:${eventId}`;
  const endingNodeId = (id: string) => `ending:${id}`;

  story.events.forEach((event, i) => {
    const taken = run.choices[i]?.optionId ?? null;
    const diverge = event.options.find((o) => o.id === 'diverge');
    nodes.push({
      id: eventNodeId(event.id),
      kind: 'event',
      eventId: event.id,
      depth: i,
      year: event.year,
      title: event.title,
      reached: i < reachedCount || (!complete && i === run.index),
      current: !complete && i === run.index,
      taken: i < reachedCount ? taken : null,
      branchEndingId: diverge?.ending ?? null,
    });
  });

  const endingNodes: StoryEnding[] = [...story.endings, story.canonEnding];
  for (const ending of endingNodes) {
    const isCanon = ending.type === 'canon';
    const reached = isCanon ? canonReached : endingId === ending.id;
    const sourceEvent = story.events.find((e) => e.id === ending.eventId);
    nodes.push({
      id: endingNodeId(ending.id),
      kind: 'ending',
      endingId: ending.id,
      eventId: ending.eventId,
      endingType: ending.type,
      title: ending.title,
      depth: sourceEvent ? story.events.indexOf(sourceEvent) : story.events.length,
      reached,
      current: false,
      canon: isCanon,
    });
  }

  story.events.forEach((event, i) => {
    const taken = run.choices[i]?.optionId ?? null;
    const next = story.events[i + 1];
    // Canon: spine to the next event, or to the historical close.
    if (next) {
      edges.push({
        from: eventNodeId(event.id),
        to: eventNodeId(next.id),
        kind: 'canon',
        reached: taken === 'canon',
      });
    } else {
      edges.push({
        from: eventNodeId(event.id),
        to: endingNodeId(story.canonEnding.id),
        kind: 'canon',
        reached: taken === 'canon',
      });
    }
    // Divergence: branch to an ending, otherwise rejoin the spine.
    const diverge = event.options.find((o) => o.id === 'diverge');
    if (diverge?.ending) {
      edges.push({
        from: eventNodeId(event.id),
        to: endingNodeId(diverge.ending),
        kind: 'diverge',
        reached: taken === 'diverge',
      });
    } else if (next) {
      edges.push({
        from: eventNodeId(event.id),
        to: eventNodeId(next.id),
        kind: 'diverge',
        reached: taken === 'diverge',
      });
    } else {
      edges.push({
        from: eventNodeId(event.id),
        to: endingNodeId(story.canonEnding.id),
        kind: 'diverge',
        reached: taken === 'diverge',
      });
    }
  });

  return { nodes, edges, frontier: reachedCount };
}

/** Percentage-style bar widths for the stat panel. */
export function statBar(value: number): number {
  return Math.max(0, Math.min(100, value)) / 100;
}
