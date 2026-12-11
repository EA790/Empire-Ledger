import { describe, expect, it } from 'vitest';
import {
  CATEGORY_ORDER,
  SETTINGS,
  countByCategory,
  defaults,
  labelFor,
  nextValue,
  normalize,
  optionsFor,
  specById,
} from '../src/game/settings';

describe('settings catalogue', () => {
  it('has exactly forty options across six categories', () => {
    expect(SETTINGS).toHaveLength(40);
    expect(CATEGORY_ORDER).toHaveLength(6);
    const counts = countByCategory();
    expect(counts).toEqual({
      audio: 6,
      graphics: 7,
      gameplay: 8,
      map: 7,
      accessibility: 6,
      saves: 6,
    });
    for (const category of CATEGORY_ORDER) {
      expect(optionsFor(category).length).toBeGreaterThanOrEqual(6);
    }
  });

  it('gives every option a unique id, a label and an explanation', () => {
    expect(new Set(SETTINGS.map((s) => s.id)).size).toBe(40);
    for (const spec of SETTINGS) {
      expect(spec.label.length).toBeGreaterThan(2);
      expect(spec.help.length).toBeGreaterThan(10);
      if (spec.type === 'choice') expect(spec.choices?.length).toBeGreaterThan(1);
      if (spec.type === 'slider') expect(spec.max).toBeGreaterThan(spec.min ?? 0);
    }
  });

  it('defaults are valid for their own type', () => {
    const values = defaults();
    for (const spec of SETTINGS) {
      const value = values[spec.id];
      if (spec.type === 'toggle') expect(typeof value).toBe('boolean');
      if (spec.type === 'choice') {
        expect(spec.choices?.some((c) => c.value === value)).toBe(true);
      }
      if (spec.type === 'slider') expect(value).toBeGreaterThanOrEqual(spec.min ?? 0);
    }
  });
});

describe('settings normalization', () => {
  it('keeps good values and repairs bad ones option by option', () => {
    const stored = { music: false, musicVolume: 999, difficulty: 'impossible', textSize: 'large' };
    const { values, repaired } = normalize(stored);
    expect(values.music).toBe(false);
    expect(values.musicVolume).toBe(100);
    expect(values.difficulty).toBe('standard');
    expect(values.textSize).toBe('large');
    expect(repaired).toBe(2);
  });

  it('falls back to defaults for a non-object payload', () => {
    const { values, repaired } = normalize('nonsense');
    expect(repaired).toBe(40);
    expect(values).toEqual(defaults());
  });

  it('accepts numeric strings for sliders', () => {
    const { values } = normalize({ effectsVolume: '45' });
    expect(values.effectsVolume).toBe(45);
  });
});

describe('settings interaction', () => {
  it('cycles choices and toggles', () => {
    const quality = specById('quality')!;
    expect(nextValue(quality, 'high')).toBe('balanced');
    expect(nextValue(quality, 'light')).toBe('high');
    const music = specById('music')!;
    expect(nextValue(music, true)).toBe(false);
    expect(nextValue(music, false)).toBe(true);
  });

  it('labels each type the way the sheet prints it', () => {
    expect(labelFor(specById('music')!, true)).toBe('On');
    expect(labelFor(specById('music')!, false)).toBe('Off');
    expect(labelFor(specById('musicVolume')!, 60)).toBe('60%');
    expect(labelFor(specById('difficulty')!, 'harsh')).toBe('Harsh');
    expect(labelFor(specById('clearAll')!, '')).toBe('Delete everything');
  });
});
