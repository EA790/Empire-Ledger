/**
 * Campaign run state for Story Mode.
 *
 * A run is a cursor into one authored story plus the resources and choices
 * made so far. It is pure data and pure functions: the scene renders it, tests
 * exercise it, and nothing here touches the DOM, Date or Math.random.
 *
 * Effects come from data (tools/add_story_options.py), never from this file.
 */

import type { Effect } from '../data/effects';
import type { Story, StoryEvent } from '../data/storySchema';

export interface CampaignResources {
  influence: number;
  coin: number;
  manpower: number;
  food: number;
}

export interface CampaignChoice {
  eventId: string;
  optionId: 'canon' | 'diverge';
  label: string;
  outcome: string;
  deltas: Partial<CampaignResources>;
}

export interface CampaignRun {
  storyId: string;
  /** Index of the next unanswered event; equals events.length when finished. */
  index: number;
  resources: CampaignResources;
  choices: CampaignChoice[];
  flags: string[];
}

export const CAMPAIGN_START: Readonly<CampaignResources> = {
  influence: 10,
  coin: 20,
  manpower: 10,
  food: 20,
};

export function startRun(story: Story): CampaignRun {
  return {
    storyId: story.character,
    index: 0,
    resources: { ...CAMPAIGN_START },
    choices: [],
    flags: [],
  };
}

export function currentEvent(story: Story, run: CampaignRun): StoryEvent | null {
  return run.index < story.events.length ? (story.events[run.index] ?? null) : null;
}

export function isComplete(story: Story, run: CampaignRun): boolean {
  return run.index >= story.events.length;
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

/**
 * Applies one option and advances the cursor. Returns a new run: the caller's
 * snapshot is never mutated, which keeps the timeline rendering honest.
 */
export function choose(story: Story, run: CampaignRun, optionId: 'canon' | 'diverge'): CampaignRun {
  const event = currentEvent(story, run);
  if (!event) return run;
  const option = event.options.find((o) => o.id === optionId);
  if (!option) return run;

  const resources = { ...run.resources };
  const flags = [...run.flags];
  for (const effect of option.effects) {
    if (effect.flag && !flags.includes(effect.flag)) flags.push(effect.flag);
    if (effect.resource && typeof effect.amount === 'number') {
      // Resources never go below zero: a bad century should not soft-lock.
      resources[effect.resource] = Math.max(0, resources[effect.resource] + effect.amount);
    }
  }

  return {
    ...run,
    index: run.index + 1,
    resources,
    flags,
    choices: [
      ...run.choices,
      {
        eventId: event.id,
        optionId,
        label: option.label,
        outcome: option.outcome,
        deltas: deltaOf(option.effects),
      },
    ],
  };
}

/** A single legacy score for the epilogue: Influence plus wealth. */
export function legacyScore(run: CampaignRun): number {
  return run.resources.influence * 3 + run.resources.coin + run.resources.manpower * 2;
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
