import { describe, expect, it } from 'vitest';
import { Projection, pointInPolygon, hitTestRegions, bboxIntersects } from '../src/world/projection';
import { Camera, MAX_ZOOM, MIN_ZOOM } from '../src/world/camera';
import { WorldModel } from '../src/world/worldModel';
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
  world: worldJson,
  places: placesJson,
  figures: figuresJson,
  events: eventsJson,
  civs: civsJson,
  buildings: buildingsJson,
  eras: erasJson,
  research: researchJson,
  units: unitsJson,
  adjacency: adjacencyJson, materials: materialsJson, historical_borders: historicalBordersJson,
    stories: storiesJson,
});
if (!loaded.ok) throw new Error('shipped data failed to load');
const data = loaded.data;
const model = new WorldModel(data.world, data.places);

describe('Projection — Equal Earth (whole planet)', () => {
  const proj = new Projection({ north: 90, south: -90, west: -180, east: 180 });

  it('maps the west edge and equator to the left edge', () => {
    const p = proj.project(-180, 0);
    expect(p.x).toBeCloseTo(0, 6);
    expect(p.y).toBeGreaterThan(0);
  });

  it('maps the east edge to the width', () => {
    const p = proj.project(180, 0);
    expect(p.x).toBeCloseTo(proj.width, 5);
  });

  it('keeps both poles finite and inside the frame', () => {
    for (const lat of [90, -90, 85, -85, 70, -70]) {
      const p = proj.project(0, lat);
      expect(Number.isFinite(p.x)).toBe(true);
      expect(Number.isFinite(p.y)).toBe(true);
      expect(p.y).toBeGreaterThanOrEqual(0);
      expect(p.y).toBeLessThanOrEqual(proj.height + 0.001);
    }
    // North of the equator is above it, south below.
    expect(proj.project(0, 80).y).toBeLessThan(proj.project(0, 0).y);
    expect(proj.project(0, -80).y).toBeGreaterThan(proj.project(0, 0).y);
  });

  it('round-trips project -> unproject', () => {
    for (const [lng, lat] of [[-17, 63], [0, 0], [55, 30], [127, -34], [22.5, 40.7]] as const) {
      const p = proj.project(lng, lat);
      const back = proj.unproject(p.x, p.y);
      expect(back.lng).toBeCloseTo(lng, 6);
      expect(back.lat).toBeCloseTo(lat, 6);
    }
  });

  it('precomputes polygon bboxes', () => {
    const poly = proj.projectPolygon([[0, 0], [10, 0], [10, 10], [0, 10]]);
    expect(poly.bbox.minX).toBeCloseTo(proj.project(0, 0).x, 6);
    expect(poly.bbox.maxX).toBeCloseTo(proj.project(10, 0).x, 6);
    expect(poly.path.startsWith('M')).toBe(true);
    expect(poly.path.endsWith('Z')).toBe(true);
  });
});

describe('Projection — hit testing', () => {
  it('detects inside/outside of a square', () => {
    const square = [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 10 },
      { x: 0, y: 10 },
    ];
    expect(pointInPolygon(square, 5, 5)).toBe(true);
    expect(pointInPolygon(square, 15, 5)).toBe(false);
    expect(pointInPolygon(square, 5, -1)).toBe(false);
  });

  it('handles concave polygons', () => {
    const lShape = [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 4 },
      { x: 4, y: 4 },
      { x: 4, y: 10 },
      { x: 0, y: 10 },
    ];
    expect(pointInPolygon(lShape, 2, 2)).toBe(true);
    expect(pointInPolygon(lShape, 8, 2)).toBe(true);
    expect(pointInPolygon(lShape, 8, 8)).toBe(false);
  });

  it('bbox intersection is inclusive at edges', () => {
    expect(bboxIntersects({ minX: 0, minY: 0, maxX: 5, maxY: 5 }, { minX: 5, minY: 5, maxX: 9, maxY: 9 })).toBe(true);
    expect(bboxIntersects({ minX: 0, minY: 0, maxX: 4.9, maxY: 4.9 }, { minX: 5, minY: 5, maxX: 9, maxY: 9 })).toBe(false);
  });

  it('finds the region containing a real anchor', () => {
    const rome = model.places.find((p) => p.id === 'rome');
    expect(rome).toBeDefined();
    const hit = hitTestRegions(model.regions, rome!.x, rome!.y);
    expect(hit?.id).toBe('italia');
  });

  it('always resolves an anchor to a region (all 49 places)', () => {
    for (const place of model.places) {
      const hit = hitTestRegions(model.regions, place.x, place.y);
      if (!hit) throw new Error(`${place.id} at ${place.x},${place.y} is not inside any region`);
    }
  });

  it('returns null in open sea', () => {
    const p = model.projection.project(-14, 30);
    expect(hitTestRegions(model.regions, p.x, p.y)).toBeNull();
  });
});

