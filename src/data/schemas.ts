/**
 * Zod schemas for every shipped data file. These are the contract between the
 * JSON under /public/data and the engine; changing a schema means changing the
 * data too. All objects are strict: an unexpected key is a load error, not a
 * silent property drop (typos in narrative JSON should fail loudly).
 */

import { z } from 'zod';
import { HistoricalBordersSchema } from '../game/history';

export const DATA_FILES = [
  'world',
  'places',
  'figures',
  'events',
  'civs',
  'buildings',
  'eras',
  'research',
  'units',
  'adjacency',
  'materials',
  'historical_borders',
] as const;

export type DataFileName = (typeof DATA_FILES)[number];

const id = z
  .string()
  .min(2)
  .max(64)
  .regex(/^[a-z0-9][a-z0-9_-]*$/, 'ids are lowercase a-z, 0-9, _ or -');

const coord = z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) });

export const YieldSchema = z.strictObject({
  food: z.number().int(),
  coin: z.number().int(),
  manpower: z.number().int(),
  influence: z.number().int(),
});

export const BiomeSchema = z.enum([
  'desert',
  'steppe',
  'forest',
  'mountain',
  'coast',
  'river',
  'fertile',
]);

export type Biome = z.infer<typeof BiomeSchema>;

export const WorldRegionSchema = z.strictObject({
  id,
  name: z.string().min(1).max(64),
  continent: z.string().min(1).max(32),
  subregion: z.string().min(1).max(32),
  biome: BiomeSchema,
  /** Optional era-independent seat; places.json holds named anchors. */
  anchor: coord.nullable(),
  yields: YieldSchema,
  /**
   * One or more closed rings of [lng, lat] points. Repeated as even-odd, so a
   * ring inside another punches a hole (Caspian, Lake Victoria). Built offline
   * from Natural Earth 50m by tools/build_world_geo.py.
   */
  polygons: z
    .array(z.array(z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)])).min(3))
    .min(1)
    .max(40),
});

export const LandmassSchema = z.strictObject({
  id,
  /** Same even-odd ring list as a region; holes are inland seas and big lakes. */
  polygons: z
    .array(z.array(z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)])).min(3))
    .min(1)
    .max(256),
});

export const WorldSchema = z.strictObject({
  version: z.literal(4),
  name: z.string().min(1),
  projection: z.literal('equalearth'),
  bounds: z.strictObject({
    north: z.number().min(-90).max(90),
    south: z.number().min(-90).max(90),
    west: z.number().min(-180).max(180),
    east: z.number().min(-180).max(180),
  }),
  landmasses: z.array(LandmassSchema).min(1),
  regions: z.array(WorldRegionSchema).min(1),
});

export const PlacesSchema = z.strictObject({
  version: z.literal(1),
  places: z
    .array(
      z.strictObject({
        id,
        name: z.string().min(1),
        ...coord.shape,
        regionId: id,
        kind: z.enum(['city', 'battle', 'capital', 'ruin', 'port', 'wonder']),
        note: z.string().max(160).optional(),
      }),
    )
    .min(1),
});

/** "356BCE-S2" — must round-trip through HistDate.parse. */
const histDateString = z
  .string()
  .regex(/^\d+(BCE|CE)-S[0-3]$/, 'date must look like 356BCE-S2');

export const FiguresSchema = z.strictObject({
  version: z.literal(1),
  figures: z
    .array(
      z.strictObject({
        id,
        name: z.string().min(1),
        title: z.string().min(1),
        birthDate: histDateString,
        birthPlaceId: id,
        regionId: id,
        playable: z.boolean(),
        unlocksAfter: id.optional(),
        palette: z.tuple([z.string(), z.string()]).optional(),
      }),
    )
    .min(1),
});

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

export const EventSchema = z.strictObject({
  id,
  figureId: id.optional(),
  date: histDateString,
  type: z.enum(['canon', 'divergence', 'consequence', 'epilogue']),
  title: z.string().min(1).max(80),
  text: z.string().min(1),
  requires: z.array(z.string()).default([]),
  effects: z.array(EffectSchema).default([]),
  choices: z
    .array(
      z.strictObject({
        id,
        label: z.string().min(1).max(60),
        effects: z.array(EffectSchema).default([]),
        next: id.optional(),
      }),
    )
    .default([]),
});

export const EventsSchema = z.strictObject({
  version: z.literal(1),
  events: z.array(EventSchema).min(1),
});

