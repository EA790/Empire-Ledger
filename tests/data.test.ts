import { describe, expect, it } from 'vitest';
import { loadData, formatZodPath } from '../src/data/loader';
import { DATA_FILES, crossValidate, type GameData } from '../src/data/schemas';
import { parse } from '../src/core/histDate';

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

const raw = {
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
};

describe('Data loader — shipped data', () => {
  it('loads and validates every bundled file', () => {
    const result = loadData(raw);
    if (!result.ok) console.error(result.issues);
    expect(result.ok).toBe(true);
  });

  it('passes cross-file reference checks', () => {
    const result = loadData(raw);
    expect(result.ok).toBe(true);
    if (result.ok) expect(crossValidate(result.data)).toEqual([]);
  });

  it('every figure birth date parses as a HistDate', () => {
    const result = loadData(raw);
    if (!result.ok) throw new Error('data invalid');
    for (const f of result.data.figures.figures) {
      const d = parse(f.birthDate);
      expect(d.year).not.toBe(0);
      expect(d.season).toBeGreaterThanOrEqual(0);
      expect(d.season).toBeLessThanOrEqual(3);
    }
  });
});

describe('Data loader — failure is loud', () => {
  function broken<K extends keyof typeof raw>(key: K, value: unknown) {
    return { ...raw, [key]: value };
  }

  it('reports a missing file by name', () => {
    const result = loadData(broken('world', undefined));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.issues.map((i) => i.file)).toContain('world.json');
      expect(result.issues[0]?.message).toMatch(/missing/i);
    }
  });

  it('reports zod paths and messages for a bad field', () => {
    const world = structuredClone(worldJson) as Record<string, unknown>;
    (world['regions'] as Array<Record<string, unknown>>)[0]!['yields'] = { food: 'lots' };
    const result = loadData(broken('world', world));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      const issue = result.issues.find((i) => i.file === 'world.json');
      expect(issue).toBeDefined();
      expect(issue?.path).toContain('regions[0].yields.food');
    }
  });

  it('rejects unknown keys (strict objects catch typos)', () => {
    const figures = structuredClone(figuresJson) as { figures: Array<Record<string, unknown>> };
    figures.figures[0]!['birthdate'] = '356BCE-S2';
    const result = loadData(broken('figures', figures));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.issues.some((i) => /Unrecognized key/.test(i.message))).toBe(true);
    }
  });

  it('reports cross-reference problems after schema validation', () => {
    const places = structuredClone(placesJson) as { places: Array<Record<string, unknown>> };
    places.places[0]!['regionId'] = 'atlantis';
    const result = loadData(broken('places', places));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.issues.some((i) => /unknown region "atlantis"/.test(i.message))).toBe(true);
    }
  });

  it('formats nested zod paths readably', () => {
    expect(formatZodPath([])).toBe('(root)');
    expect(formatZodPath(['regions', 0, 'yields', 'food'])).toBe('regions[0].yields.food');
  });

  it('covers every declared data file', () => {
    expect(DATA_FILES).toHaveLength(13);
    expect(DATA_FILES).toContain('materials');
    expect(DATA_FILES).toContain('historical_borders');
    expect(DATA_FILES).toContain('stories');
    expect(new Set(DATA_FILES).size).toBe(DATA_FILES.length);
  });
});

describe('Data loader — determinism of parsed output', () => {
  it('parsing twice yields deeply equal data', () => {
    const a = loadData(raw);
    const b = loadData(raw);
    expect(a.ok && b.ok).toBe(true);
    if (a.ok && b.ok) {
      expect(JSON.stringify(a.data)).toBe(JSON.stringify(b.data));
      const _typed: GameData = a.data;
      void _typed;
    }
  });
});