describe('Camera', () => {
  const fresh = () => new Camera(1080, 1200, 2400, 2200);

  it('holds strict 1x-5x limits, however hard you pinch', () => {
    expect(MIN_ZOOM).toBe(1);
    expect(MAX_ZOOM).toBe(5);
    const c = fresh();
    // Zooming out can never expose space beyond the whole world.
    c.setZoom(0.01, 540, 600);
    expect(c.zoom).toBe(MIN_ZOOM);
    for (let i = 0; i < 40; i++) c.zoomBy(1.5, 540, 600);
    expect(c.zoom).toBe(MAX_ZOOM);
    // ...and zooming back in never goes below the floor either.
    for (let i = 0; i < 40; i++) c.zoomBy(0.6, 540, 600);
    expect(c.zoom).toBe(MIN_ZOOM);
  });

  it('cannot be panned off the world', () => {
    const c = fresh();
    c.setZoom(3, 540, 600);
    c.panByScreen(100000, 100000);
    const v = c.visibleRect();
    expect(v.minX).toBeGreaterThanOrEqual(-0.001);
    expect(v.minY).toBeGreaterThanOrEqual(-0.001);
    expect(v.maxX).toBeLessThanOrEqual(c.worldWidth + 0.001);
    expect(v.maxY).toBeLessThanOrEqual(c.worldHeight + 0.001);
  });

  it('refits on resize without leaving the band', () => {
    const c = fresh();
    c.setZoom(5, 540, 600);
    c.resize(1080, 600);
    expect(c.zoom).toBeLessThanOrEqual(MAX_ZOOM);
    const v = c.visibleRect();
    expect(v.maxY - v.minY).toBeLessThanOrEqual(c.worldHeight + 0.001);
  });

  it('round-trips screen <-> world', () => {
    const c = fresh();
    c.setZoom(2, 540, 600);
    c.panByScreen(-120, 40);
    const w = c.screenToWorld(300, 400);
    const s = c.worldToScreen(w.x, w.y);
    expect(s.x).toBeCloseTo(300, 6);
    expect(s.y).toBeCloseTo(400, 6);
  });

  it('keeps the zoom anchor pinned', () => {
    const c = fresh();
    const before = c.screenToWorld(200, 300);
    c.setZoom(2.4, 200, 300);
    const after = c.screenToWorld(200, 300);
    expect(after.x).toBeCloseTo(before.x, 4);
    expect(after.y).toBeCloseTo(before.y, 4);
  });

  it('clamps panning so the world never leaves the viewport', () => {
    const c = fresh();
    c.setZoom(2, 540, 600);
    c.panByScreen(100000, 100000);
    const v = c.visibleRect();
    expect(v.minX).toBeGreaterThanOrEqual(-1e-6);
    expect(v.minY).toBeGreaterThanOrEqual(-1e-6);
    c.panByScreen(-200000, -200000);
    const v2 = c.visibleRect();
    expect(v2.maxX).toBeLessThanOrEqual(c.worldWidth + 1e-6);
    expect(v2.maxY).toBeLessThanOrEqual(c.worldHeight + 1e-6);
  });

  it('centres when the world is smaller than the view', () => {
    const c = new Camera(4000, 4000, 800, 600);
    c.panByScreen(500, 500);
    expect(c.centerX).toBe(400);
    expect(c.centerY).toBe(300);
  });

  it('culls off-screen polygons', () => {
    const c = fresh();
    c.setZoom(3, 540, 600);
    const far = { minX: -100000, minY: -100000, maxX: -99999, maxY: -99999 };
    expect(c.isVisible(far)).toBe(false);
    const visible = c.visibleRect();
    expect(c.isVisible(visible)).toBe(true);
  });
});

describe('WorldModel', () => {
  it('projects every region and place without NaN', () => {
    expect(model.regions.length).toBeGreaterThan(120);
    expect(model.regions.map((r) => r.id)).toEqual(
      expect.arrayContaining(['iberia', 'japan', 'hawaii', 'antarctica']),
    );
    expect(model.places).toHaveLength(49);
    for (const r of model.regions) {
      expect(Number.isFinite(r.label.x)).toBe(true);
      expect(Number.isFinite(r.label.y)).toBe(true);
    }
    for (const p of model.places) {
      expect(Number.isFinite(p.x)).toBe(true);
      expect(Number.isFinite(p.y)).toBe(true);
    }
  });

  it('covers all seven biomes', () => {
    const biomes = new Set(model.regions.map((r) => r.biome));
    expect([...biomes].sort()).toEqual(['coast', 'desert', 'fertile', 'forest', 'mountain', 'river', 'steppe']);
  });

  it('drops anchors inside their own region bbox', () => {
    for (const place of model.places) {
      const region = model.region(place.regionId);
      expect(region).toBeDefined();
      const bb = region!.polygon.bbox;
      const pad = 1;
      expect(place.x).toBeGreaterThanOrEqual(bb.minX - pad);
      expect(place.x).toBeLessThanOrEqual(bb.maxX + pad);
      expect(place.y).toBeGreaterThanOrEqual(bb.minY - pad);
      expect(place.y).toBeLessThanOrEqual(bb.maxY + pad);
    }
  });
});
