/**
 * Isometric camera for the 24x24 city grid.
 *
 * World space is grid space: screen = iso(x, y) * zoom + offset, where
 * iso(x) = (x - y) * TILE_W/2 and iso(y) = (x + y) * TILE_H/2.
 */

import { CITY_SIZE } from '../game/cityMap';
import { TILE_H, TILE_W } from './textures';

export const MIN_CITY_ZOOM = 0.6;
export const MAX_CITY_ZOOM = 2;

export interface CityPoint {
  x: number;
  y: number;
}

export class CityCamera {
  zoom = 1;
  /** Screen-space offset of the grid origin (0,0 tile's top vertex). */
  offsetX = 0;
  offsetY = 0;
  readonly viewWidth: number;
  readonly viewHeight: number;

  constructor(viewWidth: number, viewHeight: number) {
    this.viewWidth = viewWidth;
    this.viewHeight = viewHeight;
    this.centerOnGrid();
  }

  get scaleX(): number {
    return (TILE_W / 2) * this.zoom;
  }

  get scaleY(): number {
    return (TILE_H / 2) * this.zoom;
  }

  /** Grid (x,y) -> screen. Accepts fractional values. */
  toScreen(x: number, y: number): CityPoint {
    return {
      x: this.offsetX + (x - y) * this.scaleX,
      y: this.offsetY + (x + y) * this.scaleY,
    };
  }

  /** Screen -> fractional grid coords. */
  toGrid(sx: number, sy: number): CityPoint {
    const dx = (sx - this.offsetX) / this.scaleX;
    const dy = (sy - this.offsetY) / this.scaleY;
    return { x: (dx + dy) / 2, y: (dy - dx) / 2 };
  }

  /** Centre the diamond on the viewport. */
  centerOnGrid(): void {
    const midX = (CITY_SIZE - 1) / 2;
    const midY = (CITY_SIZE - 1) / 2;
    this.offsetX = this.viewWidth / 2 - (midX - midY) * this.scaleX;
    this.offsetY = this.viewHeight / 2 - (midX + midY) * this.scaleY - TILE_H * this.zoom * 0.5;
  }

  panByScreen(dx: number, dy: number): void {
    this.offsetX += dx;
    this.offsetY += dy;
    this.clamp();
  }

  setZoom(next: number, anchorX: number, anchorY: number): void {
    const clamped = Math.max(MIN_CITY_ZOOM, Math.min(MAX_CITY_ZOOM, next));
    if (clamped === this.zoom) return;
    const beforeGrid = this.toGrid(anchorX, anchorY);
    this.zoom = clamped;
    const afterScreen = this.toScreen(beforeGrid.x, beforeGrid.y);
    this.offsetX += anchorX - afterScreen.x;
    this.offsetY += anchorY - afterScreen.y;
    this.clamp();
  }

  zoomBy(factor: number, anchorX: number, anchorY: number): void {
    this.setZoom(this.zoom * factor, anchorX, anchorY);
  }

  reset(): void {
    this.zoom = 1;
    this.centerOnGrid();
  }

  /** Keep at least a third of the city on screen. */
  clamp(): void {
    const pad = 220;
    const corners = [this.toScreen(0, 0), this.toScreen(CITY_SIZE - 1, CITY_SIZE - 1), this.toScreen(0, CITY_SIZE - 1), this.toScreen(CITY_SIZE - 1, 0)];
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const c of corners) {
      minX = Math.min(minX, c.x);
      maxX = Math.max(maxX, c.x);
      minY = Math.min(minY, c.y);
      maxY = Math.max(maxY, c.y);
    }
    const slackX = this.viewWidth * 0.5;
    const slackY = this.viewHeight * 0.5;
    if (maxX < slackX) this.offsetX += slackX - maxX;
    if (minX > this.viewWidth - slackX) this.offsetX -= minX - (this.viewWidth - slackX);
    if (maxY < pad) this.offsetY += pad - maxY;
    if (minY > this.viewHeight - slackY) this.offsetY -= minY - (this.viewHeight - slackY);
  }

  /** Tiles visible in the current viewport, as an inclusive grid range. */
  visibleRange(): { x0: number; y0: number; x1: number; y1: number } {
    // Sample the four screen corners back into grid space and take the bounds.
    const pts = [
      this.toGrid(0, 0),
      this.toGrid(this.viewWidth, 0),
      this.toGrid(0, this.viewHeight),
      this.toGrid(this.viewWidth, this.viewHeight),
    ];
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (const p of pts) {
      x0 = Math.min(x0, p.x);
      y0 = Math.min(y0, p.y);
      x1 = Math.max(x1, p.x);
      y1 = Math.max(y1, p.y);
    }
    return {
      x0: Math.max(0, Math.floor(x0) - 2),
      y0: Math.max(0, Math.floor(y0) - 2),
      x1: Math.min(CITY_SIZE - 1, Math.ceil(x1) + 2),
      y1: Math.min(CITY_SIZE - 1, Math.ceil(y1) + 2),
    };
  }
}
