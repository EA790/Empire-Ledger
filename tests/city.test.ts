import { describe, expect, it } from 'vitest';
import {
  CITY_SIZE,
  TILE_COUNT,
  generateCityMap,
  makeTile,
  normalizeCityMap,
  tileAt,
  tileIndex,
} from '../src/game/cityMap';
import {
  canPlace,
  canPlaceRoad,
  computeEconomy,
  hasNeighbor,
} from '../src/game/cityEconomy';
import { CityCamera, MAX_CITY_ZOOM, MIN_CITY_ZOOM } from '../src/city/camera';
import { pickTile } from '../src/city/renderer';
import { loadData } from '../src/data/loader';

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
if (!loaded.ok) throw new Error('data invalid');
const buildings = loaded.data.buildings;

function emptyMap() {
  const tiles = [];
  for (let y = 0; y < CITY_SIZE; y++) {
    for (let x = 0; x < CITY_SIZE; x++) tiles.push(makeTile(x, y, 'grass'));
  }
  return { size: CITY_SIZE, tiles };
}

describe('City map generation', () => {
  it('builds a full 24x24 grid', () => {
    const map = generateCityMap('seed-1', 'fertile');
    expect(map.tiles).toHaveLength(TILE_COUNT);
    expect(map.tiles.every((t) => !!t.terrain)).toBe(true);
  });

  it('is deterministic for the same seed and biome', () => {
    const a = generateCityMap('abc', 'forest');
    const b = generateCityMap('abc', 'forest');
    expect(a.tiles.map((t) => t.terrain)).toEqual(b.tiles.map((t) => t.terrain));
  });

  it('varies by seed and by biome', () => {
    const a = generateCityMap('abc', 'forest');
    const b = generateCityMap('xyz', 'forest');
    const c = generateCityMap('abc', 'desert');
    const t = (m: ReturnType<typeof generateCityMap>) => m.tiles.map((x) => x.terrain).join('');
    expect(t(a)).not.toBe(t(b));
    expect(t(a)).not.toBe(t(c));
  });

  it('always has a river and some open buildable land', () => {
    for (const biome of ['desert', 'fertile', 'mountain', 'coast', 'steppe', 'river', 'forest']) {
      const map = generateCityMap(`seed-${biome}`, biome);
      const water = map.tiles.filter((t) => t.terrain === 'water').length;
      const buildable = map.tiles.filter((t) => t.terrain !== 'water').length;
      expect(water).toBeGreaterThan(0);
      expect(buildable).toBeGreaterThan(TILE_COUNT * 0.4);
    }
  });

  it('desert cities are sandier than fertile ones', () => {
    const sand = (m: ReturnType<typeof generateCityMap>) =>
      m.tiles.filter((t) => t.terrain === 'sand').length;
    expect(sand(generateCityMap('x', 'desert'))).toBeGreaterThan(sand(generateCityMap('x', 'fertile')) * 2);
  });

  it('normalizes short saves without losing tiles', () => {
    const map = emptyMap();
    map.tiles = map.tiles.slice(0, 100);
    const fixed = normalizeCityMap(map);
    expect(fixed.tiles).toHaveLength(TILE_COUNT);
    expect(fixed.tiles.slice(0, 100).every((t) => !!t)).toBe(true);
  });

  it('indexes and looks up tiles correctly', () => {
    expect(tileIndex(0, 0)).toBe(0);
    expect(tileIndex(5, 3)).toBe(3 * CITY_SIZE + 5);
    const map = emptyMap();
    expect(tileAt(map, 5, 3)?.i).toBe(tileIndex(5, 3));
    expect(tileAt(map, -1, 0)).toBeNull();
    expect(tileAt(map, CITY_SIZE, 0)).toBeNull();
  });
});

