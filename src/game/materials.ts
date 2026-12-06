/**
 * Materials: what the land yields, what the city has, and what anything costs.
 *
 * The design rule is geography-first. A city's deposits come from its region's
 * authored row in materials.json (falling back to the biome baseline), so
 * Aegyptus has clay and stone but almost no wood, while Britannia is drowning
 * in timber and tin. Building and roads bill the stockpile in these materials,
 * never in coin — coin is only for caravans, bribes and donations.
 *
 * Everything here is pure and JSON-shaped so saves stay plain objects.
 */

import type { RecipesData } from '../data/schemas';
import { MATERIAL_IDS, emptyMaterials, type MaterialId, type MaterialPool, type MaterialStore } from './state';

export const MATERIAL_ORDER: readonly MaterialId[] = MATERIAL_IDS;

/** Display name + tint per material, resolved from data with a safe default. */
export interface MaterialMeta {
  id: MaterialId;
  name: string;
  short: string;
  color: string;
}

const FALLBACK: Record<MaterialId, MaterialMeta> = {
  wood: { id: 'wood', name: 'Wood', short: 'WOD', color: '#8a6a44' },
  stone: { id: 'stone', name: 'Stone', short: 'STN', color: '#9a9a92' },
  clay: { id: 'clay', name: 'Clay', short: 'CLY', color: '#b5713f' },
  copper: { id: 'copper', name: 'Copper', short: 'CPR', color: '#c07a3a' },
  tin: { id: 'tin', name: 'Tin', short: 'TIN', color: '#a8b0b8' },
  iron: { id: 'iron', name: 'Iron', short: 'IRN', color: '#7c7f86' },
  marble: { id: 'marble', name: 'Marble', short: 'MRB', color: '#e4ddd0' },
};

export function materialMeta(recipes: RecipesData | undefined): Record<MaterialId, MaterialMeta> {
  const out = { ...FALLBACK };
  if (!recipes) return out;
  for (const m of recipes.materials) {
    if (m.id in out) out[m.id] = { id: m.id, name: m.name, short: m.short, color: m.color };
  }
  return out;
}

/**
 * Deposits for one city. Authored region rows win outright (they are the
 * historical read: Egypt trades for timber), otherwise the biome baseline
 * applies. Numbers are per-turn yield into the city stockpile.
 */
export function depositsFor(
  recipes: RecipesData,
  regionId: string,
  biome: string,
): MaterialPool {
  const fromRegion = recipes.regions[regionId];
  const fromBiome = recipes.biomes[biome as keyof RecipesData['biomes']];
  const base = fromRegion ?? fromBiome;
  const out = emptyMaterials();
  if (!base) return out;
  for (const id of MATERIAL_ORDER) out[id] = base[id] ?? 0;
  return out;
}

/** Materials a city is short of, in display order. Empty means self-sufficient. */
export function shortfallMaterials(deposits: Partial<MaterialPool>): MaterialId[] {
  return MATERIAL_ORDER.filter((id) => (deposits[id] ?? 0) <= 0 && id !== 'marble').slice(0, 3);
}

/**
 * A region's trade character, e.g. "Clay · Stone · Marble — imports wood".
 * Used on the HUD and the city tray so geography is legible, not hidden.
 */
export function geographySummary(deposits: Partial<MaterialPool>): { exports: MaterialId[]; imports: MaterialId[] } {
  return {
    exports: MATERIAL_ORDER.filter((id) => (deposits[id] ?? 0) >= 3),
    imports: MATERIAL_ORDER.filter((id) => (deposits[id] ?? 0) <= 0),
  };
}

/** A fresh store seeded with a city's starting stock. */
export function startingStore(deposits: Partial<MaterialPool>, multiplier = 4): MaterialStore {
  const store: MaterialStore = { ...emptyMaterials() };
  for (const id of MATERIAL_ORDER) store[id] = Math.round((deposits[id] ?? 0) * multiplier);
  return store;
}

/** Coerce anything loaded from a save into a complete store. */
export function normalizeStore(raw: unknown): MaterialStore {
  const store: MaterialStore = { ...emptyMaterials() };
  if (raw && typeof raw === 'object') {
    for (const [id, n] of Object.entries(raw as Record<string, unknown>)) {
      if (typeof n === 'number' && Number.isFinite(n) && n > 0) store[id] = n;
    }
  }
  return store;
}

