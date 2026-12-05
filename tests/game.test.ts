import { describe, expect, it } from 'vitest';
import { loadData } from '../src/data/loader';
import { WorldModel } from '../src/world/worldModel';
import {
  advanceTurn,
  canAfford,
  createGame,
  deserialize,
  foundCity,
  recomputeIncome,
  serialize,
  STARTING_RESOURCES,
} from '../src/game/rules';
import { FOUNDING_COST, type GameState } from '../src/game/state';
import { Rng } from '../src/core/rng';
import { format, parse } from '../src/core/histDate';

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

const loaded = loadData({
  world: worldJson, places: placesJson, figures: figuresJson, events: eventsJson,
  civs: civsJson, buildings: buildingsJson, eras: erasJson, research: researchJson,
  units: unitsJson, adjacency: adjacencyJson,
});
if (!loaded.ok) throw new Error('data invalid');
const { world, places } = loaded.data;
const model = new WorldModel(world, places);

function newGame(seed = 'test-seed'): GameState {
  return createGame(world, { seed, startDate: { year: -336, season: 0 } });
}

describe('Game creation', () => {
  it('starts with all regions unclaimed and the authored pool', () => {
    const s = newGame();
    expect(Object.keys(s.regions)).toHaveLength(44);
    expect(Object.values(s.regions).every((r) => r.owner === null)).toBe(true);
    expect(s.resources).toEqual(STARTING_RESOURCES);
    expect(s.income).toEqual({ food: 0, coin: 0, manpower: 0, influence: 0 });
    expect(s.date).toEqual({ year: -336, season: 0 });
    expect(s.turn).toBe(0);
  });

  it('serializes to plain JSON with no undefined or class instances', () => {
    const json = serialize(newGame());
    expect(json).toContain('"version":4');
    const back = deserialize(json);
    expect(back).toEqual(newGame());
  });
});

describe('Founding a city', () => {
  it('claims a region, adds a pin, and charges the cost', () => {
    const s = newGame();
    const before = s.resources;
    const res = foundCity(s, world, places, 'macedonia');
    expect(res.ok).toBe(true);
    expect(res.state.regions['macedonia']?.owner).toBe('player');
    const cityId = res.state.regions['macedonia']?.cityId;
    expect(cityId).toBeTruthy();
    expect(res.state.cities[cityId!]?.name).toBe('Pella');
    expect(res.state.resources.coin).toBe(before.coin - FOUNDING_COST.coin);
    expect(res.state.resources.food).toBe(before.food - FOUNDING_COST.food);
  });

  it('recomputes income from the new region immediately', () => {
    const res = foundCity(newGame(), world, places, 'macedonia');
    expect(res.state.income).toEqual(world.regions.find((r) => r.id === 'macedonia')!.yields);
  });

  it('refuses a second founding in the same region', () => {
    const first = foundCity(newGame(), world, places, 'macedonia');
    const second = foundCity(first.state, world, places, 'macedonia');
    expect(second.ok).toBe(false);
    expect(second.reason).toMatch(/already/i);
  });

  it('refuses when the player cannot pay', () => {
    const broke = { ...newGame(), resources: { food: 0, coin: 0, manpower: 0, influence: 0 } };
    const res = foundCity(broke, world, places, 'macedonia');
    expect(res.ok).toBe(false);
    expect(res.reason).toMatch(/not enough/i);
  });

  it('refuses unknown regions', () => {
    const res = foundCity(newGame(), world, places, 'atlantis');
    expect(res.ok).toBe(false);
  });

  it('is deterministic for the same seed', () => {
    const a = foundCity(newGame('abc'), world, places, 'gaul');
    const b = foundCity(newGame('abc'), world, places, 'gaul');
    expect(a.state.regions['gaul']?.cityId).toBe(b.state.regions['gaul']?.cityId);
  });

  it('city ids are not reused across seeds', () => {
    const a = foundCity(newGame('one'), world, places, 'gaul');
    const b = foundCity(newGame('two'), world, places, 'gaul');
    expect(a.state.regions['gaul']?.cityId).not.toBe(b.state.regions['gaul']?.cityId);
  });
});

