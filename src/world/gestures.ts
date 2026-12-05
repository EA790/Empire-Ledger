/** Gesture layer for the map: drag to pan, pinch to zoom, tap to select. */

import { Camera } from './camera';

const TAP_MAX_MS = 380;
const TAP_MAX_DIST = 16;
const PINCH_SENSITIVITY = 1.0;

interface Point {
  x: number;
  y: number;
}

interface Pointer {
  start: Point;
  last: Point;
  startTime: number;
  moved: boolean;
}

export interface MapGesturesHooks {
  onTap(x: number, y: number): void;
  /** Screen point of a tap/drag start, for tap-target anchoring. */
  onPointerDown?(x: number, y: number): void;
}

export class MapGestures {
  readonly camera: Camera;
  private hooks: MapGesturesHooks;
  private pointers = new Map<number, Pointer>();
  private pinchStartDist = 0;
  private pinchStartZoom = 1;
  private lastPinchMid: Point | null = null;

  constructor(camera: Camera, hooks: MapGesturesHooks) {
    this.camera = camera;
    this.hooks = hooks;
  }

  private midpoint(): Point | null {
    if (this.pointers.size !== 2) return null;
    const [a, b] = [...this.pointers.values()];
    if (!a || !b) return null;
    return { x: (a.last.x + b.last.x) / 2, y: (a.last.y + b.last.y) / 2 };
  }

  private distance(): number {
    if (this.pointers.size !== 2) return 0;
    const [a, b] = [...this.pointers.values()];
    if (!a || !b) return 0;
    return Math.hypot(a.last.x - b.last.x, a.last.y - b.last.y);
  }

  down(id: number, x: number, y: number): void {
    const now = performance.now();
    this.pointers.set(id, { start: { x, y }, last: { x, y }, startTime: now, moved: false });
    this.hooks.onPointerDown?.(x, y);
    if (this.pointers.size === 2) {
      this.pinchStartDist = this.distance();
      this.pinchStartZoom = this.camera.zoom;
      this.lastPinchMid = this.midpoint();
    }
  }

  move(id: number, x: number, y: number): void {
    const p = this.pointers.get(id);
    if (!p) return;

    if (this.pointers.size === 2) {
      p.last = { x, y };
      const mid = this.midpoint();
      const dist = this.distance();
      if (mid && this.lastPinchMid && this.pinchStartDist > 4 && dist > 4) {
        // Pan by midpoint delta, then zoom about the new midpoint.
        this.camera.panByScreen(mid.x - this.lastPinchMid.x, mid.y - this.lastPinchMid.y);
        const ratio = Math.pow(dist / this.pinchStartDist, PINCH_SENSITIVITY);
        this.camera.setZoom(this.pinchStartZoom * ratio, mid.x, mid.y);
        this.lastPinchMid = mid;
      }
      p.moved = true;
      return;
    }

    const dx = x - p.last.x;
    const dy = y - p.last.y;
    if (Math.hypot(x - p.start.x, y - p.start.y) > TAP_MAX_DIST) p.moved = true;
    p.last = { x, y };
    if (p.moved) this.camera.panByScreen(dx, dy);
  }

  up(id: number, x: number, y: number): void {
    const p = this.pointers.get(id);
    this.pointers.delete(id);
    if (!p) return;
    if (this.pointers.size < 2) {
      this.pinchStartDist = 0;
      this.lastPinchMid = null;
    }
    const duration = performance.now() - p.startTime;
    const dist = Math.hypot(x - p.start.x, y - p.start.y);
    if (!p.moved && dist <= TAP_MAX_DIST && duration <= TAP_MAX_MS) {
      this.hooks.onTap(x, y);
    }
  }

  cancel(id: number): void {
    this.pointers.delete(id);
    if (this.pointers.size < 2) {
      this.pinchStartDist = 0;
      this.lastPinchMid = null;
    }
  }

  /** Mouse wheel zoom for desktop. */
  wheel(deltaY: number, x: number, y: number): void {
    const factor = Math.exp(-deltaY * 0.0016);
    this.camera.zoomBy(factor, x, y);
  }
}
