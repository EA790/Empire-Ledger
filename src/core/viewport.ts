/**
 * Viewport: owns the canvas backing store and maps the fixed 1080x1920
 * logical design space onto whatever the device gives us.
 *
 * - deviceScale: physical pixels per CSS pixel (clamped for mid-range phones).
 * - viewScale: logical px -> CSS px, chosen to fit (contain) or fill (cover)
 *   the available box. The portrait frame is centred; in fill mode the extra
 *   overflow is cropped symmetrically.
 * - Safe-area insets from the DOM (env() values) are converted into logical px.
 */

import { LOGICAL_HEIGHT, LOGICAL_WIDTH, type SafeAreaInsets } from './theme';

export type FitMode = 'contain' | 'fill';

export interface ViewportMetrics {
  /** CSS pixels available to the app. */
  cssWidth: number;
  cssHeight: number;
  /** Physical pixels on the canvas backing store. */
  backingWidth: number;
  backingHeight: number;
  deviceScale: number;
  /** logical -> CSS scale factor. */
  viewScale: number;
  fit: FitMode;
  insets: SafeAreaInsets;
}

const MAX_PHYSICAL_HEIGHT = 3840;

export class Viewport {
  readonly canvas: HTMLCanvasElement;
  readonly ctx: CanvasRenderingContext2D;
  metrics: ViewportMetrics;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d', { alpha: false, desynchronized: true });
    if (!ctx) throw new Error('Canvas 2D context unavailable');
    this.ctx = ctx;
    this.metrics = this.compute('contain');
    this.resize('contain');
  }

  private compute(fit: FitMode): ViewportMetrics {
    const cssWidth = Math.max(1, window.innerWidth);
    const cssHeight = Math.max(1, window.innerHeight);
    const rawDpr = window.devicePixelRatio || 1;
    const deviceScale = Math.min(Math.max(rawDpr, 1), 2.5);
    const backingWidth = Math.min(
      Math.round(cssWidth * deviceScale),
      Math.round(LOGICAL_WIDTH * deviceScale),
    );
    const backingHeight = Math.min(
      Math.round(cssHeight * deviceScale),
      Math.min(Math.round(LOGICAL_HEIGHT * deviceScale), MAX_PHYSICAL_HEIGHT),
    );
    // Anchor rule: on portrait phones taller than 9:16 (most modern devices)
    // scale by width and pin the design to the BOTTOM edge, so the tray sits
    // under the thumb and any slack becomes status space at the top.
    // On wider/shorter windows, fall back to fitting the whole design.
    const byWidth = cssWidth / LOGICAL_WIDTH;
    const byHeight = cssHeight / LOGICAL_HEIGHT;
    const useWidth = byWidth <= byHeight;
    const fitScale =
      fit === 'contain'
        ? useWidth
          ? byWidth
          : byHeight
        : Math.max(byWidth, byHeight);

    return {
      cssWidth,
      cssHeight,
      backingWidth,
      backingHeight,
      deviceScale,
      viewScale: fitScale,
      fit,
      insets: this.readInsets(),
    };
  }

  private readInsets(): SafeAreaInsets {
    const probe = document.getElementById('dom-layer');
    if (!probe) return { top: 0, right: 0, bottom: 0, left: 0 };
    const style = getComputedStyle(probe);
    const px = (v: string) => {
      const n = Number.parseFloat(v);
      return Number.isFinite(n) ? Math.max(0, n) : 0;
    };
    return {
      top: px(style.paddingTop),
      right: px(style.paddingRight),
      bottom: px(style.paddingBottom),
      left: px(style.paddingLeft),
    };
  }

  resize(fit: FitMode = this.metrics.fit): void {
    const next = this.compute(fit);
    this.metrics = next;
    this.canvas.width = next.backingWidth;
    this.canvas.height = next.backingHeight;
    // Canvas CSS size stays full-bleed; DPR handles sharpness.
    this.canvas.style.width = '100%';
    this.canvas.style.height = '100%';
    this.applyTransform();
  }

  setFit(fit: FitMode): void {
    if (fit !== this.metrics.fit) this.resize(fit);
  }

  /** Backing-pixel scale + offsets used by every transform in the app. */
  private layout(): { scale: number; offsetX: number; offsetY: number } {
    const { backingWidth, backingHeight } = this.metrics;
    const scale = Math.min(backingWidth / LOGICAL_WIDTH, backingHeight / LOGICAL_HEIGHT);
    const offsetX = (backingWidth - LOGICAL_WIDTH * scale) / 2;
    // Pin to the bottom when we scaled to the width (tall phone).
    const offsetY = backingHeight - LOGICAL_HEIGHT * scale;
    return { scale, offsetX, offsetY };
  }

  private applyTransform(): void {
    const { scale, offsetX, offsetY } = this.layout();
    this.ctx.setTransform(scale, 0, 0, scale, offsetX, offsetY);
  }

  /** Extra logical height above the design space on tall screens (0 on 9:16). */
  get topSlackLogical(): number {
    const { scale } = this.layout();
    return Math.max(0, (this.metrics.backingHeight / scale - LOGICAL_HEIGHT));
  }

  /** Call before drawing each frame: clears and restores the logical transform. */
  beginFrame(): void {
    const { backingWidth, backingHeight } = this.metrics;
    this.ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.ctx.fillStyle = '#08070a';
    this.ctx.fillRect(0, 0, backingWidth, backingHeight);
    this.applyTransform();
  }

  /** The visible logical rect (contain => full, fill => may crop). */
  get visibleLogicalRect(): { x: number; y: number; w: number; h: number } {
    const { backingWidth, backingHeight } = this.metrics;
    const { scale } = this.layout();
    const w = backingWidth / scale;
    const h = backingHeight / scale;
    return { x: (LOGICAL_WIDTH - w) / 2, y: LOGICAL_HEIGHT - h, w, h };
  }

  /** Convert a client-space pointer position into logical space. */
  clientToLogical(clientX: number, clientY: number): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    const px = (clientX - rect.left) * (this.metrics.backingWidth / Math.max(1, rect.width));
    const py = (clientY - rect.top) * (this.metrics.backingHeight / Math.max(1, rect.height));
    const { scale, offsetX, offsetY } = this.layout();
    return { x: (px - offsetX) / scale, y: (py - offsetY) / scale };
  }

  /** Inset (logical px) inside the safe area, on top of the top-15% rule. */
  safeInsetsLogical(): SafeAreaInsets {
    const s = 1 / this.metrics.viewScale;
    return {
      top: this.metrics.insets.top * s,
      right: this.metrics.insets.right * s,
      bottom: this.metrics.insets.bottom * s,
      left: this.metrics.insets.left * s,
    };
  }
}