export function totalOf(pool: Partial<Record<string, number>>): number {
  let n = 0;
  for (const value of Object.values(pool)) if (typeof value === 'number') n += value;
  return n;
}

export function addMaterials(store: MaterialStore, add: Partial<Record<string, number>>): MaterialStore {
  const next: MaterialStore = { ...store };
  for (const [id, n] of Object.entries(add)) {
    if (typeof n === 'number' && n !== 0) next[id] = (next[id] ?? 0) + n;
  }
  return next;
}

export function subtractMaterials(store: MaterialStore, cost: Partial<Record<string, number>>): MaterialStore {
  const next: MaterialStore = { ...store };
  for (const [id, n] of Object.entries(cost)) {
    if (typeof n === 'number' && n !== 0) next[id] = Math.max(0, (next[id] ?? 0) - n);
  }
  return next;
}

export function missingMaterials(
  store: Partial<Record<string, number>>,
  cost: Partial<Record<string, number>>,
): Array<{ id: MaterialId; need: number; have: number }> {
  const out: Array<{ id: MaterialId; need: number; have: number }> = [];
  for (const id of MATERIAL_ORDER) {
    const need = cost[id] ?? 0;
    if (need <= 0) continue;
    const have = store[id] ?? 0;
    if (have < need) out.push({ id, need, have });
  }
  return out;
}

export function canAffordMaterials(
  store: Partial<Record<string, number>>,
  cost: Partial<Record<string, number>>,
): boolean {
  return missingMaterials(store, cost).length === 0;
}

/** "6 wood · 4 clay" — compact cost text for palette cards and sheets. */
export function formatMaterialCost(cost: Partial<Record<string, number>>, meta?: Record<MaterialId, MaterialMeta>): string {
  const parts: string[] = [];
  for (const id of MATERIAL_ORDER) {
    const n = cost[id] ?? 0;
    if (n <= 0) continue;
    parts.push(`${n} ${meta ? meta[id].name.toLowerCase() : id}`);
  }
  return parts.join(' · ') || 'free';
}

/** Short label form for tight spaces: "6W 4C". */
export function shortMaterialCost(cost: Partial<Record<string, number>>): string {
  const letters: Record<string, string> = { wood: 'W', stone: 'S', clay: 'C', copper: 'Cu', tin: 'T', iron: 'I', marble: 'M' };
  const parts: string[] = [];
  for (const id of MATERIAL_ORDER) {
    const n = cost[id] ?? 0;
    if (n > 0) parts.push(`${n}${letters[id] ?? id[0]}`);
  }
  return parts.join(' ') || '—';
}

/**
 * Caravan price for a missing material. Scarcity is priced in: a material the
 * region cannot produce at all costs more than one it merely lacks locally.
 * Coin buys imports; it never builds.
 */
const CARAVAN_BASE: Record<string, number> = {
  wood: 5,
  stone: 4,
  clay: 3,
  copper: 7,
  tin: 11,
  iron: 8,
  marble: 10,
};

export function caravanPrice(material: MaterialId, deposits: Partial<MaterialPool>, qty = 1): number {
  const scarce = (deposits[material] ?? 0) <= 0;
  const unit = (CARAVAN_BASE[material] ?? 6) * (scarce ? 1.6 : 1);
  return Math.max(1, Math.round(unit * qty));
}

/** Caravans bring a whole lot; buying one unit at a time is not a trade. */
export const CARAVAN_LOT = 10;

export interface TradeOffer {
  material: MaterialId;
  qty: number;
  coin: number;
}

/** Offers for the materials this city is actually short of. */
export function tradeOffers(deposits: Partial<MaterialPool>, lot = CARAVAN_LOT): TradeOffer[] {
  return MATERIAL_ORDER.filter((id) => (deposits[id] ?? 0) < 2).map((material) => ({
    material,
    qty: lot,
    coin: caravanPrice(material, deposits, lot),
  }));
}

/**
 * Build cost can be paid partly from the stockpile and partly in coin through
 * the caravan, but the sim's own placement path insists on real materials.
 * This helper exists so the UI can explain the gap honestly.
 */
export function materialGapText(
  store: Partial<Record<string, number>>,
  cost: Partial<Record<string, number>>,
  meta: Record<MaterialId, MaterialMeta>,
): string | null {
  const missing = missingMaterials(store, cost);
  if (missing.length === 0) return null;
  return missing.map((m) => `${meta[m.id].name} ${m.have}/${m.need}`).join(' · ');
}
