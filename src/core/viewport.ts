/**
 * Viewport: owns the canvas backing store.
 *
 * The canvas fills the window exactly (edge to edge). The design space is
 * 1080 units wide, scaled to the CSS width, with a height that follows the
 * real aspect ratio. One unit of design space therefore equals exactly
 * `scale` CSS pixels and `scale * dpr` device pixels in both axes - no
 * letterboxing, no black bars, and pointer mapping is a single division.
 */

import { layout } from './layout';
import { DESIGN_WIDTH } from './layout';
import type { SafeAreaInsets } from './theme';

export type FitMode = 'fill';

export interface ViewportMetrics {
  cssWidth: number;
  cssHeight: number;
  backingWidth: number;
  backingHeight: number;
  deviceScale: number;
  /** design units -> CSS px. */
  viewScale: number;
  /** Design-space width/height. */
  logicalWidth: number;
  logicalHeight: number;
  fit: FitMode;
  insets: SafeAreaInsets;
}

export class Viewport {
  readonly canvas: HTMLCanvasElement;
  readonly ctx: CanvasRenderingContext2D;
  metrics: ViewportMetrics;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d', { alpha: false, desynchronized: true });
    if (!ctx) throw new Error('Canvas 2D context unavailable');
    this.ctx = ctx;
    this.metrics = this.measure();
    this.apply();
  }

  private measure(): ViewportMetrics {
    const m = layout.metrics;
    return {
      cssWidth: m.cssWidth,
      cssHeight: m.cssHeight,
      backingWidth: Math.round(m.cssWidth * m.dpr),
      backingHeight: Math.round(m.cssHeight * m.dpr),
      deviceScale: m.dpr,
      viewScale: m.scale,
      logicalWidth: DESIGN_WIDTH,
      logicalHeight: m.logicalH,
      fit: 'fill',
      insets: m.insets,
    };
  }

  private apply(): void {
    const m = this.metrics;
    this.canvas.width = m.backingWidth;
    this.canvas.height = m.backingHeight;
    this.canvas.style.width = '100%';
    this.canvas.style.height = '100%';
    // One transform for the whole frame: design units -> device pixels.
    const s = m.viewScale * m.deviceScale;
    this.ctx.setTransform(s, 0, 0, s, 0, 0);
  }

  /** Recompute after a resize/orientation change. */
  resize(): void {
    this.metrics = this.measure();
    this.apply();
  }

  /** Deprecated no-op kept so older call sites keep compiling. */
  setFit(_fit: FitMode): void {
    void _fit;
  }

  /** Called at the start of each frame: clears in device pixels. */
  beginFrame(): void {
    const { backingWidth, backingHeight } = this.metrics;
    this.ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.ctx.fillStyle = '#08070a';
    this.ctx.fillRect(0, 0, backingWidth, backingHeight);
    const s = this.metrics.viewScale * this.metrics.deviceScale;
    this.ctx.setTransform(s, 0, 0, s, 0, 0);
  }

  get visibleLogicalRect(): { x: number; y: number; w: number; h: number } {
    return { x: 0, y: 0, w: this.metrics.logicalWidth, h: this.metrics.logicalHeight };
  }

  /** Pointer position in design space. */
  clientToLogical(clientX: number, clientY: number): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    return layout.clientToDesign(clientX, clientY, rect);
  }

  safeInsetsLogical(): SafeAreaInsets {
    return this.metrics.insets;
  }
}
