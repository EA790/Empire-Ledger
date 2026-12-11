/**
 * Pure audio decisions: what is audible, and what each scene should hear.
 *
 * The Web Audio graph lives in engine.ts. Everything that can be reasoned about
 * without a sound card lives here, so the volume rules and scene routing are
 * testable in Node.
 */

import type { SettingsValues } from '../game/settings';

export type MusicBed = 'none' | 'menu' | 'map' | 'story';

export interface AudioLevels {
  /** 0..1 after the music toggle and slider are combined. */
  music: number;
  /** 0..1 after the effects toggle and slider are combined. */
  effects: number;
  /** Interface ticks are their own switch, and are quieter than effects. */
  ticks: boolean;
  ambience: boolean;
  muted: boolean;
}

/**
 * Combine the six audio settings into the two bus levels.
 *
 * Sliders are percentages. A muted bus is a true zero gain rather than a
 * disconnect: the graph stays alive so unmuting does not need a rebuild.
 */
export function audioLevels(values: SettingsValues): AudioLevels {
  const musicOn = values.music !== false;
  const effectsOn = values.effects !== false;
  const musicSlider = typeof values.musicVolume === 'number' ? values.musicVolume : 60;
  const effectsSlider = typeof values.effectsVolume === 'number' ? values.effectsVolume : 75;
  return {
    music: musicOn ? clamp01(musicSlider / 100) : 0,
    effects: effectsOn ? clamp01(effectsSlider / 100) : 0,
    ticks: values.uiSounds === true,
    ambience: values.ambience !== false,
    muted: values.mute === true || values.masterMute === true,
  };
}

function clamp01(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(1, n));
}

/** Sliders are 0..100 but perceived loudness is not linear; square the curve. */
export function perceptible(level: number): number {
  const l = clamp01(level);
  return l * l;
}

/**
 * Which bed a screen plays.
 *
 * Settings and save slots keep the menu bed so the transition into a campaign
 * is a change of music, not a silence.
 */
export function bedForScene(scene: string | null): MusicBed {
  switch (scene) {
    case 'ModeSelect':
    case 'SettingsScene':
    case 'SaveSlotsScene':
    case 'NameScene':
    case 'CharacterSheetScene':
      return 'menu';
    case 'StoryScene':
      return 'story';
    case 'StrategicMapScene':
    case 'CityScene':
    case 'WarScene':
    case 'BattleScene':
      return 'map';
    default:
      return 'none';
  }
}

export interface NoteEvent {
  /** MIDI note number. */
  midi: number;
  /** Offset in beats from the start of the bar. */
  beat: number;
  /** Length in beats. */
  length: number;
  /** 0..1 within the bed. */
  vel: number;
}

export interface BedPlan {
  bpm: number;
  /** Drone MIDI notes held under everything. */
  drone: number[];
  /** Melody, repeated in order. */
  melody: NoteEvent[];
  /** Optional frame-drum pattern: which beats get a hit. */
  drums: number[];
  /** Lowpass cutoff for the plucks, in Hz. */
  tone: number;
}

/**
 * The three beds. Fixed material, not random, so the music is the same each
 * session and a bug in the scheduler sounds wrong rather than merely different.
 */
export const BEDS: Record<Exclude<MusicBed, 'none'>, BedPlan> = {
  // D minor: slow, low, a little ceremonial.
  menu: {
    bpm: 62,
    drone: [38, 45],
    melody: [
      { midi: 62, beat: 0, length: 2, vel: 0.5 },
      { midi: 65, beat: 2, length: 1.5, vel: 0.4 },
      { midi: 69, beat: 3.5, length: 2, vel: 0.45 },
      { midi: 67, beat: 6, length: 1, vel: 0.38 },
      { midi: 65, beat: 7.5, length: 2.5, vel: 0.42 },
      { midi: 62, beat: 10.5, length: 1.5, vel: 0.36 },
      { midi: 60, beat: 12, length: 3, vel: 0.4 },
    ],
    drums: [],
    tone: 1100,
  },
  // G minor with a walking frame drum: the map's pulse.
  map: {
    bpm: 84,
    drone: [43, 50],
    melody: [
      { midi: 67, beat: 0, length: 1, vel: 0.42 },
      { midi: 70, beat: 1.5, length: 0.75, vel: 0.34 },
      { midi: 74, beat: 2.5, length: 1, vel: 0.4 },
      { midi: 72, beat: 4, length: 0.75, vel: 0.32 },
      { midi: 70, beat: 5, length: 1.5, vel: 0.38 },
      { midi: 67, beat: 7.5, length: 1, vel: 0.3 },
      { midi: 65, beat: 9, length: 2, vel: 0.36 },
      { midi: 62, beat: 12, length: 2, vel: 0.3 },
    ],
    drums: [0, 2, 4, 6, 8, 10, 12, 14],
    tone: 1500,
  },
  // C minor, sparse and quiet: a life being read, not a battle being fought.
  story: {
    bpm: 52,
    drone: [36, 43],
    melody: [
      { midi: 60, beat: 0, length: 2.5, vel: 0.34 },
      { midi: 63, beat: 3, length: 2, vel: 0.3 },
      { midi: 67, beat: 6, length: 3, vel: 0.32 },
      { midi: 65, beat: 10, length: 2, vel: 0.26 },
      { midi: 63, beat: 13, length: 2, vel: 0.28 },
    ],
    drums: [],
    tone: 820,
  },
};

/** Equal-tempered frequency for a MIDI note, A4 = 440 Hz. */
export function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/** Beats per bar the scheduler loops over. */
export const BAR_BEATS = 16;

export function secondsPerBeat(bpm: number): number {
  return 60 / bpm;
}