describe('Placement rules', () => {
  it('accepts a free grass tile', () => {
    const map = emptyMap();
    expect(canPlace(map, buildings, 'house', 4, 4).ok).toBe(true);
  });

  it('rejects water', () => {
    const map = emptyMap();
    map.tiles[tileIndex(3, 3)]!.terrain = 'water';
    const res = canPlace(map, buildings, 'house', 3, 3);
    expect(res.ok).toBe(false);
    expect(res.reason).toMatch(/water/i);
  });

  it('rejects overlapping buildings', () => {
    const map = emptyMap();
    map.tiles[tileIndex(4, 4)]!.buildingId = 'house';
    expect(canPlace(map, buildings, 'temple', 4, 4).ok).toBe(false);
  });

  it('rejects out-of-bounds footprints', () => {
    const map = emptyMap();
    expect(canPlace(map, buildings, 'market', CITY_SIZE - 1, 0).ok).toBe(false);
    expect(canPlace(map, buildings, 'house', -1, 0).ok).toBe(false);
  });

  it('reserves every cell of a multi-tile footprint', () => {
    const map = emptyMap();
    const market = buildings.buildings.find((b) => b.id === 'market')!;
    expect(market.footprint[0]).toBeGreaterThan(1);
    const res = canPlace(map, buildings, 'market', 2, 2);
    expect(res.cells).toHaveLength(market.footprint[0] * market.footprint[1]);
  });

  it('roads cannot overwrite buildings or water', () => {
    const map = emptyMap();
    map.tiles[tileIndex(1, 1)]!.road = true;
    expect(canPlaceRoad(map, 1, 1).ok).toBe(false);
    map.tiles[tileIndex(2, 2)]!.terrain = 'water';
    expect(canPlaceRoad(map, 2, 2).ok).toBe(false);
    map.tiles[tileIndex(3, 3)]!.buildingId = 'house';
    expect(canPlaceRoad(map, 3, 3).ok).toBe(false);
    expect(canPlaceRoad(map, 4, 4).ok).toBe(true);
  });

  it('neighbor checks look at all eight directions', () => {
    const map = emptyMap();
    map.tiles[tileIndex(5, 5)]!.terrain = 'water';
    expect(hasNeighbor(map, 4, 4, (t) => t.terrain === 'water')).toBe(true);
    expect(hasNeighbor(map, 9, 9, (t) => t.terrain === 'water')).toBe(false);
  });
});

describe('Economy and adjacency', () => {
  it('sums base production for placed buildings', () => {
    const map = emptyMap();
    map.tiles[tileIndex(2, 2)]!.buildingId = 'house';
    map.tiles[tileIndex(3, 3)]!.buildingId = 'market';
    const eco = computeEconomy(map, buildings);
    const house = buildings.buildings.find((b) => b.id === 'house')!;
    const market = buildings.buildings.find((b) => b.id === 'market')!;
    expect(eco.production.coin).toBe(house.effects.coin + market.effects.coin);
  });

  it('applies the farm-next-to-water food bonus', () => {
    const dry = emptyMap();
    dry.tiles[tileIndex(10, 10)]!.buildingId = 'farm';
    const wet = emptyMap();
    wet.tiles[tileIndex(10, 10)]!.buildingId = 'farm';
    wet.tiles[tileIndex(11, 10)]!.terrain = 'water';
    const a = computeEconomy(dry, buildings).production.food;
    const b = computeEconomy(wet, buildings).production.food;
    expect(b).toBe(a + 2);
  });

  it('applies the house-next-to-temple bonus', () => {
    const alone = emptyMap();
    alone.tiles[tileIndex(6, 6)]!.buildingId = 'house';
    const near = emptyMap();
    near.tiles[tileIndex(6, 6)]!.buildingId = 'house';
    near.tiles[tileIndex(7, 6)]!.buildingId = 'temple';
    const a = computeEconomy(alone, buildings).production.influence;
    const b = computeEconomy(near, buildings).production.influence;
    const temple = buildings.buildings.find((x) => x.id === 'temple')!;
    const house = buildings.buildings.find((x) => x.id === 'house')!;
    expect(b - a).toBe(temple.effects.influence + 2);
    expect(house.adjacency[0]?.near).toBe('temple');
  });

  it('applies the barracks-next-to-road manpower bonus', () => {
    const alone = emptyMap();
    alone.tiles[tileIndex(8, 8)]!.buildingId = 'barracks';
    const near = emptyMap();
    near.tiles[tileIndex(8, 8)]!.buildingId = 'barracks';
    near.tiles[tileIndex(9, 8)]!.road = true;
    expect(computeEconomy(near, buildings).production.manpower).toBe(
      computeEconomy(alone, buildings).production.manpower + 2,
    );
  });

  it('pays a worker bonus proportional to staffing', () => {
    const map = emptyMap();
    map.tiles[tileIndex(4, 4)]!.buildingId = 'farm';
    const idle = computeEconomy(map, buildings).production.food;
    map.tiles[tileIndex(4, 4)]!.workers = 2; // farm has 2 slots
    const staffed = computeEconomy(map, buildings).production.food;
    expect(staffed).toBeGreaterThan(idle);
    expect(computeEconomy(map, buildings).employed).toBe(2);
  });

  it('reports slots, employment and happiness', () => {
    const map = emptyMap();
    map.tiles[tileIndex(1, 1)]!.buildingId = 'farm';
    map.tiles[tileIndex(2, 2)]!.buildingId = 'temple';
    map.tiles[tileIndex(3, 3)]!.buildingId = 'house';
    const eco = computeEconomy(map, buildings);
    expect(eco.workerSlots).toBeGreaterThan(0);
    expect(eco.happiness).toBeGreaterThanOrEqual(0);
    expect(eco.happiness).toBeLessThanOrEqual(100);
    expect(eco.byBuilding).toHaveLength(3);
  });

  it('war exhaustion lowers happiness', () => {
    const map = emptyMap();
    map.tiles[tileIndex(5, 5)]!.buildingId = 'temple';
    const calm = computeEconomy(map, buildings, { warExhaustion: 0 }).happiness;
    const war = computeEconomy(map, buildings, { warExhaustion: 2 }).happiness;
    expect(war).toBeLessThan(calm);
  });

  it('an empty city has no production', () => {
    const eco = computeEconomy(emptyMap(), buildings);
    expect(eco.production).toEqual({ food: 0, coin: 0, manpower: 0, influence: 0 });
  });
});

