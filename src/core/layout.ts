/**
 * Layout: the single source of geometry truth for the whole app.
 *
 * Design model
 * ------------
 * The UI is authored against a fixed design WIDTH (1080) and a *fluid* height.
 * Width is fixed so text and icon sizes never change with the device; height
 * follows the real screen aspect ratio so the canvas maps 1:1 onto the screen
 * with no letterboxing and no black bars.
 *
 *   scale   = cssWidth / 1080
 *   logicalH = cssHeight / scale        (e.g. 2340 on a 19.5:9 phone)
 *
 * Every rect in the app is computed from these three are:
 *   1. safe-area insets (notch / gesture bar), in logical px
 *   2. the vertical split: HUD 15% | map 45% | thumb tray 40%
 *   3. the content box inside the insets
 *
 * Because `logicalH` is a live getter on the shared Layout object, scenes read
 * the current value every frame and simply reflow on rotation or resize.
 */

import type { Rect, SafeAreaInsets } from './theme';
import { ZERO_INSETS } from './theme';

export const DESIGN_WIDTH = 1080;

export interface LayoutMetrics {
  cssWidth: number;
  cssHeight: number;
  dpr: number;
  /** CSS px per design unit. */
  scale: number;
  /** Design-space height for this screen. Changes on resize. */
  logicalH: number;
  insets: SafeAreaInsets;
}

/** Fractions of the logical height. */
export const SPLIT = {
  hud: 0.15,
  map: 0.45,
  tray: 0.4,
} as const;

export class Layout {
  metrics: LayoutMetrics;
  /** Bumped whenever geometry changes so cached rects can invalidate. */
  revision = 0;
  private listeners: Array<() => void> = [];

  constructor() {
    this.metrics = this.compute();
  }

  private compute(): LayoutMetrics {
    // Headless (tests, data checks) has no window: use a reference phone.
    if (typeof window === 'undefined') {
      const cssWidth = 390;
      const cssHeight = 844;
      const scale = cssWidth / DESIGN_WIDTH;
      return {
        cssWidth,
        cssHeight,
        dpr: 1,
        scale,
        logicalH: Math.round((cssHeight / scale) * 100) / 100,
        insets: ZERO_INSETS,
      };
    }
    const cssWidth = Math.max(1, window.innerWidth);
    const cssHeight = Math.max(1, window.innerHeight);
    const dpr = Math.min(Math.max(window.devicePixelRatio || 1, 1), 3);
    const scale = cssWidth / DESIGN_WIDTH;
    return {
      cssWidth,
      cssHeight,
      dpr,
      scale,
      logicalH: Math.round((cssHeight / scale) * 100) / 100,
      insets: this.readInsets(),
    };
  }

  /** Safe-area padding comes from CSS env() applied to #dom-layer. */
  private readInsets(): SafeAreaInsets {
    if (typeof document === 'undefined') return ZERO_INSETS;
    const probe = document.getElementById('dom-layer');
    if (!probe) return ZERO_INSETS;
    const style = getComputedStyle(probe);
    const px = (v: string): number => {
      const n = Number.parseFloat(v);
      return Number.isFinite(n) ? Math.max(0, n) : 0;
    };
    const scale = this.metrics?.scale ?? 1;
    // CSS px -> design units.
    return {
      top: px(style.paddingTop) / scale,
      right: px(style.paddingRight) / scale,
      bottom: px(style.paddingBottom) / scale,
      left: px(style.paddingLeft) / scale,
    };
  }

  /** Re-read the window and safe areas. Fires listeners when it changed. */
  refresh(): void {
    const next = this.compute();
    const prev = this.metrics;
    const changed =
      next.cssWidth !== prev.cssWidth ||
      next.cssHeight !== prev.cssHeight ||
      next.dpr !== prev.dpr ||
      Math.abs(next.logicalH - prev.logicalH) > 0.5;
    this.metrics = next;
    if (changed) {
      this.revision += 1;
      for (const fn of this.listeners) fn();
    }
  }

  onChange(fn: () => void): void {
    this.listeners.push(fn);
  }

  /** Live logical height for this screen. Use instead of a constant. */
  get height(): number {
    return this.metrics.logicalH;
  }

  get width(): number {
    return DESIGN_WIDTH;
  }

  get insets(): SafeAreaInsets {
    return this.metrics.insets;
  }

  /** Top of the usable area, below the status bar / notch. */
  get top(): number {
    return this.metrics.insets.top;
  }

  /** Bottom of the usable area, above the gesture bar. */
  get bottom(): number {
    return this.height - this.metrics.insets.bottom;
  }

  /** The 15% status band. Nothing interactive lives here. */
  get hudRect(): Rect {
    return { x: 0, y: 0, w: this.width, h: this.height * SPLIT.hud };
  }

  /** The 40% thumb tray, flush to the gesture area. */
  get trayRect(): Rect {
    const h = this.height * SPLIT.tray;
    return { x: 0, y: this.height - h, w: this.width, h };
  }

  /** The 45% interactive map/view band between HUD and tray. */
  get stageRect(): Rect {
    const layout = this;
    const top = layout.hudRect.h;
    const bottom = layout.trayRect.y;
    return { x: 0, y: top, w: this.width, h: Math.max(1, bottom - top) };
  }

  /** Inner content box: insets applied, with a comfortable gutter. */
  get contentRect(): Rect {
    const gutter = 28;
    return {
      x: this.metrics.insets.left + gutter,
      y: this.top + gutter,
      w: this.width - this.metrics.insets.left - this.metrics.insets.right - gutter * 2,
      h: Math.max(1, this.bottom - this.top - gutter * 2),
    };
  }

  /** Convert a client-space point to design space. */
  clientToDesign(clientX: number, clientY: number, rect: DOMRect): { x: number; y: number } {
    const s = this.metrics.scale;
    return { x: (clientX - rect.left) / s, y: (clientY - rect.top) / s };
  }
}

/**
 * Process-wide layout. main.ts creates the canvas from the same instance and
 * calls syncLayoutTokens() from the resize handler, which keeps the theme
 * tokens in step without importing theme here (that would be a cycle).
 */
export const layout = new Layout();