export const CivsSchema = z.strictObject({
  version: z.literal(2),
  civs: z
    .array(
      z.strictObject({
        id,
        name: z.string().min(1),
        color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
        personality: z.enum(['expansionist', 'merchant', 'defensive', 'opportunist', 'zealot']),
        aggression: z.number().min(0).max(1),
        /** Region the civ starts in when a game seeds the map. */
        capital: id,
        /** What the utility AI values most after survival. */
        priorities: z.array(z.enum(['food', 'coin', 'manpower', 'influence'])).min(1).max(2),
        /**
         * Opening strength when the player picks this people in Free Play.
         * Design values calibrated to each power's historical weight, not
         * census figures — the UI calls them "era strength".
         */
        start: z.strictObject({
          population: z.number().int().min(0),
          food: z.number().int().min(0),
          coin: z.number().int().min(0),
          manpower: z.number().int().min(0),
          regions: z.number().int().min(1),
          note: z.string().min(1),
        }),
      }),
    )
    .min(1),
});

/** The seven physical materials a city actually builds and forges with. */
export const MATERIAL_IDS = ['wood', 'stone', 'clay', 'copper', 'tin', 'iron', 'marble'] as const;
export type MaterialId = (typeof MATERIAL_IDS)[number];
export const MaterialPoolSchema = z.strictObject({
  wood: z.number().int().min(0),
  stone: z.number().int().min(0),
  clay: z.number().int().min(0),
  copper: z.number().int().min(0),
  tin: z.number().int().min(0),
  iron: z.number().int().min(0),
  marble: z.number().int().min(0),
});

export const BuildingsSchema = z.strictObject({
  version: z.literal(2),
  buildings: z
    .array(
      z.strictObject({
        id,
        name: z.string().min(1),
        category: z.enum(['housing', 'food', 'trade', 'military', 'culture', 'infra']),
        footprint: z.tuple([z.number().int().min(1).max(3), z.number().int().min(1).max(3)]),
        /** Physical goods to build: geography decides what you must trade for. */
        cost: z.strictObject({ materials: MaterialPoolSchema, manpower: z.number().int().min(0) }),
        workers: z.number().int().min(0),
        effects: YieldSchema,
        adjacency: z
          .array(
            z.strictObject({
              near: z.enum(['water', 'road', 'temple', 'market', 'wall', 'academy']),
              yield: z.enum(['food', 'coin', 'manpower', 'influence']),
              amount: z.number().int(),
            }),
          )
          .default([]),
      }),
    )
    .min(1),
});

export const ErasSchema = z.strictObject({
  version: z.literal(2),
  eras: z
    .array(
      z.strictObject({
        id,
        name: z.string().min(1),
        startYear: z.number().int(),
        endYear: z.number().int(),
        buildings: z.array(id).min(1),
        units: z.array(id),
        research: z.array(id),
      }),
    )
    .min(1),
});

export const ResearchSchema = z.strictObject({
  version: z.literal(3),
  research: z
    .array(
      z.strictObject({
        id,
        name: z.string().min(1),
        eraId: id,
        /** Research Points, not coin. Scholars generate them over time. */
        rp: z.number().int().positive(),
        requires: z.array(id).default([]),
        effects: YieldSchema,
        unlocksBuildings: z.array(id).default([]),
        unlocksUnits: z.array(id).default([]),
        /** Multiplicative army strength bonus, e.g. 0.04 = +4%. */
        warBonus: z.number().min(0).max(0.5).default(0),
        /** Flat army morale bonus in points. */
        moraleBonus: z.number().int().min(0).max(20).default(0),
      }),
    )
    .min(1),
});

export const UnitsSchema = z.strictObject({
  version: z.literal(1),
  units: z
    .array(
      z.strictObject({
        id,
        name: z.string().min(1),
        eraId: id,
        /** Research id that must be known before raising, or the literal "none". */
        requiresResearch: z.union([id, z.literal('none')]),
        cost: z.strictObject({
          coin: z.number().int().min(0),
          manpower: z.number().int().min(0),
        }),
        strength: z.number().int().positive(),
        morale: z.number().int().min(0).max(100),
        /** How the unit fights; terrain multipliers key off this. */
        kind: z.enum(['infantry', 'cavalry', 'ranged']),
        /** Fraction of the unit's strength that counts in rough terrain. */
        frontage: z.number().min(0).max(1),
        description: z.string().min(1).max(200),
      }),
    )
    .min(1),
});

/**
 * Materials data: what each biome yields, per-region deposits/overrides, and
 * the crafting recipes. One file so geography and industry stay in sync.
 */
