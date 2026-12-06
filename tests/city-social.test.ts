import { describe, it, expect } from 'vitest';
import { CITY_SIZE, generateCityMap, tileAt, type CityMap } from '../src/game/cityMap';
import { countZones, paintZone, canZone, zoneCoverage, zoningImbalance, clearZone } from '../src/game/zones';
import { societyView, groupAt, giveSupplies, ignoreProblem, armyView, distributePay } from '../src/game/society';

/** A hand-built map so tests never depend on the RNG's terrain layout. */
function blankMap(): CityMap {
  const map = generateCityMap('test', 'grass');
  for (const t of map.tiles) {
    t.terrain = 'grass';
    t.buildingId = null;
    t.road = false;
    t.zone = null;
  }
  return map;
}

describe('zones', () => {
  it('starts empty and counts painted tiles', () => {
    const map = blankMap();
    expect(countZones(map).residential).toBe(0);
    expect(paintZone(map, 3, 3, 'residential')).toBe(true);
    expect(paintZone(map, 4, 3, 'residential')).toBe(true);
    expect(countZones(map).residential).toBe(2);
  });

  it('refuses water, buildings and duplicates', () => {
    const map = blankMap();
    map.tiles[0]!.terrain = 'water';
    expect(canZone(map, 0, 0, 'industrial').ok).toBe(false);

    map.tiles[1]!.buildingId = 'house';
    expect(canZone(map, 1, 0, 'industrial').ok).toBe(false);

    paintZone(map, 2, 0, 'commercial');
    const again = canZone(map, 2, 0, 'commercial');
    expect(again.ok).toBe(false);
    expect(again.reason).toMatch(/Already/);
  });

  it('changing a zone replaces the old one', () => {
    const map = blankMap();
    paintZone(map, 5, 5, 'residential');
    paintZone(map, 5, 5, 'commercial');
    expect(tileAt(map, 5, 5)!.zone).toBe('commercial');
    expect(countZones(map).residential).toBe(0);
    expect(countZones(map).commercial).toBe(1);
  });

  it('clearZone removes it', () => {
    const map = blankMap();
    paintZone(map, 6, 6, 'industrial');
    expect(clearZone(map, 6, 6)).toBe(true);
    expect(tileAt(map, 6, 6)!.zone).toBeNull();
  });

  it('coverage is a fraction of land, never above 1', () => {
    const map = blankMap();
    for (let x = 0; x < CITY_SIZE; x++) paintZone(map, x, 0, 'residential');
    const cov = zoneCoverage(map);
    expect(cov.residential).toBeGreaterThan(0);
    expect(cov.residential).toBeLessThanOrEqual(1);
  });

  it('a one-zone city reads as imbalanced, a mixed one does not', () => {
    const lopsided = blankMap();
    for (let x = 0; x < 12; x++) paintZone(lopsided, x, 2, 'industrial');
    expect(zoningImbalance(lopsided)).toBeGreaterThan(0.4);

    const mixed = blankMap();
    for (let x = 0; x < 4; x++) {
      paintZone(mixed, x, 2, 'residential');
      paintZone(mixed, x + 4, 2, 'commercial');
      paintZone(mixed, x + 8, 2, 'industrial');
    }
    expect(zoningImbalance(mixed)).toBeLessThan(0.15);
  });
});

describe('people', () => {
  it('reports no districts until housing is zoned', () => {
    const view = societyView(blankMap(), { population: 10, baseHappiness: 60 });
    expect(view.groups).toHaveLength(0);
    expect(view.capacity).toBe(0);
  });

  it('creates one district per residential cluster with a real problem', () => {
    const map = blankMap();
    for (let x = 0; x < 6; x++) paintZone(map, x, 3, 'residential');
    for (let x = 12; x < 18; x++) paintZone(map, x, 8, 'residential');
    const view = societyView(map, { population: 40, baseHappiness: 60, seed: 3 });
    expect(view.groups.length).toBe(2);
    expect(view.capacity).toBe(48);
    for (const g of view.groups) {
      expect(g.households).toBeGreaterThan(0);
      expect(g.problem.title.length).toBeGreaterThan(0);
    }
  });

  it('finds a district by tapped tile', () => {
    const map = blankMap();
    for (let x = 0; x < 6; x++) paintZone(map, x, 3, 'residential');
    const view = societyView(map, { population: 24, baseHappiness: 60 });
    expect(groupAt(view, 2, 3)).not.toBeNull();
    expect(groupAt(view, 20, 20)).toBeNull();
  });

  it('giving supplies costs resources and is refused when poor', () => {
    const map = blankMap();
    for (let x = 0; x < 6; x++) paintZone(map, x, 3, 'residential');
    const view = societyView(map, { population: 24, baseHappiness: 50, seed: 1 });
    const group = view.groups[0]!;

    const poor = giveSupplies(group, { resources: { coin: 0, food: 0, manpower: 0, influence: 0 } });
    expect(poor.ok).toBe(false);

    const rich = giveSupplies(group, {
      resources: { coin: 500, food: 500, manpower: 0, influence: 0 },
    });
    expect(rich.ok).toBe(true);
    expect(rich.happiness).toBeGreaterThan(0);
    expect(rich.spend.coin).toBeGreaterThanOrEqual(0);
  });

  it('ignoring raises unrest', () => {
    const map = blankMap();
    for (let x = 0; x < 6; x++) paintZone(map, x, 3, 'residential');
    const group = societyView(map, { population: 24, baseHappiness: 50, seed: 2 }).groups[0]!;
    const r = ignoreProblem(group);
    expect(r.unrest).toBeGreaterThan(0);
    expect(r.happiness).toBeLessThanOrEqual(0);
  });

  it('industrial zones lower mood and raise unrest versus pure housing', () => {
    const clean = blankMap();
    for (let x = 0; x < 8; x++) paintZone(clean, x, 3, 'residential');
    const dirty = blankMap();
    for (let x = 0; x < 8; x++) paintZone(dirty, x, 3, 'residential');
    for (let x = 0; x < 8; x++) paintZone(dirty, x, 9, 'industrial');

    const a = societyView(clean, { population: 32, baseHappiness: 60 });
    const b = societyView(dirty, { population: 32, baseHappiness: 60 });
    expect(b.unrest).toBeGreaterThan(a.unrest);
  });
});

describe('army', () => {
  it('a city without barracks has no garrison', () => {
    const a = armyView(blankMap(), {});
    expect(a.garrison).toBe(0);
  });

  it('barracks raise troops and unlock the roster', () => {
    const map = blankMap();
    map.tiles[10]!.buildingId = 'barracks';
    const a = armyView(map, { morale: 70, supply: 80 });
    expect(a.garrison).toBeGreaterThan(0);
    expect(a.commanders.map((c) => c.id)).toContain('ptolemy');
    expect(a.commanders.map((c) => c.id)).toContain('hephaestion');
  });

  it('pay costs coin and lifts morale; refused without coin', () => {
    const map = blankMap();
    map.tiles[10]!.buildingId = 'barracks';
    const a = armyView(map, { morale: 35, supply: 40 });

    const broke = distributePay(a, { resources: { coin: 0, food: 0, manpower: 0, influence: 0 } });
    expect(broke.ok).toBe(false);

    const paid = distributePay(a, {
      resources: { coin: 999, food: 0, manpower: 0, influence: 0 },
    });
    expect(paid.ok).toBe(true);
    expect(paid.morale).toBeGreaterThan(0);
    expect(paid.spend).toBe(a.payCost);
  });
});
