/** Camera: pan/pinch-zoom in map space, clamped so the world never floats away. */

export interface Rect {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/** Strict limits: 1x fits the whole world, 5x is close enough to read a coast. */
export const MIN_ZOOM = 1;
export const MAX_ZOOM = 5;

export class Camera {
  viewWidth: number;
  viewHeight: number;
  readonly worldWidth: number;
  readonly worldHeight: number;
  centerX = 0;
  centerY = 0;
  zoom = 1;
  private baseScale: number;

  /**
   * Refit after a layout change (top panel grew, tray appeared). Keeps the
   * current centre and zoom but recomputes the contain scale, so the map never
   * spills past the panel edges.
   */
  resize(viewWidth: number, viewHeight: number): void {
    this.viewWidth = viewWidth;
    this.viewHeight = viewHeight;
    this.baseScale = Math.min(viewWidth / this.worldWidth, viewHeight / this.worldHeight);
    this.zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, this.zoom));
    this.clamp();
  }

  constructor(viewWidth: number, viewHeight: number, worldWidth: number, worldHeight: number) {
    this.viewWidth = viewWidth;
    this.viewHeight = viewHeight;
    this.worldWidth = worldWidth;
    this.worldHeight = worldHeight;
    // zoom 1 = whole world visible (contain)
    this.baseScale = Math.min(viewWidth / worldWidth, viewHeight / worldHeight);
    this.centerX = worldWidth / 2;
    this.centerY = worldHeight / 2;
  }

  get scale(): number {
    return this.baseScale * this.zoom;
  }

  /** World units per screen pixel. */
  get worldPerPx(): number {
    return 1 / this.scale;
  }

  worldToScreen(x: number, y: number): { x: number; y: number } {
    return {
      x: (x - this.centerX) * this.scale + this.viewWidth / 2,
      y: (y - this.centerY) * this.scale + this.viewHeight / 2,
    };
  }

  screenToWorld(x: number, y: number): { x: number; y: number } {
    return {
      x: (x - this.viewWidth / 2) / this.scale + this.centerX,
      y: (y - this.viewHeight / 2) / this.scale + this.centerY,
    };
  }

  panByScreen(dx: number, dy: number): void {
    this.centerX -= dx * this.worldPerPx;
    this.centerY -= dy * this.worldPerPx;
    this.clamp();
  }

  setZoom(next: number, anchorScreenX: number, anchorScreenY: number): void {
    const clamped = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, next));
    if (clamped === this.zoom) return;
    const before = this.screenToWorld(anchorScreenX, anchorScreenY);
    this.zoom = clamped;
    const after = this.screenToWorld(anchorScreenX, anchorScreenY);
    this.centerX += before.x - after.x;
    this.centerY += before.y - after.y;
    this.clamp();
  }

  zoomBy(factor: number, anchorScreenX: number, anchorScreenY: number): void {
    this.setZoom(this.zoom * factor, anchorScreenX, anchorScreenY);
  }

  /** Fit whole world (zoom 1, centred). */
  reset(): void {
    this.zoom = 1;
    this.centerX = this.worldWidth / 2;
    this.centerY = this.worldHeight / 2;
    this.clamp();
  }

  clamp(): void {
    const halfW = this.viewWidth / 2 / this.scale;
    const halfH = this.viewHeight / 2 / this.scale;
    if (halfW * 2 >= this.worldWidth) {
      this.centerX = this.worldWidth / 2;
    } else {
      this.centerX = Math.max(halfW, Math.min(this.worldWidth - halfW, this.centerX));
    }
    if (halfH * 2 >= this.worldHeight) {
      this.centerY = this.worldHeight / 2;
    } else {
      this.centerY = Math.max(halfH, Math.min(this.worldHeight - halfH, this.centerY));
    }
  }

  /** Visible world rectangle, used for culling. */
  visibleRect(): Rect {
    const halfW = this.viewWidth / 2 / this.scale;
    const halfH = this.viewHeight / 2 / this.scale;
    return {
      minX: this.centerX - halfW,
      minY: this.centerY - halfH,
      maxX: this.centerX + halfW,
      maxY: this.centerY + halfH,
    };
  }

  /** True when a bbox is at least partly visible. */
  isVisible(bbox: { minX: number; minY: number; maxX: number; maxY: number }): boolean {
    const v = this.visibleRect();
    return bbox.minX <= v.maxX && bbox.maxX >= v.minX && bbox.minY <= v.maxY && bbox.maxY >= v.minY;
  }

  /** Clamp a screen point to the viewport (used for tap routing). */
  isInsideView(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x <= this.viewWidth && y <= this.viewHeight;
  }
}
