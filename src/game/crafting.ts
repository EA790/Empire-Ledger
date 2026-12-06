/**
 * Crafting: queue an order, watch it work, collect the goods.
 *
 * Nothing is instant. Placing an order pays the raw materials up front and the
 * order joins the back of a single production line; only the head order makes
 * progress. Time per unit comes from the recipe's authored `seconds`, adjusted
 * by two understandable ideas rather than hidden maths:
 *
 *  - station: a proper forge/smithy/kiln in the city works faster than a
 *    general workshop;
 *  - supply: if the city cannot produce one of the inputs locally, each missing
 *    input adds a sourcing penalty, because the smith waits on a caravan.
 *
 * Bronze = copper + tin; iron = iron ore + charcoal, and charcoal is burned
 * from wood, so `iron_ingots` needs both iron and wood. That chain is expressed
 * in materials.json, not in code, so designers can retune it.
 */

import type { RecipesData } from '../data/schemas';
import type { CraftOrder, MaterialId, MaterialPool, MaterialStore } from './state';
import { missingMaterials, subtractMaterials } from './materials';

export type Recipe = RecipesData['recipes'][number];

export function recipesFor(recipes: RecipesData, station?: string): Recipe[] {
  return station ? recipes.recipes.filter((r) => r.station === station) : recipes.recipes.slice();
}

export function recipeById(recipes: RecipesData, id: string): Recipe | undefined {
  return recipes.recipes.find((r) => r.id === id);
}

/** Station speed multiplier: specialists beat the general workshop. */
export const STATION_SPEED: Record<string, number> = {
  kiln: 1.15,
  forge: 1.25,
  smithy: 1.1,
  workshop: 1,
};

/** Each input the region cannot produce adds this fraction to the clock. */
export const SOURCING_PENALTY = 0.18;

/**
 * Seconds per unit for a recipe in a given city. Rounded to whole sim seconds
 * so the queue readout and the tests agree exactly.
 */
export function unitSeconds(recipe: Recipe, deposits: Partial<MaterialPool>, stationSpeed = 1): number {
  const inputs = Object.keys(recipe.needs).filter((k) => (recipe.needs[k as MaterialId] ?? 0) > 0) as MaterialId[];
  const missing = inputs.filter((id) => (deposits[id] ?? 0) <= 0).length;
  const speed = stationSpeed * (STATION_SPEED[recipe.station] ?? 1);
  const seconds = (recipe.seconds * (1 + missing * SOURCING_PENALTY)) / Math.max(0.4, speed);
  return Math.max(5, Math.round(seconds));
}

export interface QueueCheck {
  ok: boolean;
  reason?: string;
  missing?: Array<{ id: MaterialId; need: number; have: number }>;
}

export function canQueue(store: MaterialStore, recipe: Recipe, qty: number): QueueCheck {
  if (qty <= 0) return { ok: false, reason: 'Order at least one' };
  if (qty > 200) return { ok: false, reason: 'Keep orders under 200' };
  const need: Partial<Record<string, number>> = {};
  for (const [id, n] of Object.entries(recipe.needs)) need[id] = n * qty;
  const missing = missingMaterials(store, need);
  if (missing.length > 0) {
    const first = missing[0]!;
    return {
      ok: false,
      reason: `Short of ${first.id}: need ${first.need}, have ${first.have}`,
      missing,
    };
  }
  return { ok: true };
}

export interface PlaceOrderResult {
  ok: boolean;
  reason?: string;
  order?: CraftOrder;
  store: MaterialStore;
  queue: CraftOrder[];
}

