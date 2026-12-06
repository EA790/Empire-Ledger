import { describe, expect, it } from 'vitest';
import {
  SLIDER_MAX,
  SLIDER_MIN,
  SLIDER_STEPS,
  sliderStepFromYear,
  yearFromSliderStep,
} from '../src/scenes/ModeSelect';

/**
 * The era slider claims to span 8000 BCE to 2026 CE. These tests pin the ends
 * of the step space, because an off-by-one here showed up as "2027 CE" on
 * screen at the far right of the track.
 */
describe('era slider range', () => {
  it('spans 8000 BCE to 2026 CE', () => {
    expect(SLIDER_MIN).toBe(-8000);
    expect(SLIDER_MAX).toBe(2026);
  });

  it('maps the first step to 8000 BCE and the last to 2026 CE', () => {
    expect(yearFromSliderStep(0)).toBe(-8000);
    expect(yearFromSliderStep(SLIDER_STEPS)).toBe(2026);
  });

  it('never produces a year past the ends, even for out-of-range steps', () => {
    expect(yearFromSliderStep(-50)).toBe(-8000);
    expect(yearFromSliderStep(SLIDER_STEPS + 50)).toBe(2026);
  });

  it('round-trips every year on the track', () => {
    // Walk the whole track, not a sample: the skip over year zero is exactly
    // where an off-by-one hides.
    const seen = new Set<number>();
    for (let step = 0; step <= SLIDER_STEPS; step++) {
      const year = yearFromSliderStep(step);
      seen.add(year);
      expect(sliderStepFromYear(year), `year ${year}`).toBe(step);
    }
    expect(seen.size).toBe(SLIDER_STEPS + 1);
    expect(seen.has(0)).toBe(false);
  });

  it('has one step per year, with no duplicated step for 1 CE', () => {
    // 8000 BCE years + 2026 CE years, minus the absent year zero, minus one
    // because the first step is zero.
    expect(SLIDER_STEPS).toBe(SLIDER_MAX - SLIDER_MIN - 1);
    expect(yearFromSliderStep(8000)).toBe(1);
    expect(yearFromSliderStep(7999)).toBe(-1);
    expect(sliderStepFromYear(0)).toBe(8000);
  });
});
