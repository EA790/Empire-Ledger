/**
 * Fixed Story Mode identities.
 *
 * A historical life is not a character sheet: you do not rename Alexander or
 * reroll his talents. Each campaign starts from the figure's authored baseline,
 * and the choices inside the life move the five stats from there. The
 * signature talents/traits below are lore for the figure card, not selectable
 * options — the selectable sheet is Free Play only (game/talents.ts).
 */

import type { CampaignStats } from './campaign';

export interface StoryProfile {
  character: string;
  stats: CampaignStats;
  /** Talent id from game/talents.ts, read-only flavour. */
  talent: string;
  /** Trait ids, read-only flavour. */
  traits: string[];
  /** One line under the name. */
  epithet: string;
}

export const STORY_PROFILES: Readonly<Record<string, StoryProfile>> = {
  alexander: {
    character: 'alexander',
    stats: { smart: 78, looks: 84, happiness: 62, sadness: 20, fitness: 92 },
    talent: 'born-leader',
    traits: ['brave', 'ambitious', 'reckless'],
    epithet: 'Tutored by Aristotle, crowned at twenty, dead at thirty-two.',
  },
  napoleon: {
    character: 'napoleon',
    stats: { smart: 94, looks: 48, happiness: 48, sadness: 32, fitness: 70 },
    talent: 'genius',
    traits: ['ambitious', 'proud', 'disciplined'],
    epithet: 'An artillery officer who made himself emperor of Europe.',
  },
  muhammad_ali: {
    character: 'muhammad_ali',
    stats: { smart: 82, looks: 56, happiness: 44, sadness: 38, fitness: 74 },
    talent: 'merchant',
    traits: ['ruthless', 'patient', 'pragmatic'],
    epithet: 'A tobacco trader from Kavala who founded a dynasty in Egypt.',
  },
};

export function storyProfile(character: string): StoryProfile | null {
  return STORY_PROFILES[character] ?? null;
}
