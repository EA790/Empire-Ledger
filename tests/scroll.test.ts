import { describe, expect, it } from 'vitest';
import {
  SCROLL_TUNING,
  clampScroll,
  flingVelocity,
  overflowOf,
  rubberBand,
  stepScroll,
  type ScrollState,
} from '../src/ui/scroll';

const frame = 16.667;

/** Run the physics to rest, returning how many frames it took (cap 600). */
function settle(state: ScrollState, max: number, dt = frame): { frames: number; state: ScrollState } {
  let frames = 0;
  let current = state;
  while (frames < 600) {
    const next = stepScroll(current, max, dt);
    frames += 1;
    current = { scroll: next.scroll, velocity: next.velocity };
    if (next.settled) break;
  }
  return { frames, state: current };
}

describe('rubber band', () => {
  it('leaves in-range offsets untouched', () => {
    expect(rubberBand(0, 100)).toBe(0);
    expect(rubberBand(50, 100)).toBe(50);
    expect(rubberBand(100, 100)).toBe(100);
  });

  it('pulls past either edge by the tension fraction only', () => {
    expect(rubberBand(-100, 500)).toBeCloseTo(-34);
    expect(rubberBand(600, 500)).toBeCloseTo(534);
  });

  it('cannot run away even for an absurd drag', () => {
    const pulled = rubberBand(100000, 500);
    expect(pulled).toBeLessThan(500 + 100000 * 0.35);
  });

  it('handles an empty list', () => {
    expect(rubberBand(-40, 0)).toBeCloseTo(-13.6);
    expect(rubberBand(40, 0)).toBeCloseTo(13.6);
  });

  it('reports how far past an edge a position sits', () => {
    expect(overflowOf(-12, 100)).toBe(12);
    expect(overflowOf(120, 100)).toBe(20);
    expect(overflowOf(50, 100)).toBe(0);
  });
});

describe('inertia', () => {
  it('coasts and then stops', () => {
    const { frames, state } = settle({ scroll: 0, velocity: 40 }, 2000);
    expect(frames).toBeGreaterThan(5);
    expect(state.scroll).toBeGreaterThan(0);
    expect(state.velocity).toBe(0);
  });

  it('never stops inside the list bounds on its own', () => {
    const { state } = settle({ scroll: 0, velocity: 12 }, 500);
    expect(state.scroll).toBeGreaterThan(0);
    expect(state.scroll).toBeLessThanOrEqual(500);
  });

  it('stops exactly at an edge instead of bouncing', () => {
    const { state } = settle({ scroll: 0, velocity: 80 }, 120);
    expect(state.scroll).toBe(120);
    expect(state.velocity).toBe(0);
  });

  it('scrolls backwards for negative velocity', () => {
    const { state } = settle({ scroll: 400, velocity: -30 }, 800);
    expect(state.scroll).toBeLessThan(400);
    expect(state.scroll).toBeGreaterThanOrEqual(0);
  });

  it('is frame-rate independent enough to look the same at 30 and 120 fps', () => {
    const at60 = settle({ scroll: 0, velocity: 30 }, 4000, frame).state.scroll;
    const at30 = settle({ scroll: 0, velocity: 30 }, 4000, 33.334).state.scroll;
    expect(Math.abs(at60 - at30) / Math.max(1, at60)).toBeLessThan(0.35);
  });
});

describe('overscroll spring', () => {
  it('returns to the top from above it', () => {
    const { frames, state } = settle({ scroll: -120, velocity: 0 }, 800);
    expect(state.scroll).toBe(0);
    expect(frames).toBeLessThan(120);
  });

  it('returns to the bottom from below it', () => {
    const { state } = settle({ scroll: 900, velocity: 0 }, 800);
    expect(state.scroll).toBe(800);
  });

  it('kills inertia while out of bounds so the release settles', () => {
    const once = stepScroll({ scroll: -60, velocity: 50 }, 400, frame);
    expect(once.velocity).toBeLessThan(50);
    expect(once.scroll).toBeGreaterThan(-60);
  });

  it('snaps to the edge rather than creeping forever', () => {
    let state: ScrollState = { scroll: -1, velocity: 0 };
    for (let i = 0; i < 200; i++) state = stepScroll(state, 100, frame);
    expect(state.scroll).toBe(0);
  });
});

describe('guards', () => {
  it('does not move for a zero-length frame', () => {
    const out = stepScroll({ scroll: 25, velocity: 40 }, 100, 0);
    expect(out.scroll).toBe(25);
    expect(out.velocity).toBe(40);
  });

  it('caps a huge frame time so a backgrounded tab cannot fling the list', () => {
    const out = stepScroll({ scroll: 0, velocity: 60 }, 5000, 4000);
    expect(out.scroll).toBeLessThanOrEqual(60 * SCROLL_TUNING.maxFrames);
  });

  it('reports settled when there is nothing to do', () => {
    expect(stepScroll({ scroll: 10, velocity: 0 }, 100, frame).settled).toBe(true);
  });

  it('springs back when the list shrank under the scroll position', () => {
    const { frames, state } = settle({ scroll: 500, velocity: 0 }, 200);
    expect(state.scroll).toBe(200);
    expect(frames).toBeLessThan(200);
  });

  it('clamps without springing when layout changes', () => {
    expect(clampScroll(-20, 100)).toBe(0);
    expect(clampScroll(150, 100)).toBe(100);
    expect(clampScroll(50, -10)).toBe(0);
  });
});

describe('fling velocity', () => {
  it('converts an upward drag into forward scroll', () => {
    expect(flingVelocity(-80, 8)).toBe(10);
  });

  it('ignores zero samples and caps wild ones', () => {
    expect(flingVelocity(-80, 0)).toBe(0);
    expect(flingVelocity(-100000, 1)).toBe(90);
    expect(flingVelocity(100000, 1)).toBe(-90);
  });
});