describe('City camera', () => {
  it('round-trips screen and grid coordinates', () => {
    const cam = new CityCamera(1080, 900);
    cam.panByScreen(-40, 25);
    for (const [x, y] of [[0, 0], [12, 12], [23, 3]] as const) {
      const s = cam.toScreen(x, y);
      const g = cam.toGrid(s.x, s.y);
      expect(g.x).toBeCloseTo(x, 5);
      expect(g.y).toBeCloseTo(y, 5);
    }
  });

  it('clamps zoom to 0.6x-2x', () => {
    const cam = new CityCamera(1080, 900);
    cam.setZoom(9, 540, 450);
    expect(cam.zoom).toBe(MAX_CITY_ZOOM);
    cam.setZoom(0.1, 540, 450);
    expect(cam.zoom).toBe(MIN_CITY_ZOOM);
  });

  it('keeps the zoom anchor stationary', () => {
    const cam = new CityCamera(1080, 900);
    const before = cam.toGrid(300, 400);
    cam.setZoom(1.8, 300, 400);
    const after = cam.toGrid(300, 400);
    expect(after.x).toBeCloseTo(before.x, 4);
    expect(after.y).toBeCloseTo(before.y, 4);
  });

  it('computes a sane visible range', () => {
    const cam = new CityCamera(1080, 900);
    const r = cam.visibleRange();
    expect(r.x0).toBeGreaterThanOrEqual(0);
    expect(r.x1).toBeLessThanOrEqual(CITY_SIZE - 1);
    expect(r.x0).toBeLessThanOrEqual(r.x1);
    expect(r.y0).toBeLessThanOrEqual(r.y1);
  });

  it('picks the tile under a screen point', () => {
    const cam = new CityCamera(1080, 900);
    const target = { x: 10, y: 7 };
    const s = cam.toScreen(target.x, target.y);
    const picked = pickTile(cam, s.x, s.y + 12 * cam.zoom);
    expect(picked).toEqual(target);
  });

  it('rejects points outside the diamond or grid', () => {
    const cam = new CityCamera(1080, 900);
    expect(pickTile(cam, -4000, -4000)).toBeNull();
  });
});
