import { describe, expect, it } from 'vitest';
import { buildTree, choose, startRun, type StoryTree } from '../src/game/campaign';
import {
  FAN_NEAR,
  ROW,
  TREE_BOX,
  boxAt,
  boxesOverlap,
  fitTransform,
  focusTransform,
  layoutCollisions,
  layoutStoryTree,
} from '../src/game/treeLayout';
import type { Story } from '../src/data/storySchema';
import alexanderJson from '../data/stories/alexander.json';
import napoleonJson from '../data/stories/napoleon.json';
import aliJson from '../data/stories/muhammad_ali.json';

const stories = [alexanderJson, napoleonJson, aliJson] as unknown as Story[];

function treeFor(story: Story, choices = 0): StoryTree {
  let run = startRun(story);
  // Walk real canon choices so some nodes are reached.
  for (let i = 0; i < choices; i++) run = choose(story, run, 'canon');
  return buildTree(story, run);
}

describe('story tree layout', () => {
  it('places every node exactly once', () => {
    for (const story of stories) {
      const tree = treeFor(story);
      const geometry = layoutStoryTree(tree);
      expect(geometry.positions.size).toBe(tree.nodes.length);
      for (const node of tree.nodes) expect(geometry.positions.has(node.id)).toBe(true);
    }
  });

  it('keeps the canon spine on the quill, one row per chapter', () => {
    const story = stories[0]!;
    const tree = treeFor(story);
    const geometry = layoutStoryTree(tree);
    const events = tree.nodes.filter((n) => n.kind === 'event');
    events.forEach((node, i) => {
      const point = geometry.positions.get(node.id)!;
      expect(point.x).toBe(0);
      expect(point.y).toBe(i * ROW);
    });
  });

  it('fans divergences onto both wings instead of one column', () => {
    const story = stories[0]!;
    const tree = treeFor(story);
    const geometry = layoutStoryTree(tree);
    const alternates = tree.nodes.filter((n) => n.kind === 'ending' && !n.canon);
    expect(alternates.length).toBeGreaterThan(8);

    const xs = alternates.map((n) => geometry.positions.get(n.id)!.x);
    const right = xs.filter((x) => x > 0).length;
    const left = xs.filter((x) => x < 0).length;
    // Balanced wings, not a single column off to one side.
    expect(Math.abs(right - left)).toBeLessThanOrEqual(1);
    expect(left).toBeGreaterThan(0);
    expect(right).toBeGreaterThan(0);

    // And the wings widen: the outermost cards are far from the quill.
    expect(Math.max(...xs.map(Math.abs))).toBeGreaterThan(FAN_NEAR * 1.4);
  });

  it('sweeps each wing further out and further down', () => {
    const story = stories[1]!;
    const geometry = layoutStoryTree(treeFor(story));
    for (const side of [1, -1]) {
      const wing = [...geometry.positions.entries()]
        .filter(([id]) => id.startsWith('ending:'))
        .filter(([id]) => story.endings.some((e) => `ending:${e.id}` === id))
        .map(([, p]) => p)
        .filter((p) => Math.sign(p.x) === side)
        .sort((a, b) => Math.abs(a.x) - Math.abs(b.x));
      for (let i = 1; i < wing.length; i++) {
        expect(Math.abs(wing[i]!.x)).toBeGreaterThan(Math.abs(wing[i - 1]!.x));
      }
    }
  });

  it('never lets two cards touch', () => {
    for (const story of stories) {
      const geometry = layoutStoryTree(treeFor(story));
      expect(layoutCollisions(geometry)).toEqual([]);
    }
  });

  it('hangs the historical close below the last chapter, not on it', () => {
    const story = stories[0]!;
    const tree = treeFor(story);
    const geometry = layoutStoryTree(tree);
    const canon = tree.nodes.find((n) => n.kind === 'ending' && n.canon)!;
    const lastEvent = Math.max(...tree.nodes.filter((n) => n.kind === 'event').map((n) => n.depth));
    const point = geometry.positions.get(canon.id)!;
    expect(point.x).toBe(0);
    expect(point.y).toBeGreaterThan(lastEvent * ROW);
    const sibling = tree.nodes.find((n) => n.kind === 'event' && n.depth === lastEvent)!;
    const theirBoxes = [boxAt(point), boxAt(geometry.positions.get(sibling.id)!)];
    expect(boxesOverlap(theirBoxes[0]!, theirBoxes[1]!)).toBe(false);
  });

  it('opens wide enough that the first branches are on screen', () => {
    const geometry = layoutStoryTree(treeFor(stories[0]!));
    const viewport = { w: 1080, h: 1400 };
    const near = [...geometry.positions.entries()]
      .filter(([id]) => id.startsWith('ending:'))
      .map(([, p]) => p)
      .sort((a, b) => Math.abs(a.x) - Math.abs(b.x))[0]!;
    const camera = focusTransform(geometry, viewport, geometry.positions.get('event:' + stories[0]!.events[0]!.id) ?? null);
    // The nearest branch card sits fully inside the viewport at the default zoom.
    const edge = Math.abs(near.x) + TREE_BOX.w / 2;
    expect(edge * camera.zoom).toBeLessThan(viewport.w / 2);
    expect(camera.zoom).toBeGreaterThanOrEqual(0.42);
    expect(camera.zoom).toBeLessThanOrEqual(0.86);
  });

  it('frames the whole life when fitted', () => {
    const geometry = layoutStoryTree(treeFor(stories[0]!));
    const viewport = { w: 1080, h: 1200 };
    const fit = fitTransform(geometry, viewport);
    // A 32-chapter life must still be framable, not clamped at the floor.
    expect(fit.zoom).toBeGreaterThan(0.14);
    expect(fit.zoom).toBeLessThanOrEqual(1.1);
    // Both edges of the feather land inside the viewport after the transform.
    // The camera centres on the bounds, so compare against their midpoint.
    const midX = (geometry.bounds.minX + geometry.bounds.maxX) / 2;
    const midY = (geometry.bounds.minY + geometry.bounds.maxY) / 2;
    expect(Math.abs(geometry.bounds.maxX - midX) * fit.zoom).toBeLessThanOrEqual(viewport.w / 2);
    expect(Math.abs(geometry.bounds.maxY - midY) * fit.zoom).toBeLessThanOrEqual(viewport.h / 2 + 1);
    expect(TREE_BOX.w).toBeGreaterThan(0);
  });
});
