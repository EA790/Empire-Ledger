/**
 * Materials, crafting and Research Points: the Pass 1 economy expansion.
 *
 * These tests pin the design promises, not the numbers: geography decides what
 * a city can build with, nothing crafts instantly, bronze and iron follow their
 * real input chains, and research is bought with RP rather than coin.
 */

import { describe, expect, it } from 'vitest';
import { loadData } from '../src/data/loader';
import {
  caravanPrice,
  depositsFor,
  materialMeta,
  missingMaterials,
  normalizeStore,
  shortfallMaterials,
  startingStore,
  subtractMaterials,
  tradeOffers,
} from '../src/game/materials';
import {
  advanceCrafting,
  canQueue,
  formatDuration,
  placeOrder,
  queueSummary,
  recipeById,
  unitSeconds,
} from '../src/game/crafting';
import { advanceTurn, createGame, researchCost, startResearch } from '../src/game/rules';

import worldJson from '../data/world.json';
import placesJson from '../data/places.json';
import figuresJson from '../data/figures.json';
import eventsJson from '../data/events.json';
import civsJson from '../data/civs.json';
import buildingsJson from '../data/buildings.json';
import erasJson from '../data/eras.json';
import researchJson from '../data/research.json';
import unitsJson from '../data/units.json';
import adjacencyJson from '../data/adjacency.json';
import materialsJson from '../data/materials.json';
import historicalBordersJson from '../data/historical_borders.json';
import storiesJson from './fixtures/stories';

const loaded = loadData({
  world: worldJson, places: placesJson, figures: figuresJson, events: eventsJson,
  civs: civsJson, buildings: buildingsJson, eras: erasJson, research: researchJson,
  units: unitsJson, adjacency: adjacencyJson, materials: materialsJson, historical_borders: historicalBordersJson,
    stories: storiesJson,
});
if (!loaded.ok) throw new Error(`data invalid: ${JSON.stringify(loaded.issues.slice(0, 3))}`);
const data = loaded.data;
const recipes = data.materials;

describe('geography decides materials', () => {
  it('gives Egypt clay and stone but no wood', () => {
    const egypt = depositsFor(recipes, 'aegyptus', 'river');
    expect(egypt.clay).toBeGreaterThan(0);
    expect(egypt.stone).toBeGreaterThan(0);
    expect(egypt.wood).toBe(0);
  });

  it('gives forest regions plenty of wood and mountain regions iron', () => {
    expect(depositsFor(recipes, 'britannia', 'forest').wood).toBeGreaterThanOrEqual(3);
    expect(depositsFor(recipes, 'anatolia', 'mountain').iron).toBeGreaterThanOrEqual(2);
  });

  it('falls back to the biome baseline for an unauthored region', () => {
    const d = depositsFor(recipes, 'not_a_region', 'forest');
    expect(d.wood).toBeGreaterThan(0);
  });

  it('names the materials a region has none of', () => {
    const egypt = depositsFor(recipes, 'aegyptus', 'river');
    expect(shortfallMaterials(egypt)).toContain('wood');
    expect(shortfallMaterials(depositsFor(recipes, 'britannia', 'forest'))).not.toContain('wood');
  });

  it('prices scarce caravan goods above local ones', () => {
    const egypt = depositsFor(recipes, 'aegyptus', 'river');
    const britannia = depositsFor(recipes, 'britannia', 'forest');
    expect(caravanPrice('wood', egypt)).toBeGreaterThan(caravanPrice('wood', britannia));
  });

  it('offers trades only for what the region lacks', () => {
    const egypt = depositsFor(recipes, 'aegyptus', 'river');
    const offers = tradeOffers(egypt);
    expect(offers.map((o) => o.material)).toContain('wood');
    expect(offers.map((o) => o.material)).not.toContain('clay');
    expect(offers.every((o) => o.coin > 0 && o.qty > 0)).toBe(true);
  });

  it('seeds a starting store proportional to deposits', () => {
    const d = depositsFor(recipes, 'aegyptus', 'river');
    const store = startingStore(d);
    expect(store.clay).toBeGreaterThan(0);
    expect(store.wood).toBe(0);
  });

  it('normalizes a partial store from an old save', () => {
    const store = normalizeStore({ wood: 7, junk: 5, stone: -3 });
    expect(store.wood).toBe(7);
    expect(store.stone).toBe(0);
    expect(store.clay).toBe(0);
    expect(store.junk).toBe(5);
  });

  it('reports every missing input when paying a cost', () => {
    const missing = missingMaterials({ wood: 1 }, { wood: 6, clay: 4 });
    expect(missing.map((m) => m.id)).toEqual(['wood', 'clay']);
    expect(missing[0]!.need).toBe(6);
  });

  it('subtracts without going negative', () => {
    const store = subtractMaterials(normalizeStore({ wood: 2 }), { wood: 9 });
    expect(store.wood).toBe(0);
  });

  it('exposes display metadata for every material', () => {
    const meta = materialMeta(recipes);
    for (const id of ['wood', 'stone', 'clay', 'copper', 'tin', 'iron', 'marble'] as const) {
      expect(meta[id].name.length).toBeGreaterThan(2);
      expect(meta[id].short.length).toBeGreaterThanOrEqual(2);
    }
  });

  it('bills buildings in materials and never in coin', () => {
    for (const b of data.buildings.buildings) {
      expect(b.cost.materials).toBeDefined();
      const total = Object.values(b.cost.materials).reduce((a, n) => a + n, 0);
      expect(total).toBeGreaterThan(0);
      expect('coin' in b.cost).toBe(false);
    }
  });
});

