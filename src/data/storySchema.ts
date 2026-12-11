/**
 * Authored campaign schema.
 *
 * The story files under /data/stories are static JSON (never fetched at
 * runtime) and are validated here, so a typo in a 94-event timeline fails at
 * boot instead of showing a blank card mid-campaign.
 *
 * Facts live in the JSON; effects are game mechanics layered on top by
 * tools/add_story_options.py and are labelled as such in `mechanics`.
 */

import { z } from 'zod';
import { EffectSchema } from './effects';

const id = z.string().min(2);

/** Five-stat deltas carried by every choice (Free Play's character stats). */
export const StoryStatsSchema = z.strictObject({
  smart: z.number().int().min(-20).max(20),
  looks: z.number().int().min(-20).max(20),
  happiness: z.number().int().min(-20).max(20),
  sadness: z.number().int().min(-20).max(20),
  fitness: z.number().int().min(-20).max(20),
});

export const EndingTypeSchema = z.enum([
  'canon',
  'battle',
  'assassination',
  'old-age',
  'alt-history',
]);

/**
 * What a run must be carrying to earn an ending.
 *
 * Story endings gate on stats, which move with the choices: the fixed talent on
 * a historical profile cannot be a real gate because every player has it. Free
 * Play endings (game/talents.ts) gate on talent and traits, where the player
 * really does choose.
 */
export const EndingRequirementSchema = z.strictObject({
  stats: z
    .array(
      z.strictObject({
        key: z.enum(['smart', 'looks', 'happiness', 'sadness', 'fitness']),
        min: z.number().int().min(0).max(100),
      }),
    )
    .min(1)
    .max(2)
    .optional(),
  /** Reserved for story endings that should require a talent. */
  talent: z.string().min(2).optional(),
  traits: z.array(z.string().min(2)).min(1).max(3).optional(),
});

export type EndingRequirement = z.infer<typeof EndingRequirementSchema>;

export const StoryEndingSchema = z.strictObject({
  id,
  type: EndingTypeSchema,
  title: z.string().min(1).max(80),
  text: z.string().min(1),
  /** The decision this ending grows out of. */
  eventId: id,
  /** Omitted only on the canon close, which is the record itself. */
  requires: EndingRequirementSchema.optional(),
});

export const StoryEventSchema = z.strictObject({
  id,
  year: z.number().int(),
  season: z.number().int().min(0).max(3),
  place: z.strictObject({
    name: z.string().min(1),
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
  }),
  title: z.string().min(1).max(90),
  summary: z.string().min(1),
  why: z.string().min(1),
  choice: z.string().min(1),
  people: z.array(z.string().min(1)).min(1),
  war: z.string().min(1).nullable(),
  source: z.string().url(),
  verified: z.literal(true),
  options: z
    .array(
      z.strictObject({
        id: z.enum(['canon', 'diverge']),
        label: z.string().min(1).max(60),
        outcome: z.string().min(1).max(80),
        effects: z.array(EffectSchema).min(1),
        stats: StoryStatsSchema,
        /** Divergences may end the run here instead of continuing the spine. */
        ending: id.optional(),
      }),
    )
    .length(2),
});

export const StorySchema = z.strictObject({
  codename: z.string().regex(/^[A-Z]{3}$/),
  character: id,
  span: z.strictObject({
    from: z.number().int(),
    to: z.number().int(),
  }),
  note: z.string().min(1),
  mechanics: z.string().min(1),
  endingPolicy: z.string().min(1),
  fateNodes: z.array(id),
  canonEnding: StoryEndingSchema,
  endings: z.array(StoryEndingSchema).min(1),
  sources: z
    .array(
      z.strictObject({
        title: z.string().min(1),
        url: z.string().url(),
        fetched: z.boolean(),
      }),
    )
    .min(1),
  events: z.array(StoryEventSchema).min(1),
});

/** The three (or more) campaigns ship as one bundle. */
export const StoriesSchema = z.strictObject({
  version: z.literal(1),
  stories: z.array(StorySchema).min(1),
});

export type Story = z.infer<typeof StorySchema>;
export type StoryEvent = z.infer<typeof StoryEventSchema>;
export type StoryEnding = z.infer<typeof StoryEndingSchema>;
export type EndingType = z.infer<typeof EndingTypeSchema>;
export type StoryStats = z.infer<typeof StoryStatsSchema>;
export type StoriesData = z.infer<typeof StoriesSchema>;
