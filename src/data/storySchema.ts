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
  fateNodes: z.array(id),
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
export type StoriesData = z.infer<typeof StoriesSchema>;
