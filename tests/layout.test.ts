/**
 * Pass 1 acceptance: every interactive rect on the main screens must be at
 * least 44 CSS px tall on the smallest supported phone (360x640 => scale
 * 1/3), i.e. >= 132 design units.
 */
import { describe, it, expect } from 'vitest';

// Headless has no window; theme falls back to a reference phone. The tap-target
// rule is expressed in design units, which is screen-independent.


import { LOGICAL_HEIGHT, LOGICAL_WIDTH } from '../src/core/theme';
import { mapHudLayout } from '../src/ui/mapHud';
import { tabRect } from '../src/ui/cityTray';

const MIN_DESIGN = 132; // 44 CSS px at scale 1/3

describe('tap targets on the smallest supported phone', () => {
  it('design space is 1080 wide and tall enough to lay out', () => {
    expect(LOGICAL_WIDTH).toBe(1080);
    expect(LOGICAL_HEIGHT).toBeGreaterThan(1600);
  });

  it('map HUD buttons are at least 44 CSS px tall', () => {
    const l = mapHudLayout();
    const targets = {
      menu: l.menu,
      play: l.play,
      speed1: l.speed1,
      speed2: l.speed2,
      ...Object.fromEntries(l.tabs.map((r, i) => [`tab${i}`, r])),
    };
    for (const [name, r] of Object.entries(targets)) {
      expect(r.h, `${name} height`).toBeGreaterThanOrEqual(MIN_DESIGN);
      expect(r.w, `${name} width`).toBeGreaterThanOrEqual(MIN_DESIGN);
    }
  });

  it('city tray tabs are at least 44 CSS px tall', () => {
    for (let i = 0; i < 4; i++) {
      const r = tabRect(i);
      expect(r.h, `tab ${i}`).toBeGreaterThanOrEqual(MIN_DESIGN);
      expect(r.w, `tab ${i} width`).toBeGreaterThanOrEqual(176);
    }
  });
});