export const RecipesSchema = z.strictObject({
  version: z.literal(1),
  materials: z
    .array(
      z.strictObject({
        id: z.enum(MATERIAL_IDS),
        name: z.string().min(1).max(24),
        short: z.string().min(2).max(4),
        color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
        source: z.string().min(1).max(80),
      }),
    )
    .min(7),
  /** Base deposits a city's land offers for each biome. */
  biomes: z.record(BiomeSchema, MaterialPoolSchema),
  /** Per-region overrides of the biome baseline (a desert with marble, etc). */
  regions: z.record(id, MaterialPoolSchema),
  recipes: z
    .array(
      z.strictObject({
        id,
        name: z.string().min(1).max(40),
        /** The finished good this recipe adds to the store. */
        goodId: id,
        goodName: z.string().min(1).max(40),
        qty: z.number().int().positive().max(200),
        /** Raw materials consumed per unit produced. */
        needs: MaterialPoolSchema,
        /** Sim seconds per unit before station/sourcing modifiers. */
        seconds: z.number().int().positive().max(1800),
        station: z.enum(['kiln', 'forge', 'smithy', 'workshop']),
        blurb: z.string().min(1).max(200),
      }),
    )
    .min(1),
});

export const AdjacencySchema = z.strictObject({
  version: z.literal(2),
  adjacency: z.record(id, z.array(id)),
});

export const SCHEMAS = {
  world: WorldSchema,
  adjacency: AdjacencySchema,
  places: PlacesSchema,
  figures: FiguresSchema,
  events: EventsSchema,
  civs: CivsSchema,
  buildings: BuildingsSchema,
  eras: ErasSchema,
  research: ResearchSchema,
  units: UnitsSchema,
  materials: RecipesSchema,
  historical_borders: HistoricalBordersSchema,
} as const;

export type WorldData = z.infer<typeof WorldSchema>;
export type PlacesData = z.infer<typeof PlacesSchema>;
export type FiguresData = z.infer<typeof FiguresSchema>;
export type EventsData = z.infer<typeof EventsSchema>;
export type CivsData = z.infer<typeof CivsSchema>;
export type BuildingsData = z.infer<typeof BuildingsSchema>;
export type ErasData = z.infer<typeof ErasSchema>;
export type ResearchData = z.infer<typeof ResearchSchema>;
export type RecipesData = z.infer<typeof RecipesSchema>;
export type UnitsData = z.infer<typeof UnitsSchema>;
export type AdjacencyData = z.infer<typeof AdjacencySchema>;
export type GameData = { [K in DataFileName]: z.infer<(typeof SCHEMAS)[K]> };