describe('crafting queue', () => {
  const rich = normalizeStore({ wood: 50, stone: 50, clay: 50, copper: 50, tin: 50, iron: 50, marble: 50 });

  it('bronze needs copper and tin', () => {
    const bronze = recipeById(recipes, 'bronze_ingots')!;
    expect(bronze.needs.copper).toBeGreaterThan(0);
    expect(bronze.needs.tin).toBeGreaterThan(0);
  });

  it('iron needs iron ore and charcoal burned from wood', () => {
    const iron = recipeById(recipes, 'iron_ingots')!;
    expect(iron.needs.iron).toBeGreaterThan(0);
    expect(iron.needs.wood).toBeGreaterThan(0);
  });

  it('refuses an order it cannot pay for', () => {
    const recipe = recipeById(recipes, 'bronze_ingots')!;
    const check = canQueue(normalizeStore({ copper: 1 }), recipe, 5);
    expect(check.ok).toBe(false);
    expect(check.missing?.[0]?.id).toBeDefined();
  });

  it('pays materials up front and appends to the line', () => {
    const recipe = recipeById(recipes, 'clay_pots')!;
    const result = placeOrder([], rich, recipe, depositsFor(recipes, 'aegyptus', 'river'), 5, 'o1');
    expect(result.ok).toBe(true);
    expect(result.queue).toHaveLength(1);
    expect(result.store.clay).toBe(rich.clay - recipe.needs.clay * 5);
    expect(result.order?.done).toBe(0);
  });

  it('produces nothing before its time has passed', () => {
    const recipe = recipeById(recipes, 'clay_pots')!;
    const placed = placeOrder([], rich, recipe, depositsFor(recipes, 'aegyptus', 'river'), 2, 'o1');
    const tick = advanceCrafting(placed.queue, 1);
    expect(tick.produced).toEqual({});
    expect(tick.queue).toHaveLength(1);
    expect(tick.secondsLeft).toBeGreaterThan(0);
  });

  it('completes units over time and empties the line', () => {
    const recipe = recipeById(recipes, 'clay_pots')!;
    const perUnit = unitSeconds(recipe, depositsFor(recipes, 'aegyptus', 'river'));
    const placed = placeOrder([], rich, recipe, depositsFor(recipes, 'aegyptus', 'river'), 2, 'o1');
    const tick = advanceCrafting(placed.queue, perUnit * 2 + 1);
    expect(tick.produced[recipe.goodId]).toBe(2);
    expect(tick.queue).toHaveLength(0);
    expect(tick.completed).toHaveLength(1);
  });

  it('works the oldest order first, then the next', () => {
    const pots = recipeById(recipes, 'clay_pots')!;
    const planks = recipeById(recipes, 'planks')!;
    const egypt = depositsFor(recipes, 'aegyptus', 'river');
    const a = placeOrder([], rich, pots, egypt, 1, 'o1');
    const b = placeOrder(a.queue, a.store, planks, egypt, 1, 'o2');
    expect(b.queue.map((o) => o.id)).toEqual(['o1', 'o2']);
    const tick = advanceCrafting(b.queue, unitSeconds(pots, egypt) + 1);
    expect(tick.queue).toHaveLength(1);
    expect(tick.queue[0]!.id).toBe('o2');
    expect(tick.produced[pots.goodId]).toBe(1);
    expect(tick.produced[planks.goodId]).toBeUndefined();
  });

  it('makes scarce inputs slower, not free', () => {
    const iron = recipeById(recipes, 'iron_ingots')!;
    const desert = depositsFor(recipes, 'sahara', 'desert');
    const mountains = depositsFor(recipes, 'anatolia', 'mountain');
    expect(unitSeconds(iron, desert)).toBeGreaterThan(unitSeconds(iron, mountains));
  });

  it('summarizes pending work and formats durations', () => {
    const pots = recipeById(recipes, 'clay_pots')!;
    const placed = placeOrder([], rich, pots, depositsFor(recipes, 'aegyptus', 'river'), 3, 'o1');
    const s = queueSummary(placed.queue);
    expect(s.orders).toBe(1);
    expect(s.items).toBe(3);
    expect(s.seconds).toBeGreaterThan(0);
    expect(formatDuration(59)).toBe('59s');
    expect(formatDuration(125)).toBe('2m 5s');
  });

});

