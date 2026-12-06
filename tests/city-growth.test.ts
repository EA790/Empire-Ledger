import { describe, it, expect } from 'vitest';
import { CITY_SIZE, generateCityMap, type CityMap } from '../src/game/cityMap';
import {
  advanceGrowth,
  computeDemand,
  houseCapacity,
  stampBuilding,
  clearBuilding,
  anchorOf,
} from '../src/game/growth';
import {
  LAND_BASE,
  landValueAt,
  landValueBreakdown,
  landValueMap,
  levelMultiplier,
  roadAccess,
  UPGRADE_LAND_REQUIRED,
  MAX_BUILDING_LEVEL,
} from '../src/game/landValue';

function blankMap(): CityMap {
  const map = generateCityMap('land-test', 'grass');
  for (const t of map.tiles) {
    t.terrain = 'grass';
    t.buildingId = null;
    t.road = false;
    t.zone = null;
    t.level = 1;
    t.anchor = true;
    t.growth = 0;
    t.spawn = 0;
    t.workers = 0;
    t.workerSlots = 0;
  }
  return map;
}

function at(map: CityMap, x: number, y: number) {
  return map.tiles[y * CITY_SIZE + x]!;
}

describe('land value', () => {
  it('neutral ground with no road is below base, with road is above', () => {
    const map = blankMap();
    const bare = landValueAt(map, 10, 10);
    at(map, 11, 10).road = true;
    const withRoad = landValueAt(map, 10, 10);
    expect(bare).toBeLessThan(LAND_BASE);
    expect(withRoad).toBeGreaterThan(bare);
    expect(roadAccess(map, 10, 10)).toBe(true);
  });

  it('water nearby raises value, and closer water raises it more', () => {
    const map = blankMap();
    const none = landValueAt(map, 10, 10);
    at(map, 12, 10).terrain = 'water';
    const near = landValueAt(map, 10, 10);
    expect(near).toBeGreaterThan(none);
    expect(landValueBreakdown(map, 10, 10).water).toBeGreaterThan(0);

    const closer = blankMap();
    at(closer, 11, 10).terrain = 'water';
    expect(landValueAt(closer, 10, 10)).toBeGreaterThan(near);
  });

  it('monuments and temples raise value', () => {
    const plain = blankMap();
    const base = landValueAt(plain, 10, 10);

    const withTemple = blankMap();
    at(withTemple, 11, 10).buildingId = 'temple';
    const t = landValueAt(withTemple, 10, 10);
    expect(t).toBeGreaterThan(base);

    const withMonument = blankMap();
    at(withMonument, 11, 10).buildingId = 'monument';
    const m = landValueAt(withMonument, 10, 10);
    expect(m).toBeGreaterThan(t);
  });

  it('industry and workshops lower value', () => {
    const clean = blankMap();
    const base = landValueAt(clean, 10, 10);

    const zoned = blankMap();
    at(zoned, 11, 10).zone = 'industrial';
    const withZone = landValueAt(zoned, 10, 10);
    expect(withZone).toBeLessThan(base);

    const built = blankMap();
    at(built, 11, 10).buildingId = 'workshop';
    expect(landValueAt(built, 10, 10)).toBeLessThan(base);
  });

  it('stays inside 0..100 and produces a full-grid map', () => {
    const map = blankMap();
    for (let i = 0; i < 200; i++) at(map, i % CITY_SIZE, Math.floor(i / CITY_SIZE)).zone = 'industrial';
    const grid = landValueMap(map);
    expect(grid.length).toBe(CITY_SIZE * CITY_SIZE);
    for (const v of grid) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(100);
    }
  });

  it('output multiplier grows with level and caps at 3', () => {
    expect(levelMultiplier(1)).toBe(1);
    expect(levelMultiplier(2)).toBeGreaterThan(levelMultiplier(1));
    expect(levelMultiplier(3)).toBeGreaterThan(levelMultiplier(2));
    expect(levelMultiplier(9)).toBe(levelMultiplier(MAX_BUILDING_LEVEL));
  });
});

