/** Pointer input: normalises mouse/touch/pen into logical-space events. */

import type { PointerEventLike } from './router';
import type { Viewport } from './viewport';

const TAP_MAX_MS = 420;
const TAP_MAX_DIST = 18; // logical px

interface Tracked {
  startX: number;
  startY: number;
  startTime: number;
  lastX: number;
  lastY: number;
  moved: boolean;
}

export type TapHandler = (x: number, y: number) => void;

export class InputManager {
  private viewport: Viewport;
  private target: HTMLElement;
  private tracked = new Map<number, Tracked>();
  private emit: (ev: PointerEventLike) => void;
  private onTap: TapHandler | null = null;
  private bound = false;

  constructor(viewport: Viewport, target: HTMLElement, emit: (ev: PointerEventLike) => void) {
    this.viewport = viewport;
    this.target = target;
    this.emit = emit;
  }

  attach(): void {
    if (this.bound) return;
    this.bound = true;
    this.target.addEventListener('pointerdown', this.handleDown, { passive: false });
    this.target.addEventListener('pointermove', this.handleMove, { passive: false });
    this.target.addEventListener('pointerup', this.handleUp, { passive: false });
    this.target.addEventListener('pointercancel', this.handleCancel, { passive: false });
    this.target.addEventListener('contextmenu', this.prevent);
  }

  detach(): void {
    if (!this.bound) return;
    this.bound = false;
    this.target.removeEventListener('pointerdown', this.handleDown);
    this.target.removeEventListener('pointermove', this.handleMove);
    this.target.removeEventListener('pointerup', this.handleUp);
    this.target.removeEventListener('pointercancel', this.handleCancel);
    this.target.removeEventListener('contextmenu', this.prevent);
  }

  setTapHandler(handler: TapHandler | null): void {
    this.onTap = handler;
  }

  private prevent = (e: Event): void => {
    e.preventDefault();
  };

  private local(e: PointerEvent): { x: number; y: number } {
    return this.viewport.clientToLogical(e.clientX, e.clientY);
  }

  private handleDown = (e: PointerEvent): void => {
    e.preventDefault();
    const p = this.local(e);
    this.tracked.set(e.pointerId, {
      startX: p.x,
      startY: p.y,
      startTime: performance.now(),
      lastX: p.x,
      lastY: p.y,
      moved: false,
    });
    this.target.setPointerCapture?.(e.pointerId);
    this.emit({ id: e.pointerId, x: p.x, y: p.y, type: 'down' });
  };

  private handleMove = (e: PointerEvent): void => {
    const t = this.tracked.get(e.pointerId);
    if (!t) return;
    const p = this.local(e);
    if (Math.hypot(p.x - t.startX, p.y - t.startY) > TAP_MAX_DIST) t.moved = true;
    t.lastX = p.x;
    t.lastY = p.y;
    this.emit({ id: e.pointerId, x: p.x, y: p.y, type: 'move' });
  };

  private handleUp = (e: PointerEvent): void => {
    const t = this.tracked.get(e.pointerId);
    this.tracked.delete(e.pointerId);
    if (!t) return;
    const p = this.local(e);
    const dur = performance.now() - t.startTime;
    this.emit({ id: e.pointerId, x: p.x, y: p.y, type: 'up' });
    if (!t.moved && dur <= TAP_MAX_MS) this.onTap?.(p.x, p.y);
  };

  private handleCancel = (e: PointerEvent): void => {
    this.tracked.delete(e.pointerId);
    this.emit({ id: e.pointerId, x: 0, y: 0, type: 'cancel' });
  };
}
