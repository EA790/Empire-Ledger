import { describe, expect, it } from 'vitest';
import {
  BAR_BEATS,
  BEDS,
  audioLevels,
  bedForScene,
  midiToHz,
  perceptible,
  secondsPerBeat,
} from '../src/audio/mix';

describe('audio levels', () => {
  it('respects the music and effects switches', () => {
    const on = audioLevels({ music: true, musicVolume: 60, effects: true, effectsVolume: 75 });
    expect(on.music).toBeCloseTo(0.6);
    expect(on.effects).toBeCloseTo(0.75);

    const off = audioLevels({ music: false, musicVolume: 60, effects: false, effectsVolume: 75 });
    expect(off.music).toBe(0);
    expect(off.effects).toBe(0);
  });

  it('treats a missing value as the documented default, never as zero', () => {
    const levels = audioLevels({});
    expect(levels.music).toBeCloseTo(0.6);
    expect(levels.effects).toBeCloseTo(0.75);
    expect(levels.music).toBeGreaterThan(0);
  });

  it('clamps out-of-range and non-finite sliders', () => {
    expect(audioLevels({ musicVolume: 400 }).music).toBe(1);
    expect(audioLevels({ musicVolume: -20 }).music).toBe(0);
    expect(audioLevels({ musicVolume: Number.NaN }).music).toBe(0);
  });

  it('keeps interface ticks and ambience as their own switches', () => {
    expect(audioLevels({ uiSounds: true }).ticks).toBe(true);
    expect(audioLevels({}).ticks).toBe(false);
    expect(audioLevels({ ambience: false }).ambience).toBe(false);
  });

  it('squares the slider curve so low values are genuinely quiet', () => {
    expect(perceptible(0.5)).toBeCloseTo(0.25);
    expect(perceptible(0)).toBe(0);
    expect(perceptible(1)).toBe(1);
    expect(perceptible(0.5)).toBeLessThan(0.5);
  });
});

describe('music routing', () => {
  it('gives the menu bed to the menu and its sub-screens', () => {
    for (const scene of ['ModeSelect', 'SettingsScene', 'SaveSlotsScene', 'NameScene']) {
      expect(bedForScene(scene)).toBe('menu');
    }
  });

  it('gives the story bed to the campaign and the map bed to play', () => {
    expect(bedForScene('StoryScene')).toBe('story');
    expect(bedForScene('StrategicMapScene')).toBe('map');
    expect(bedForScene('CityScene')).toBe('map');
    expect(bedForScene('BattleScene')).toBe('map');
  });

  it('stays silent on unknown or empty screens', () => {
    expect(bedForScene(null)).toBe('none');
    expect(bedForScene('SomeFutureScene')).toBe('none');
  });
});

describe('bed material', () => {
  it('tunes A4 exactly and keeps octaves doubling', () => {
    expect(midiToHz(69)).toBeCloseTo(440);
    expect(midiToHz(81)).toBeCloseTo(880);
    expect(midiToHz(57)).toBeCloseTo(220);
  });

  it('places every melody note inside the bar', () => {
    for (const [name, plan] of Object.entries(BEDS)) {
      for (const note of plan.melody) {
        expect(note.beat, name).toBeGreaterThanOrEqual(0);
        expect(note.beat, name).toBeLessThan(BAR_BEATS);
        expect(note.vel, name).toBeGreaterThan(0);
        expect(note.vel, name).toBeLessThanOrEqual(1);
        expect(note.length, name).toBeGreaterThan(0);
      }
    }
  });

  it('keeps the drones low so they sit under the plucks', () => {
    for (const [name, plan] of Object.entries(BEDS)) {
      for (const midi of plan.drone) {
        expect(midi, name).toBeLessThan(52);
      }
      expect(plan.bpm, name).toBeGreaterThan(40);
      expect(plan.bpm, name).toBeLessThan(120);
    }
  });

  it('only gives the map a drum pattern', () => {
    expect(BEDS.map.drums.length).toBeGreaterThan(0);
    expect(BEDS.menu.drums).toEqual([]);
    expect(BEDS.story.drums).toEqual([]);
    for (const beat of BEDS.map.drums) expect(beat).toBeLessThan(BAR_BEATS);
  });

  it('derives beat length from tempo', () => {
    expect(secondsPerBeat(60)).toBe(1);
    expect(secondsPerBeat(120)).toBe(0.5);
  });
});
