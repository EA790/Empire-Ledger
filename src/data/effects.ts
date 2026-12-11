/**
 * Effect contract shared by the generic event feed and the authored campaigns.
 *
 * It lives in its own module so both schemas can import it without a cycle.
 */

import { z } from 'zod';

export const FlagName = z
  .string()
  .regex(/^[a-z0-9]+:[a-z0-9_-]+$/, 'flags are namespaced like timeline:alexander-lives');

export const EffectSchema = z.strictObject({
  flag: FlagName.optional(),
  resource: z.enum(['food', 'coin', 'manpower', 'influence']).optional(),
  amount: z.number().int().optional(),
  /** Divergence-cost: what the player gives up by leaving the canon. */
  cost: z.enum(['none', 'treasury', 'stability', 'prestige', 'morale']).optional(),
});

export type Effect = z.infer<typeof EffectSchema>;
