/**
 * Scroll physics shared by every long list.
 *
 * Three screens had each written their own inertia and rubber-band code with
 * slightly different constants (0.32, 0.34, 0.30), so dragging past the end of
 * the settings list felt different from dragging past the end of a story.
 *
 * This module is pure: give it a scroll position, a velocity and a frame time,
 * and it returns the next position. No canvas, no clock, no scene state — so it
 * can be tested by stepping it in a loop, which is exactly how the spring is
 * supposed to be verified.
 */

export interface ScrollState {
  /** Current offset in logical pixels. May sit outside [0, max] while rubber-banding. */
  scroll: number;
  /** Pixels per frame at 60 fps. */
  velocity: number;
}

export interface ScrollTuning {
  /** How far past an end a drag can pull, as a fraction of the drag distance. */
  tension: number;
  /** Spring rate per 60 fps frame while outside the bounds. */
  spring: number;
  /** Velocity retained per 60 fps frame during inertia. */
  friction: number;
  /** Velocity below this is treated as stopped. */
  minVelocity: number;
  /** Position within this distance of an edge snaps to it. */
  snap: number;
  /** Frame multiplier is capped so a stalled tab cannot throw the list. */
  maxFrames: number;
}

export const SCROLL_TUNING: ScrollTuning = {
  tension: 0.34,
  spring: 0.16,
  friction: 0.93,
  minVelocity: 0.02,
  snap: 0.4,
  maxFrames: 3,
};

/** Visual pull past an edge. Never past 35% of the drag, so it cannot run away. */
export function rubberBand(raw: number, max: number, tension = SCROLL_TUNING.tension): number {
  const limit = Math.max(0, max);
  if (raw < 0) return raw * tension;
  if (raw > limit) return limit + (raw - limit) * tension;
  return raw;
}

/** How far past the nearest edge a position sits, or 0 when inside. */
export function overflowOf(scroll: number, max: number): number {
  if (scroll < 0) return -scroll;
  if (scroll > max) return scroll - max;
  return 0;
}

export interface ScrollStep extends ScrollState {
  /** True when the list has come to rest; callers can skip repainting. */
  settled: boolean;
}

/**
 * Advance one frame.
 *
 * Outside the bounds the spring pulls back toward the edge and inertia is
 * killed, so an overscroll always returns. Inside the bounds the list coasts and
 * loses velocity to friction. A fling that reaches an edge stops there rather
 * than bouncing on its own; only a drag can create overscroll.
 */
export function stepScroll(
  state: ScrollState,
  max: number,
  dtMs: number,
  tuning: ScrollTuning = SCROLL_TUNING,
): ScrollStep {
  const limit = Math.max(0, max);
  const frames = Math.min(tuning.maxFrames, Math.max(0, dtMs) / 16.667);
  let scroll = state.scroll;
  let velocity = state.velocity;

  if (frames <= 0) return { scroll, velocity, settled: false };

  if (scroll < 0 || scroll > limit) {
    const target = scroll < 0 ? 0 : limit;
    // Spring and damping are raised to the frame count, so a 30 fps device
    // with a long frame settles over the same wall-clock time as a 120 fps one.
    const pull = 1 - Math.pow(1 - tuning.spring, frames);
    scroll += (target - scroll) * pull;
    velocity *= Math.pow(0.82, frames);
    const arrived = Math.abs(target - scroll) < tuning.snap;
    if (arrived) {
      scroll = target;
      velocity = 0;
    }
    return { scroll, velocity, settled: arrived };
  }

  if (Math.abs(velocity) > tuning.minVelocity) {
    scroll += velocity * frames;
    velocity *= Math.pow(tuning.friction, frames);
    if (scroll < 0) {
      scroll = 0;
      velocity = 0;
    } else if (scroll > limit) {
      scroll = limit;
      velocity = 0;
    }
    return { scroll, velocity, settled: false };
  }

  // Inside the bounds and out of momentum: pin to the nearest edge if the
  // content shrank (a tab switch can leave scroll beyond the new maximum).
  if (scroll > limit) scroll = limit;
  return { scroll, velocity: 0, settled: true };
}

/** Clamp a scroll offset without any spring, for layout changes. */
export function clampScroll(scroll: number, max: number): number {
  return Math.max(0, Math.min(Math.max(0, max), scroll));
}

/**
 * Velocity from a drag, in pixels per frame. The scene divides the drag
 * distance by its own sampling interval; the clamp stops a single jittery
 * pointer sample from becoming a launch.
 */
export function flingVelocity(dy: number, samples: number, cap = 90): number {
  if (samples <= 0) return 0;
  return Math.max(-cap, Math.min(cap, -dy / samples));
}