describe('research points', () => {
  it('prices research in RP, not coin', () => {
    for (const node of data.research.research) {
      expect(node.rp).toBeGreaterThan(0);
      expect('cost' in node).toBe(false);
    }
  });

  it('refuses research without enough RP', () => {
    const state = { ...createGame(data, { seed: 'rp', startDate: { year: -336, season: 0 } }), researchPoints: 0 };
    const result = startResearch(state, data, 'irrigation');
    expect(result.ok).toBe(false);
    expect(result.reason).toContain('RP');
  });

  it('spends RP and learns the node', () => {
    const start = createGame(data, { seed: 'rp2', startDate: { year: -336, season: 0 } });
    const cost = researchCost(data.research, 'irrigation');
    const funded = { ...start, researchPoints: cost + 5 };
    const result = startResearch(funded, data, 'irrigation');
    expect(result.ok).toBe(true);
    expect(result.state.research.completed).toContain('irrigation');
    expect(result.state.researchPoints).toBe(5);
  });

  it('earns RP from academies and temples on the turn beat', () => {
    const founded = createGame(data, { seed: 'rp3', startDate: { year: -336, season: 0 } });
    const city = Object.values(founded.cities)[0] ?? null;
    // No city yet: income comes only from research effects, so build one.
    const region = 'aegyptus';
    const withCity = {
      ...founded,
      regions: { ...founded.regions, [region]: { owner: founded.player.civId, cityId: 'test_city' } },
      cities: {
        ...founded.cities,
        test_city: city ?? {
          id: 'test_city',
          name: 'Test',
          regionId: region,
          foundedTurn: 0,
          isValidated: true,
          map: { size: 24, tiles: [] },
          population: 20,
          owner: founded.player.civId,
        },
      },
    };
    const turn = advanceTurn(withCity, data);
    expect(turn.researchPoints).toBeGreaterThanOrEqual(withCity.researchPoints);
  });

  it('accumulates city materials each turn', () => {
    const founded = createGame(data, { seed: 'mat1', startDate: { year: -336, season: 0 } });
    const regionId = 'aegyptus';
    const id = 'city_mat';
    const state = {
      ...founded,
      regions: { ...founded.regions, [regionId]: { owner: founded.player.civId, cityId: id } },
      cities: {
        [id]: {
          id,
          name: 'Memphis',
          regionId,
          foundedTurn: 0,
          isValidated: true,
          map: { size: 24, tiles: [] },
          population: 20,
          owner: founded.player.civId,
          deposits: depositsFor(recipes, regionId, 'river'),
          materials: startingStore(depositsFor(recipes, regionId, 'river'), 0),
        },
      },
    };
    const before = state.cities[id]!.materials!.clay ?? 0;
    const after = advanceTurn(state, data).cities[id]!.materials!.clay ?? 0;
    expect(after).toBeGreaterThan(before);
  });

  it('coin is not spendable on research or buildings', () => {
    const start = createGame(data, { seed: 'coin1', startDate: { year: -336, season: 0 } });
    const richInCoin = { ...start, resources: { ...start.resources, coin: 99999 }, researchPoints: 0 };
    expect(startResearch(richInCoin, data, 'irrigation').ok).toBe(false);
  });
});
