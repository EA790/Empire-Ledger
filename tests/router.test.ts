/**
 * Router + fixed loop behaviour. Uses a fake canvas context and no DOM beyond
 * what the classes touch (the router only draws on demand).
 */

import { describe, expect, it, vi } from 'vitest';
import { SceneRouter, type Scene } from '../src/core/router';
import { FIXED_STEP_MS, GameLoop } from '../src/core/loop';

function fakeCtx(): CanvasRenderingContext2D {
  const noop = () => {};
  return {
    save: noop,
    restore: noop,
    fillRect: noop,
    setTransform: noop,
    fillStyle: '',
  } as unknown as CanvasRenderingContext2D;
}

class Probe implements Scene {
  readonly name: string;
  entered = 0;
  exited = 0;
  updates = 0;
  params: unknown;
  swallowBack = false;
  onPointer = vi.fn();
  constructor(name: string) {
    this.name = name;
  }
  enter(params?: unknown) {
    this.entered++;
    this.params = params;
  }
  exit() {
    this.exited++;
  }
  update() {
    this.updates++;
  }
  render() {}
  onBack() {
    return this.swallowBack;
  }
}

function build() {
  const instances: Probe[] = [];
  const factories = new Map<string, () => Scene>([
    ['a', () => (instances.push(new Probe('a')), instances[instances.length - 1]!)],
    ['b', () => (instances.push(new Probe('b')), instances[instances.length - 1]!)],
  ]);
  const router = new SceneRouter(fakeCtx(), factories);
  return { router, instances };
}

function settle(router: SceneRouter, steps = 40) {
  for (let i = 0; i < steps; i++) router.update(16);
}

describe('SceneRouter', () => {
  it('pushes and calls enter with params', () => {
    const { router, instances } = build();
    router.push('a', { x: 1 });
    settle(router);
    expect(router.currentName).toBe('a');
    expect(instances[0]?.entered).toBe(1);
    expect(instances[0]?.params).toEqual({ x: 1 });
  });

  it('push stacks, replace swaps, back unwinds', () => {
    const { router, instances } = build();
    router.push('a');
    settle(router);
    router.push('b');
    settle(router);
    expect(router.depth).toBe(2);
    expect(router.currentName).toBe('b');

    expect(router.back()).toBe(true);
    expect(router.currentName).toBe('a');
    expect(router.depth).toBe(1);
    expect(instances[1]?.exited).toBe(1);

    router.replace('b');
    settle(router);
    expect(router.currentName).toBe('b');
    expect(router.depth).toBe(1);
  });

  it('refuses to pop the root scene', () => {
    const { router } = build();
    router.push('a');
    settle(router);
    expect(router.back()).toBe(false);
    expect(router.currentName).toBe('a');
  });

  it('lets the scene swallow the back action', () => {
    const { router, instances } = build();
    router.push('a');
    settle(router);
    router.push('b');
    settle(router);
    instances[instances.length - 1]!.swallowBack = true;
    expect(router.handleBack()).toBe(true);
    expect(router.currentName).toBe('b');
  });

  it('emits route change notifications', () => {
    const { router } = build();
    const seen: string[] = [];
    router.listeners.push((c) => seen.push(`${c.kind}:${c.from ?? '-'}->${c.to}`));
    router.push('a');
    settle(router);
    router.replace('b');
    settle(router);
    expect(router.back()).toBe(false); // root cannot pop
    router.push('a');
    settle(router);
    router.back();
    expect(seen).toEqual(['push:-->a', 'replace:a->b', 'push:b->a', 'back:a->b']);
  });

  it('throws for unknown routes instead of silently rendering nothing', () => {
    const { router } = build();
    expect(() => router.push('ghost')).toThrow(/No scene registered/);
  });

  it('ignores pointer input while fading', () => {
    const { router } = build();
    const scene = new Probe('a');
    const spy = scene.onPointer;
    (router as unknown as { current: Scene }).current = scene;
    router.push('b');
    router.handlePointer({ id: 1, x: 10, y: 10, type: 'down' });
    expect(spy).not.toHaveBeenCalled();
  });
});

describe('GameLoop fixed timestep', () => {
  it('runs updates at 60 Hz regardless of frame length', () => {
    vi.stubGlobal('performance', { now: () => 0 });
    const updates: number[] = [];
    let rendered = 0;
    const loop = new GameLoop({
      update: (dt) => updates.push(dt),
      render: () => rendered++,
    });
    const frame = (loop as unknown as { frame: (t: number) => void }).frame.bind(loop);
    loop['last' as never];
    (loop as unknown as { last: number }).last = 0;
    frame(34); // two steps
    expect(updates.length).toBe(2);
    expect(updates[0]).toBeCloseTo(FIXED_STEP_MS, 6);
    expect(rendered).toBe(1);
    frame(67); // 33ms carried + 34ms -> two more steps
    expect(updates.length).toBe(4);
    vi.unstubAllGlobals();
  });

  it('clamps huge deltas so a backgrounded tab cannot fast-forward the sim', () => {
    const updates: number[] = [];
    const loop = new GameLoop({ update: (dt) => updates.push(dt), render: () => {} });
    (loop as unknown as { last: number }).last = 0;
    const frame = (loop as unknown as { frame: (t: number) => void }).frame.bind(loop);
    frame(10_000);
    expect(updates.length).toBeLessThanOrEqual(5);
  });
});