describe('demand', () => {
  it('a fresh city wants housing and shops', () => {
    const map = blankMap();
    const d = computeDemand(map);
    expect(d.residential).toBeGreaterThan(0);
    expect(d.commercial).toBeGreaterThan(0);
  });

  it('lots of shops reduce commercial demand', () => {
    const few = blankMap();
    const d1 = computeDemand(few).commercial;

    const many = blankMap();
    for (let i = 0; i < 8; i++) at(many, 2 + i * 2, 5).buildingId = 'market';
    const d2 = computeDemand(many).commercial;
    expect(d2).toBeLessThan(d1);
  });

  it('demand stays within 0..1', () => {
    const map = blankMap();
    for (let x = 0; x < CITY_SIZE; x++) for (let y = 0; y < 6; y++) at(map, x, y).zone = 'residential';
    const d = computeDemand(map);
    for (const v of [d.residential, d.commercial, d.industrial]) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
    }
  });
});

describe('auto-spawning', () => {
  it('a zoned tile with road access spawns its building over time', () => {
    const map = blankMap();
    at(map, 10, 10).zone = 'residential';
    at(map, 11, 10).road = true;
    const before = at(map, 10, 10).buildingId;
    expect(before).toBeNull();

    let spawned = false;
    for (let i = 0; i < 200 && !spawned; i++) {
      const r = advanceGrowth(map, 100, { demand: { residential: 1, commercial: 0, industrial: 0 } });
      if (r.events.some((e) => e.kind === 'spawn')) spawned = true;
    }
    expect(spawned).toBe(true);
    expect(at(map, 10, 10).buildingId).toBe('house');
  });

  it('zone types spawn the right building', () => {
    for (const [zone, id] of [
      ['residential', 'house'],
      ['commercial', 'market'],
      ['industrial', 'workshop'],
    ] as const) {
      const map = blankMap();
      at(map, 10, 10).zone = zone;
      at(map, 11, 10).road = true;
      const demand = {
        residential: zone === 'residential' ? 1 : 0,
        commercial: zone === 'commercial' ? 1 : 0,
        industrial: zone === 'industrial' ? 1 : 0,
      };
      let built: string | null = null;
      for (let i = 0; i < 300 && !built; i++) {
        advanceGrowth(map, 100, { demand });
        built = at(map, 10, 10).buildingId;
      }
      expect(built).toBe(id);
    }
  });

  it('does not spawn without road access', () => {
    const map = blankMap();
    at(map, 10, 10).zone = 'residential';
    for (let i = 0; i < 500; i++) {
      advanceGrowth(map, 100, { demand: { residential: 1, commercial: 0, industrial: 0 } });
    }
    expect(at(map, 10, 10).buildingId).toBeNull();
  });

  it('does not spawn when demand is low', () => {
    const map = blankMap();
    at(map, 10, 10).zone = 'residential';
    at(map, 11, 10).road = true;
    for (let i = 0; i < 500; i++) {
      advanceGrowth(map, 100, { demand: { residential: 0, commercial: 0, industrial: 0 } });
    }
    expect(at(map, 10, 10).buildingId).toBeNull();
  });

  it('a long frame cannot spawn the whole map at once', () => {
    const map = blankMap();
    for (let x = 5; x < 10; x++) {
      for (let y = 5; y < 10; y++) {
        at(map, x, y).zone = 'residential';
        at(map, x, y + 1).road = true;
      }
    }
    const r = advanceGrowth(map, 400, {
      demand: { residential: 1, commercial: 0, industrial: 0 },
      maxEvents: 3,
    });
    expect(r.events.length).toBeLessThanOrEqual(3);
  });
});

