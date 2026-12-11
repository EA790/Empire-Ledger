/**
 * The five character stats and how they look.
 *
 * The labels live in `campaign.ts` next to the run shape; the colours live here
 * so the story strip, the character sheet and any future stat readout agree.
 * Each is a muted tint of the game's palette rather than a saturated UI colour,
 * because these chips sit on dark navy for a long time.
 */

import type { CampaignStats } from './campaign';

export const STAT_KEYS = ['smart', 'looks', 'happiness', 'sadness', 'fitness'] as const;

export type StatKey = (typeof STAT_KEYS)[number];

export const STAT_TINT: Record<StatKey, string> = {
  smart: '#9BB8E0',
  looks: '#D9B9A0',
  happiness: '#7FBF8A',
  sadness: '#C98C86',
  fitness: '#C7B27A',
};

/** Colour for a stat, with a parchment fallback for an unknown key. */
export function statColor(key: string, fallback = '#E2DBCC'): string {
  return STAT_TINT[key as StatKey] ?? fallback;
}

/** Clamp a stat into the 0..100 band the bars and chips assume. */
export function clampStat(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

/**
 * The dominant non-negative stat, used by Free Play ending selection and the
 * sheet's one-line summary. Ties resolve in declaration order so the result is
 * stable across runs.
 */
export function strongestStat(stats: CampaignStats): StatKey {
  let best: StatKey = 'smart';
  for (const key of STAT_KEYS) if (stats[key] > stats[best]) best = key;
  return best;
}