describe('Turns and income', () => {
  it('advances one season per turn', () => {
    let s = newGame();
    s = advanceTurn(s, world);
    expect(s.date).toEqual({ year: -336, season: 1 });
    expect(s.turn).toBe(1);
    s = advanceTurn(s, world);
    expect(format(s.date)).toBe('336 BCE · Autumn');
  });

  it('crosses the BCE/CE boundary without a year zero', () => {
    let s: GameState = { ...newGame(), date: { year: -1, season: 2 } };
    s = advanceTurn(s, world);
    expect(s.date).toEqual({ year: -1, season: 3 });
    s = advanceTurn(s, world);
    expect(s.date).toEqual({ year: 1, season: 0 });
    expect(format(s.date)).toBe('1 CE · Spring');
  });

  it('accrues income every turn from owned regions', () => {
    const founded = foundCity(newGame(), world, places, 'macedonia');
    const yields = founded.state.income;
    const s1 = advanceTurn(founded.state, world);
    expect(s1.resources.food).toBe(founded.state.resources.food + yields.food);
    expect(s1.resources.coin).toBe(founded.state.resources.coin + yields.coin);
    const s2 = advanceTurn(s1, world);
    expect(s2.resources.food).toBe(founded.state.resources.food + yields.food * 2);
  });

  it('sums income across multiple owned regions', () => {
    let s = foundCity(newGame(), world, places, 'macedonia').state;
    s = foundCity(s, world, places, 'gaul').state;
    const m = world.regions.find((r) => r.id === 'macedonia')!.yields;
    const g = world.regions.find((r) => r.id === 'gaul')!.yields;
    expect(s.income.food).toBe(m.food + g.food);
    expect(s.income.influence).toBe(m.influence + g.influence);
  });

  it('is deterministic across a long run', () => {
    function run(): string {
      let s = foundCity(newGame('long'), world, places, 'macedonia').state;
      for (let i = 0; i < 50; i++) s = advanceTurn(s, world);
      return serialize(s);
    }
    expect(run()).toBe(run());
  });

  it('round-trips through JSON mid-run and continues identically', () => {
    let s = foundCity(newGame('round'), world, places, 'gaul').state;
    for (let i = 0; i < 5; i++) s = advanceTurn(s, world);
    const restored = deserialize(serialize(s));
    expect(restored).toEqual(s);
    expect(advanceTurn(restored, world)).toEqual(advanceTurn(s, world));
  });

  it('keeps RNG state in the save and resumes identically', () => {
    const a = newGame('rng-keep');
    const ra = Rng.fromState(a.rng);
    const b = deserialize(serialize(a));
    const rb = Rng.fromState(b.rng);
    expect(Array.from({ length: 10 }, () => ra.next())).toEqual(
      Array.from({ length: 10 }, () => rb.next()),
    );
  });
});

describe('Guards', () => {
  it('canAfford compares every resource', () => {
    expect(canAfford(STARTING_RESOURCES, FOUNDING_COST)).toBe(true);
    expect(canAfford({ ...STARTING_RESOURCES, manpower: 0 }, FOUNDING_COST)).toBe(false);
  });

  it('recomputeIncome ignores unowned regions', () => {
    const s = newGame();
    const withForeign = {
      ...s,
      regions: { ...s.regions, gaul: { owner: 'rome', cityId: null } },
    };
    expect(recomputeIncome(withForeign, world).income.coin).toBe(0);
  });

  it('founding cost is honest about being paid from a pool', () => {
    const s = foundCity(newGame(), world, places, 'italia').state;
    expect(s.resources.coin).toBe(STARTING_RESOURCES.coin - FOUNDING_COST.coin);
  });

  it('dates used by the map parse back from their formatted form', () => {
    const s = advanceTurn(newGame(), world);
    expect(parse(format(s.date))).toEqual(s.date);
  });

  it('model anchors exist for every founded city name', () => {
    const res = foundCity(newGame(), world, places, 'aegyptus');
    const id = res.state.regions['aegyptus']?.cityId ?? '';
    const city = res.state.cities[id];
    expect(city).toBeDefined();
    expect(model.placesByRegion.get('aegyptus')?.length).toBeGreaterThan(0);
  });
});
