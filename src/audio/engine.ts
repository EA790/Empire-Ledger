/**
 * The audio engine.
 *
 * Everything is synthesised with the Web Audio API: there are no audio files to
 * download, nothing to decode, and the music can react to the screen. Three
 * beds (menu, map, story) are scheduled ahead of the clock from fixed material
 * in mix.ts; four families of sound effects are shaped on demand.
 *
 * Autoplay: browsers refuse to start an AudioContext before a gesture, and
 * Android's WebView is stricter still. `unlock()` is therefore called from the
 * first pointer or key event, and again whenever the page becomes visible; the
 * requested bed is remembered and starts the moment the context is running.
 */

import { loadSettings, type SettingsValues } from '../game/settings';
import {
  BAR_BEATS,
  BEDS,
  audioLevels,
  bedForScene,
  midiToHz,
  perceptible,
  secondsPerBeat,
  type MusicBed,
} from './mix';

export type Sfx =
  | 'tap'
  | 'select'
  | 'build'
  | 'deny'
  | 'hit'
  | 'coin'
  | 'march'
  | 'victory';

const LOOKAHEAD_MS = 90;
const SCHEDULE_AHEAD = 0.7;

type Ctor = new () => AudioContext;

function contextCtor(): Ctor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { AudioContext?: Ctor; webkitAudioContext?: Ctor };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private wind: AudioBuffer | null = null;
  private ambienceNode: { src: AudioBufferSourceNode; gain: GainNode } | null = null;

  private levels = audioLevels(loadSettings());
  private bed: MusicBed = 'none';
  /** Bed that should be playing once the context is unlocked. */
  private wanted: MusicBed = 'menu';

  private timer: ReturnType<typeof setInterval> | null = null;
  private nextStepTime = 0;
  private step = 0;
  private droneNodes: Array<{ osc: OscillatorNode; gain: GainNode }> = [];
  private bedFade = 0.6;
  private unlockedOnce = false;

  get isRunning(): boolean {
    return this.ctx !== null && this.ctx.state === 'running';
  }

  /** Read-only snapshot for the QA handle and the preview checks. */
  debug(): {
    state: string;
    bed: MusicBed;
    wanted: MusicBed;
    musicGain: number;
    sfxGain: number;
    ambienceGain: number;
    masterGain: number;
    scheduled: boolean;
  } {
    return {
      state: this.ctx?.state ?? 'none',
      bed: this.bed,
      wanted: this.wanted,
      musicGain: this.musicBus?.gain.value ?? 0,
      sfxGain: this.sfxBus?.gain.value ?? 0,
      ambienceGain: this.ambienceNode?.gain.gain.value ?? 0,
      masterGain: this.master?.gain.value ?? 0,
      scheduled: this.timer !== null,
    };
  }

  /** The bed currently scheduled, for the QA handle and the docs. */
  get currentBed(): MusicBed {
    return this.bed;
  }

  /**
   * Create or resume the context. Safe to call on every gesture: after the
   * first success it costs one state check.
   */
  unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const Ctor = contextCtor();
      if (!Ctor) return;
      try {
        this.ctx = new Ctor();
      } catch {
        return;
      }
      this.build();
    }
    const ctx = this.ctx;
    if (ctx.state === 'suspended') void ctx.resume();
    if (!this.unlockedOnce && ctx.state !== 'closed') {
      this.unlockedOnce = true;
      // Apply whatever was stored before the first gesture.
      this.applyLevels();
      this.setBed(this.wanted);
      this.startScheduler();
    }
  }

  /** Wire gains once per context. The graph never changes shape afterwards. */
  private build(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    this.master = ctx.createGain();
    this.master.gain.value = this.levels.muted ? 0 : 0.9;
    this.master.connect(ctx.destination);

    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = perceptible(this.levels.music) * 0.62;
    this.musicBus.connect(this.master);

    // A short feedback delay shared by the music bed: enough space to sound
    // like a hall, short enough that it never smears the rhythm.
    const delay = ctx.createDelay(1);
    delay.delayTime.value = 0.33;
    const feedback = ctx.createGain();
    feedback.gain.value = 0.26;
    const wet = ctx.createGain();
    wet.gain.value = 0.22;
    this.musicBus.connect(delay);
    delay.connect(feedback);
    feedback.connect(delay);
    delay.connect(wet);
    wet.connect(this.master);

    this.sfxBus = ctx.createGain();
    this.sfxBus.gain.value = perceptible(this.levels.effects) * 0.85;
    this.sfxBus.connect(this.master);

    this.noise = this.makeNoise(ctx);
    this.wind = this.makeWind(ctx);
  }

  private makeNoise(ctx: AudioContext): AudioBuffer {
    const len = Math.floor(ctx.sampleRate * 0.6);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    // Deterministic white noise: a sine hash, not Math.random, so the same
    // buffer every session.
    for (let i = 0; i < len; i++) {
      const t = i / ctx.sampleRate;
      data[i] = (Math.sin(t * 12113.7) * 0.6 + Math.sin(t * 9137.3) * 0.4) * (1 - i / len);
    }
    return buf;
  }

  /** Two seconds of soft breathing noise, looped under the map bed. */
  private makeWind(ctx: AudioContext): AudioBuffer {
    const len = Math.floor(ctx.sampleRate * 2);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const t = i / ctx.sampleRate;
      const swell = 0.6 + 0.4 * Math.sin(t * 0.9);
      data[i] = (Math.sin(t * 731.3) * 0.5 + Math.sin(t * 1103.9) * 0.3 + Math.sin(t * 241.7) * 0.2) * swell;
    }
    return buf;
  }

  // ------------------------------------------------------------- settings

  applySettings(values: SettingsValues): void {
    this.levels = audioLevels(values);
    this.applyLevels();
    // Ambience follows its own switch without waiting for a bed change.
    if (!this.levels.ambience) this.stopAmbience();
    else if (this.ctx && this.bed !== 'none' && this.bed !== 'menu' && !this.ambienceNode) {
      this.startAmbience(this.bed);
    }
    if (this.ctx && this.levels.music > 0 && this.wanted !== 'none') {
      // Turning music on after it was off needs a running scheduler.
      this.setBed(this.wanted);
    }
  }

  private applyLevels(): void {
    const ctx = this.ctx;
    if (!ctx || !this.master || !this.musicBus || !this.sfxBus) return;
    const now = ctx.currentTime;
    // Linear ramps, not setTargetAtTime: a muted bus must reach a true zero so
    // "Music off" is actually silent rather than -70 dB and creeping.
    for (const [param, target] of [
      [this.master.gain, this.levels.muted ? 0 : 0.9],
      [this.musicBus.gain, perceptible(this.levels.music) * 0.62],
      [this.sfxBus.gain, perceptible(this.levels.effects) * 0.85],
    ] as Array<[AudioParam, number]>) {
      param.cancelScheduledValues(now);
      param.setValueAtTime(param.value, now);
      param.linearRampToValueAtTime(target, now + 0.14);
    }
  }

  // ----------------------------------------------------------------- music

  /** Ask for a bed. Starts immediately if unlocked, otherwise remembered. */
  setBed(bed: MusicBed): void {
    this.wanted = bed;
    if (!this.ctx) return;
    if (bed === this.bed) {
      if (bed !== 'none' && !this.timer) this.startScheduler();
      return;
    }
    this.stopBed();
    this.bed = bed;
    if (bed === 'none' || this.levels.music <= 0) return;
    this.startBed(bed);
  }

  /** Route by screen name; called from the router listener. */
  setScene(scene: string | null): void {
    this.setBed(bedForScene(scene));
  }

  private startBed(bed: Exclude<MusicBed, 'none'>): void {
    const ctx = this.ctx;
    if (!ctx || !this.musicBus) return;
    const plan = BEDS[bed];
    this.droneNodes = plan.drone.map((midi, i) => {
      const osc = ctx.createOscillator();
      osc.type = i === 0 ? 'sawtooth' : 'triangle';
      osc.frequency.value = midiToHz(midi);
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 340;
      filter.Q.value = 0.4;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      gain.gain.setTargetAtTime(i === 0 ? 0.085 : 0.05, ctx.currentTime, this.bedFade);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.musicBus!);
      osc.start();
      return { osc, gain };
    });
    this.startAmbience(bed);
    this.step = 0;
    this.nextStepTime = ctx.currentTime + 0.08;
    this.startScheduler();
  }

  private startAmbience(bed: Exclude<MusicBed, 'none'>): void {
    const ctx = this.ctx;
    this.stopAmbience();
    if (!ctx || !this.musicBus || !this.wind) return;
    if (bed === 'menu' || !this.levels.ambience) return;
    const src = ctx.createBufferSource();
    src.buffer = this.wind;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 520;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    gain.gain.setTargetAtTime(0.018, ctx.currentTime, 1.2);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicBus);
    src.start();
    this.ambienceNode = { src, gain };
  }

  private stopAmbience(): void {
    const ctx = this.ctx;
    const node = this.ambienceNode;
    if (!ctx || !node) return;
    node.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.25);
    try {
      node.src.stop(ctx.currentTime + 1.2);
    } catch {
      // Already stopped.
    }
    this.ambienceNode = null;
  }

  private stopBed(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    this.stopAmbience();
    for (const { osc, gain } of this.droneNodes) {
      gain.gain.cancelScheduledValues(ctx.currentTime);
      gain.gain.setTargetAtTime(0, ctx.currentTime, 0.18);
      const stopAt = ctx.currentTime + 0.9;
      try {
        osc.stop(stopAt);
      } catch {
        // Already stopped.
      }
    }
    this.droneNodes = [];
  }

  private startScheduler(): void {
    if (this.timer || typeof setInterval === 'undefined') return;
    this.timer = setInterval(() => this.tick(), LOOKAHEAD_MS);
  }

  private stopScheduler(): void {
    if (!this.timer) return;
    clearInterval(this.timer);
    this.timer = null;
  }

  /**
   * Schedule everything that falls inside the lookahead window. Notes are placed
   * on the audio clock, not a timer, so timing does not drift with frame rate.
   */
  private tick(): void {
    const ctx = this.ctx;
    if (!ctx || this.bed === 'none' || this.levels.music <= 0) return;
    const plan = BEDS[this.bed];
    const beat = secondsPerBeat(plan.bpm);
    const barSeconds = beat * BAR_BEATS;
    while (this.nextStepTime < ctx.currentTime + SCHEDULE_AHEAD) {
      const local = this.step % BAR_BEATS;
      const t = this.nextStepTime;
      // Melody notes are quantised to whole/half beats.
      for (const note of plan.melody) {
        if (Math.abs(note.beat - local) < 0.001) {
          this.pluck(midiToHz(note.midi), t, note.length * beat, note.vel, plan.tone);
        }
      }
      if (plan.drums.includes(local)) {
        this.drum(t, local % 4 === 0 ? 0.5 : 0.22);
      }
      this.step += 1;
      this.nextStepTime += beat;
      if (local === BAR_BEATS - 1) this.nextStepTime += 0; // keep the grid exact
      if (t - ctx.currentTime > barSeconds) break; // safety against clock jumps
    }
  }

  private pluck(freq: number, at: number, dur: number, vel: number, tone: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.musicBus) return;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, at);
    // A second, quieter saw an octave up gives the pluck some edge.
    const upper = ctx.createOscillator();
    upper.type = 'sine';
    upper.frequency.setValueAtTime(freq * 2, at);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(tone, at);
    filter.frequency.exponentialRampToValueAtTime(Math.max(240, tone * 0.35), at + dur);
    const gain = ctx.createGain();
    const peak = Math.max(0.0001, vel * 0.16);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(peak, at + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + Math.max(0.12, dur * 0.9));
    const upperGain = ctx.createGain();
    upperGain.gain.value = 0.25;
    osc.connect(filter);
    upper.connect(upperGain);
    upperGain.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicBus);
    osc.start(at);
    upper.start(at);
    osc.stop(at + dur + 0.1);
    upper.stop(at + dur + 0.1);
  }

  private drum(at: number, vel: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.musicBus || !this.noise) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 180;
    filter.Q.value = 0.9;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(vel * 0.09, at + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.22);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicBus);
    src.start(at);
    src.stop(at + 0.3);
  }

  // ------------------------------------------------------------------- sfx

  /**
   * Play one short effect. Every family is built from oscillators and the
   * shared noise buffer, so there is nothing to load and nothing to leak.
   */
  sfx(name: Sfx): void {
    const ctx = this.ctx;
    if (!ctx || !this.sfxBus) return;
    if (this.levels.effects <= 0) return;
    const at = ctx.currentTime;
    switch (name) {
      case 'tap':
        // Every button answers. Interface ticks add a brighter harmonic on top
        // for players who want the click to be unmistakable.
        this.blip(at, 1040, 0.04, this.levels.ticks ? 0.16 : 0.07, 'sine', 2600);
        if (this.levels.ticks) this.blip(at + 0.03, 1560, 0.05, 0.1, 'sine', 3200);
        break;
      case 'select':
        this.blip(at, midiToHz(74), 0.09, 0.22, 'triangle', 1800);
        this.blip(at + 0.055, midiToHz(81), 0.12, 0.16, 'triangle', 2400);
        break;
      case 'build':
        this.thud(at, 96, 0.28, 0.34);
        this.noiseHit(at + 0.02, 700, 0.18, 0.18);
        break;
      case 'deny':
        this.blip(at, midiToHz(52), 0.14, 0.2, 'square', 700);
        this.blip(at + 0.09, midiToHz(49), 0.16, 0.16, 'square', 600);
        break;
      case 'hit':
        this.noiseHit(at, 1400, 0.16, 0.34);
        this.thud(at, 68, 0.3, 0.4);
        break;
      case 'coin':
        this.blip(at, midiToHz(88), 0.07, 0.16, 'sine', 4000);
        this.blip(at + 0.07, midiToHz(95), 0.12, 0.14, 'sine', 4200);
        break;
      case 'march':
        this.noiseHit(at, 300, 0.35, 0.16);
        this.thud(at + 0.12, 76, 0.22, 0.22);
        break;
      case 'victory': {
        const notes = [74, 77, 81, 86];
        notes.forEach((m, i) => this.blip(at + i * 0.13, midiToHz(m), 0.4, 0.2, 'triangle', 3200));
        break;
      }
    }
  }

  private blip(at: number, freq: number, dur: number, vel: number, type: OscillatorType, cutoff: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.sfxBus) return;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, at);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, vel * 0.3), at + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxBus);
    osc.start(at);
    osc.stop(at + dur + 0.02);
  }

  private thud(at: number, freq: number, dur: number, vel: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.sfxBus) return;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq * 1.6, at);
    osc.frequency.exponentialRampToValueAtTime(freq, at + dur * 0.5);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, vel * 0.34), at + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    osc.connect(gain);
    gain.connect(this.sfxBus);
    osc.start(at);
    osc.stop(at + dur + 0.02);
  }

  private noiseHit(at: number, cutoff: number, dur: number, vel: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.sfxBus || !this.noise) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = cutoff;
    filter.Q.value = 1.1;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, vel * 0.3), at + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxBus);
    src.start(at);
    src.stop(at + dur + 0.02);
  }

  /**
   * Measure the master bus for a short window and return peak RMS.
   *
   * Used by the preview checks and the QA handle to prove the graph is making
   * sound rather than merely existing: an oscillator that was never started
   * reads 0 here.
   */
  async probe(ms = 500): Promise<number> {
    const ctx = this.ctx;
    if (!ctx || !this.master) return 0;
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 2048;
    this.master.connect(analyser);
    const buf = new Float32Array(analyser.fftSize);
    const until = performance.now() + ms;
    let peak = 0;
    await new Promise<void>((resolve) => {
      const read = (): void => {
        analyser.getFloatTimeDomainData(buf);
        for (let i = 0; i < buf.length; i++) peak = Math.max(peak, Math.abs(buf[i]!));
        if (performance.now() < until) requestAnimationFrame(read);
        else resolve();
      };
      read();
    });
    this.master.disconnect(analyser);
    return peak;
  }

  /** Suspend when the app goes to the background; resume on return. */
  setVisible(visible: boolean): void {
    const ctx = this.ctx;
    if (!ctx) return;
    if (!visible) {
      this.stopScheduler();
      void ctx.suspend();
    } else {
      void ctx.resume();
      if (this.wanted !== 'none') this.startScheduler();
    }
  }
}

export const audio = new AudioEngine();

/**
 * Calls to make once, at boot: attach the gesture listeners the autoplay policy
 * requires, and route music by screen. Idempotent, so a HMR reload is safe.
 */
export function installAudio(scene: () => string | null, applyOnBoot = true): void {
  if (typeof window === 'undefined') return;
  const w = window as unknown as { __fceAudioInstalled?: boolean };
  if (applyOnBoot) audio.applySettings(loadSettings());
  if (w.__fceAudioInstalled) return;
  w.__fceAudioInstalled = true;

  const unlock = (): void => audio.unlock();
  window.addEventListener('pointerdown', unlock, { capture: true, passive: true });
  window.addEventListener('keydown', unlock, { capture: true });
  window.addEventListener('touchend', unlock, { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => {
    audio.setVisible(document.visibilityState === 'visible');
  });
  // iOS/Android webviews can fire pageshow after a freeze.
  window.addEventListener('pageshow', () => audio.unlock());
  audio.setScene(scene());
}