/** Pay materials now, append the order to the line. Pure: returns new arrays. */
export function placeOrder(
  queue: CraftOrder[],
  store: MaterialStore,
  recipe: Recipe,
  deposits: Partial<MaterialPool>,
  qty: number,
  nextId: string,
): PlaceOrderResult {
  const check = canQueue(store, recipe, qty);
  if (!check.ok) return { ok: false, reason: check.reason, store, queue };

  const spent: Partial<Record<MaterialId, number>> = {};
  for (const [id, n] of Object.entries(recipe.needs)) {
    if (n > 0) spent[id as MaterialId] = n * qty;
  }
  const order: CraftOrder = {
    id: nextId,
    recipeId: recipe.id,
    goodId: recipe.goodId,
    goodName: recipe.goodName,
    qty,
    done: 0,
    remaining: unitSeconds(recipe, deposits),
    perUnit: unitSeconds(recipe, deposits),
    station: recipe.station,
    spent,
  };
  return {
    ok: true,
    order,
    store: subtractMaterials(store, spent),
    queue: [...queue, order],
  };
}

export interface CraftTickResult {
  queue: CraftOrder[];
  /** Finished units this tick: goodId -> count. */
  produced: Record<string, number>;
  /** Names of orders that finished, for a toast. */
  completed: Array<{ goodName: string; qty: number }>;
  /** Seconds of work left across the whole line, for the HUD. */
  secondsLeft: number;
}

/**
 * Advance the line by `dtSec` seconds. Only the head order works; a finished
 * order pops and the next one starts with its full per-unit time.
 */
export function advanceCrafting(queue: CraftOrder[], dtSec: number): CraftTickResult {
  const produced: Record<string, number> = {};
  const completed: Array<{ goodName: string; qty: number }> = [];
  let remainingDt = Math.max(0, dtSec);
  const work = queue.map((o) => ({ ...o, spent: { ...o.spent } }));

  while (remainingDt > 0 && work.length > 0) {
    const head = work[0]!;
    if (head.remaining > remainingDt) {
      head.remaining -= remainingDt;
      remainingDt = 0;
      break;
    }
    remainingDt -= head.remaining;
    head.done += 1;
    head.remaining = head.perUnit;
    if (head.done >= head.qty) {
      produced[head.goodId] = (produced[head.goodId] ?? 0) + head.qty;
      completed.push({ goodName: head.goodName, qty: head.qty });
      work.shift();
    }
  }

  let secondsLeft = 0;
  for (const o of work) secondsLeft += o.remaining + Math.max(0, o.qty - o.done - 1) * o.perUnit;

  return { queue: work, produced, completed, secondsLeft };
}

/** Total time remaining, formatted for the queue card. */
export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const rem = s % 60;
  if (m < 60) return rem > 0 ? `${m}m ${rem}s` : `${m}m`;
  const h = Math.floor(m / 60);
  return `${h}h ${m % 60}m`;
}

/** 0..1 progress of the head order, counting finished units. */
export function orderProgress(order: CraftOrder): number {
  const perUnit = Math.max(1, order.perUnit);
  const inFlight = order.remaining > 0 ? 1 - order.remaining / perUnit : 0;
  return Math.min(1, (order.done + inFlight) / Math.max(1, order.qty));
}

/** Queue summary for the HUD chip: items waiting + time for all of it. */
export function queueSummary(queue: CraftOrder[]): { orders: number; items: number; seconds: number } {
  let items = 0;
  let seconds = 0;
  for (const o of queue) {
    items += Math.max(0, o.qty - o.done);
    seconds += o.remaining + Math.max(0, o.qty - o.done - 1) * o.perUnit;
  }
  return { orders: queue.length, items, seconds };
}

/**
 * What a station can make. A workshop (the general trade building) can run any
 * recipe; a dedicated kiln/forge/smithy only its own. Kept as a data-driven
 * predicate so the tray and the sim agree.
 */
export function stationCanRun(station: string, recipeStation: string): boolean {
  return station === 'workshop' || station === recipeStation;
}

export function affordLine(store: MaterialStore, recipe: Recipe): string {
  const missing = missingMaterials(
    store,
    Object.fromEntries(Object.entries(recipe.needs).map(([k, v]) => [k, v])),
  );
  if (missing.length === 0) return 'ready';
  return missing.map((m) => `${m.id} ${m.have}/${m.need}`).join(' · ');
}
