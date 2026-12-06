/**
 * Scene router. Deliberately tiny: a stack of scene instances created by a
 * registry of factories. Scenes get enter/exit/update/render and optional
 * pointer hooks. push/replace/back, with a short fade so screen changes don't
 * pop.
 */

export interface SceneHost {
  width: number;
  height: number;
  now(): number;
}

export interface PointerEventLike {
  id: number;
  x: number;
  y: number;
  type: 'down' | 'move' | 'up' | 'cancel';
}

export interface Scene {
  readonly name: string;
  enter(params?: unknown): void;
  exit(): void;
  update(dtMs: number): void;
  render(ctx: CanvasRenderingContext2D, alpha: number): void;
  onPointer?(ev: PointerEventLike): void;
  /** Optional: return true to swallow Android back nav instead of popping. */
  onBack?(): boolean;
  /** Optional: recompute geometry after a resize/orientation change. */
  reflow?(): void;
}

export type SceneFactory = () => Scene;

export interface RouteChange {
  from: string | null;
  to: string;
  kind: 'push' | 'replace' | 'back';
}

const FADE_MS = 180;

export class SceneRouter {
  private ctx: CanvasRenderingContext2D;
  private factories: Map<string, SceneFactory>;
  private stack: Scene[] = [];
  private current: Scene | null = null;
  private fadeStart = 0;
  private fadeKind: 'in' | 'out' | null = null;
  private pending: (() => void) | null = null;
  private clock = 0;
  listeners: Array<(change: RouteChange) => void> = [];

  constructor(ctx: CanvasRenderingContext2D, factories: Map<string, SceneFactory>) {
    this.ctx = ctx;
    this.factories = factories;
  }

  setFactories(factories: Record<string, SceneFactory> | Map<string, SceneFactory>): void {
    this.factories = factories instanceof Map ? factories : new Map(Object.entries(factories));
  }

  /** The live scene instance (for read-only inspection by the shell). */
  /** Ask the visible scene to recompute its rects for the new geometry. */
  reflow(): void {
    this.current?.reflow?.();
  }

  get currentScene(): Scene | null {
    return this.current;
  }

  get currentName(): string {
    return this.current?.name ?? '(none)';
  }

  get depth(): number {
    return this.stack.length;
  }

  private spawn(name: string): Scene {
    const factory = this.factories.get(name);
    if (!factory) throw new Error(`No scene registered as "${name}"`);
    return factory();
  }

  push(name: string, params?: unknown): void {
    if (!this.factories.has(name)) throw new Error(`No scene registered as "${name}"`);
    this.transition(() => {
      const next = this.spawn(name);
      this.current?.exit();
      this.stack.push(next);
      this.current = next;
      next.enter(params);
    }, 'push', name);
  }

  replace(name: string, params?: unknown): void {
    if (!this.factories.has(name)) throw new Error(`No scene registered as "${name}"`);
    this.transition(() => {
      const next = this.spawn(name);
      this.current?.exit();
      this.stack = [next];
      this.current = next;
      next.enter(params);
    }, 'replace', name);
  }

  back(): boolean {
    if (this.stack.length <= 1) return false;
    const from = this.stack.pop();
    const target = this.stack[this.stack.length - 1];
    if (!target) return false;
    const fromName = from?.name ?? null;
    from?.exit();
    this.current = target;
    this.listeners.forEach((l) => l({ from: fromName, to: target.name, kind: 'back' }));
    this.startFade('in');
    return true;
  }

  private transition(apply: () => void, kind: RouteChange['kind'], to: string): void {
    const from = this.current?.name ?? null;
    this.listeners.forEach((l) => l({ from, to, kind }));
    this.pending = apply;
    this.startFade('out');
  }

  private startFade(kind: 'in' | 'out'): void {
    this.fadeKind = kind;
    this.fadeStart = this.clock;
    if (kind === 'in') this.pending = null;
  }

  update(dtMs: number): void {
    this.clock += dtMs;
    if (this.fadeKind === 'out' && this.clock - this.fadeStart >= FADE_MS / 2) {
      this.pending?.();
      this.startFade('in');
    } else if (this.fadeKind === 'in' && this.clock - this.fadeStart >= FADE_MS) {
      this.fadeKind = null;
    }
    this.current?.update(dtMs);
  }

  render(alpha: number): void {
    this.current?.render(this.ctx, alpha);
    if (!this.fadeKind) return;
    const t = Math.min(1, (this.clock - this.fadeStart) / (FADE_MS / 2));
    const a = this.fadeKind === 'out' ? t : 1 - t;
    this.ctx.save();
    this.ctx.fillStyle = `rgba(8,7,10,${a})`;
    this.ctx.fillRect(0, 0, 1080, 1920);
    this.ctx.restore();
  }

  handlePointer(ev: PointerEventLike): void {
    if (this.fadeKind) return;
    this.current?.onPointer?.(ev);
  }

  handleBack(): boolean {
    if (this.current?.onBack?.()) return true;
    return this.back();
  }
}