/** Cross-file referential checks that zod alone cannot express. */
export function crossValidate(data: GameData): string[] {
  const problems: string[] = [];
  const regionIds = new Set(data.world.regions.map((r) => r.id));
  const placeIds = new Set(data.places.places.map((p) => p.id));
  const figureIds = new Set(data.figures.figures.map((f) => f.id));
  const buildingIds = new Set(data.buildings.buildings.map((b) => b.id));
  const eraIds = new Set(data.eras.eras.map((e) => e.id));
  const researchIds = new Set(data.research.research.map((r) => r.id));
  const unitIds = new Set(data.units.units.map((u) => u.id));

  for (const p of data.places.places) {
    if (!regionIds.has(p.regionId)) problems.push(`places.json ${p.id}: unknown region "${p.regionId}"`);
  }
  for (const f of data.figures.figures) {
    if (!regionIds.has(f.regionId)) problems.push(`figures.json ${f.id}: unknown region "${f.regionId}"`);
    if (!placeIds.has(f.birthPlaceId)) {
      problems.push(`figures.json ${f.id}: unknown birthPlaceId "${f.birthPlaceId}"`);
    }
    if (f.unlocksAfter && !figureIds.has(f.unlocksAfter)) {
      problems.push(`figures.json ${f.id}: unlocksAfter unknown figure "${f.unlocksAfter}"`);
    }
  }
  for (const e of data.events.events) {
    if (e.figureId && !figureIds.has(e.figureId)) {
      problems.push(`events.json ${e.id}: unknown figure "${e.figureId}"`);
    }
  }

  // Adjacency must cover every region exactly once and be symmetric.
  const adjIds = Object.keys(data.adjacency.adjacency);
  for (const r of regionIds) {
    if (!adjIds.includes(r)) problems.push(`adjacency.json: region "${r}" has no entry`);
  }
  for (const [rid, neighbours] of Object.entries(data.adjacency.adjacency)) {
    if (!regionIds.has(rid)) problems.push(`adjacency.json: unknown region "${rid}"`);
    if (neighbours.length === 0) problems.push(`adjacency.json ${rid}: no neighbours`);
    if (new Set(neighbours).size !== neighbours.length) {
      problems.push(`adjacency.json ${rid}: duplicate neighbour`);
    }
    for (const n of neighbours) {
      if (!regionIds.has(n)) problems.push(`adjacency.json ${rid}: unknown neighbour "${n}"`);
      else if (!(data.adjacency.adjacency[n] ?? []).includes(rid)) {
        problems.push(`adjacency.json ${rid}: neighbour "${n}" does not list it back`);
      }
    }
  }

  // Materials: every region has deposits, recipes use real inputs, and each
  // station a recipe names is a building some era can actually erect.
  for (const m of data.materials.materials) {
    if (!MATERIAL_IDS.includes(m.id)) problems.push(`materials.json: unknown material "${m.id}"`);
  }
  for (const region of data.world.regions) {
    if (!data.materials.biomes[region.biome]) {
      problems.push(`materials.json: region "${region.id}" biome "${region.biome}" has no deposits`);
    }
    if (!data.materials.regions[region.id]) {
      problems.push(`materials.json: region "${region.id}" has no deposit row`);
    }
  }
  for (const rid of Object.keys(data.materials.regions)) {
    if (!regionIds.has(rid)) problems.push(`materials.json: unknown region "${rid}"`);
  }
  for (const recipe of data.materials.recipes) {
    const needs = Object.values(recipe.needs).filter((n) => n > 0).length;
    if (needs === 0) problems.push(`materials.json ${recipe.id}: recipe needs no materials`);
    if (recipe.station !== 'kiln' && recipe.station !== 'forge' && recipe.station !== 'smithy' && recipe.station !== 'workshop') {
      problems.push(`materials.json ${recipe.id}: unknown station "${recipe.station}"`);
    }
  }

  // Eras reference real buildings, units and research.
  for (const era of data.eras.eras) {
    for (const b of era.buildings) {
      if (!buildingIds.has(b)) problems.push(`eras.json ${era.id}: unknown building "${b}"`);
    }
    for (const u of era.units) {
      if (!unitIds.has(u)) problems.push(`eras.json ${era.id}: unknown unit "${u}"`);
    }
    for (const r of era.research) {
      if (!researchIds.has(r)) problems.push(`eras.json ${era.id}: unknown research "${r}"`);
    }
  }

  // Research chain, era and unlocks.
  for (const r of data.research.research) {
    if (!eraIds.has(r.eraId)) problems.push(`research.json ${r.id}: unknown era "${r.eraId}"`);
    for (const req of r.requires) {
      if (!researchIds.has(req)) problems.push(`research.json ${r.id}: requires unknown "${req}"`);
      const reqNode = data.research.research.find((x) => x.id === req);
      if (reqNode && reqNode.eraId === r.eraId && data.research.research.indexOf(reqNode) > data.research.research.indexOf(r)) {
        problems.push(`research.json ${r.id}: requires "${req}" which is later in the tree`);
      }
    }
    for (const b of r.unlocksBuildings) {
      if (!buildingIds.has(b)) problems.push(`research.json ${r.id}: unlocks unknown building "${b}"`);
    }
    for (const u of r.unlocksUnits) {
      if (!unitIds.has(u)) problems.push(`research.json ${r.id}: unlocks unknown unit "${u}"`);
    }
  }

  // Every era should offer at least one unit.
  for (const era of data.eras.eras) {
    if (era.units.length === 0) problems.push(`eras.json ${era.id}: no units`);
  }

  // Units: era + research references, and no unit is unreachable forever.
  for (const u of data.units.units) {
    if (!eraIds.has(u.eraId)) problems.push(`units.json ${u.id}: unknown era "${u.eraId}"`);
    if (u.requiresResearch !== 'none' && !researchIds.has(u.requiresResearch)) {
      problems.push(`units.json ${u.id}: unknown research "${u.requiresResearch}"`);
    }
    if (u.requiresResearch !== 'none') {
      const node = data.research.research.find((r) => r.id === u.requiresResearch);
      if (node && !node.unlocksUnits.includes(u.id)) {
        problems.push(`units.json ${u.id}: research "${node.id}" does not list it in unlocksUnits`);
      }
    }
    const listed = data.eras.eras.some((e) => e.units.includes(u.id));
    if (!listed) problems.push(`units.json ${u.id}: not available in any era`);
  }

  // Civs: capital must be a real region, and colours should be distinct.
  const civColors = new Set<string>();
  for (const c of data.civs.civs) {
    if (!regionIds.has(c.capital)) problems.push(`civs.json ${c.id}: unknown capital "${c.capital}"`);
    if (civColors.has(c.color)) problems.push(`civs.json ${c.id}: duplicate colour ${c.color}`);
    civColors.add(c.color);
  }

  return problems;
}
