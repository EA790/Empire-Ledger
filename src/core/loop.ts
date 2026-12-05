/**
 * Fixed-timestep loop with render interpolation.
 * Update runs at a stable 60 Hz regardless of refresh rate; render runs once
 * per animation frame with alpha = accumulator / step.
 */

export const FIXED_STEP_MS = 1000 / 60;
const MAX_FRAME_MS = 250;
const MAX_STEPS_PER_FRAME = 5;

export interface LoopHooks {
  update(dtMs: number): void;
  render(alpha: number): void;
}

export class GameLoop {
  private hooks: LoopHooks;
  private rafId = 0;
  private last = 0;
  private accumulator = 0;
  private running = false;
  private fpsSamples: number[] = [];
  private currentFps = 0;

  constructor(hooks: LoopHooks) {
    this.hooks = hooks;
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    this.accumulator = 0;
    const tick = (now: number) => {
      if (!this.running) return;
      this.rafId = requestAnimationFrame(tick);
      this.frame(now);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  stop(): void {
    this.running = false;
    if (this.rafId) cancelAnimationFrame(this.rafId);
    this.rafId = 0;
  }

  get fps(): number {
    return this.currentFps;
  }

  private frame(now: number): void {
    let delta = now - this.last;
    this.last = now;
    if (delta < 0) delta = 0;
    if (delta > MAX_FRAME_MS) delta = MAX_FRAME_MS;

    this.sampleFps(delta);

    this.accumulator += delta;
    let steps = 0;
    while (this.accumulator >= FIXED_STEP_MS && steps < MAX_STEPS_PER_FRAME) {
      this.hooks.update(FIXED_STEP_MS);
      this.accumulator -= FIXED_STEP_MS;
      steps++;
    }
    // If we hit the step cap, drop the backlog so we never spiral.
    if (steps === MAX_STEPS_PER_FRAME) this.accumulator = 0;

    const alpha = this.accumulator / FIXED_STEP_MS;
    this.hooks.render(alpha);
  }

  private sampleFps(deltaMs: number): void {
    if (deltaMs <= 0) return;
    this.fpsSamples.push(1000 / deltaMs);
    if (this.fpsSamples.length > 30) this.fpsSamples.shift();
    const total = this.fpsSamples.reduce((a, b) => a + b, 0);
    this.currentFps = total / this.fpsSamples.length;
  }
}