describe('upgrades', () => {
  function houseWithGoodLand(): CityMap {
    const map = blankMap();
    // House on the anchor, road next door, water and a monument for value.
    const cells = [10 * CITY_SIZE + 10];
    stampBuilding(map, cells, 'house', 0);
    at(map, 11, 10).road = true;
    at(map, 10, 12).terrain = 'water';
    at(map, 9, 9).buildingId = 'monument';
    return map;
  }

  it('good land + road + supply levels the building up', () => {
    const map = houseWithGoodLand();
    expect(landValueAt(map, 10, 10)).toBeGreaterThanOrEqual(UPGRADE_LAND_REQUIRED[2]!);

    let upgraded = false;
    for (let i = 0; i < 600 && !upgraded; i++) {
      const r = advanceGrowth(map, 100, { supply: 1, demand: { residential: 0, commercial: 1, industrial: 0 } });
      if (r.events.some((e) => e.kind === 'upgrade')) upgraded = true;
    }
    expect(upgraded).toBe(true);
    expect(at(map, 10, 10).level).toBe(2);
  });

  it('a level 2 house holds more people', () => {
    const map = blankMap();
    stampBuilding(map, [10 * CITY_SIZE + 10], 'house', 0);
    const one = houseCapacity(map);
    at(map, 10, 10).level = 2;
    const two = houseCapacity(map);
    at(map, 10, 10).level = 3;
    const three = houseCapacity(map);
    expect(two).toBeGreaterThan(one);
    expect(three).toBeGreaterThan(two);
  });

  it('poor land never upgrades even with road and supply', () => {
    const map = blankMap();
    stampBuilding(map, [10 * CITY_SIZE + 10], 'house', 0);
    at(map, 11, 10).road = true;
    // Bury it in industry so value is far below the threshold.
    for (let x = 8; x < 13; x++) for (let y = 8; y < 13; y++) at(map, x, y).zone = 'industrial';
    expect(landValueAt(map, 10, 10)).toBeLessThan(UPGRADE_LAND_REQUIRED[2]!);

    for (let i = 0; i < 600; i++) advanceGrowth(map, 100, { supply: 1 });
    expect(at(map, 10, 10).level).toBe(1);
  });

  it('does not upgrade beyond level 3', () => {
    const map = houseWithGoodLand();
    at(map, 10, 10).level = 3;
    for (let i = 0; i < 600; i++) advanceGrowth(map, 100, { supply: 1 });
    expect(at(map, 10, 10).level).toBe(3);
  });

  it('pausing by not ticking leaves progress untouched', () => {
    const map = houseWithGoodLand();
    advanceGrowth(map, 100, { supply: 1 });
    const progress = at(map, 10, 10).growth ?? 0;
    expect(progress).toBeGreaterThan(0);
    // No further calls = paused.
    expect(at(map, 10, 10).growth).toBe(progress);
  });
});

describe('footprints', () => {
  it('stamps an anchor and filler cells, and resolves back to the anchor', () => {
    const map = blankMap();
    // Market is 2x1.
    const cells = [5 * CITY_SIZE + 5, 5 * CITY_SIZE + 6];
    stampBuilding(map, cells, 'market', 3);
    expect(at(map, 5, 5).anchor).toBe(true);
    expect(at(map, 6, 5).anchor).toBe(false);
    expect(at(map, 6, 5).workerSlots).toBe(0);
    expect(anchorOf(map, 5 * CITY_SIZE + 6)?.i).toBe(5 * CITY_SIZE + 5);
  });

  it('demolishing clears the whole footprint', () => {
    const map = blankMap();
    const cells = [5 * CITY_SIZE + 5, 5 * CITY_SIZE + 6];
    stampBuilding(map, cells, 'market', 3);
    const cleared = clearBuilding(map, 5 * CITY_SIZE + 5);
    expect(cleared.length).toBe(2);
    expect(at(map, 5, 5).buildingId).toBeNull();
    expect(at(map, 6, 5).buildingId).toBeNull();
  });

  it('a second market elsewhere is not cleared by mistake', () => {
    const map = blankMap();
    stampBuilding(map, [5 * CITY_SIZE + 5, 5 * CITY_SIZE + 6], 'market', 3);
    stampBuilding(map, [15 * CITY_SIZE + 15, 15 * CITY_SIZE + 16], 'market', 3);
    clearBuilding(map, 5 * CITY_SIZE + 5);
    expect(at(map, 15, 15).buildingId).toBe('market');
    expect(at(map, 5, 5).buildingId).toBeNull();
  });
});
