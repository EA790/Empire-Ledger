/**
 * Story tree geometry.
 *
 * The old scene placed every alternate ending in one column beside the spine,
 * so a life read as two parallel rails: A, B, C down one side and eighteen
 * endings down the other. Nothing about that says "branch".
 *
 * This lays the tree out as a feather. The canon timeline is the quill: a
 * vertical spine down the centre. Each divergence leaves its chapter sideways,
 * and the wings sweep outward as the life goes on, so the silhouette widens
 * from the first choice to the last. The historical close sits under the final
 * chapter on the quill itself, because it is not a divergence from the record —
 * it is the record ending.
 *
 * Pure data in, coordinates out: the scene draws, the tests check that no two
 * cards collide.
 */

import type { StoryTree, TreeNode } from './campaign';

/** Card size the scene draws, in world units. */
export const TREE_BOX = { w: 360, h: 140 } as const;

/** Distance between consecutive chapters on the spine. */
export const ROW = 206;

/** How far the first divergence sits from the quill, centre to centre. */
export const FAN_NEAR = 470;

/** Each further divergence on the same wing moves out by this much. */
export const FAN_STEP = 78;

/** A divergence hangs slightly below its chapter so the branch visibly leaves it. */
export const FAN_DROP = 40;

/** Each further divergence on a wing drops by this much more, sweeping the wing. */
export const FAN_SWEEP = 9;

export interface TreePoint {
  x: number;
  y: number;
}

export interface TreeBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export interface TreeGeometry {
  positions: Map<string, TreePoint>;
  bounds: TreeBounds;
  /** Centre of the canon quill, which is what the initial camera frames. */
  quillX: number;
  /** y of the last chapter, where the historical close hangs. */
  tailY: number;
  /** Divergences per wing, left then right. */
  wingCounts: { left: number; right: number };
}

/** Bounds of a card centred on a point, used for overlap checks and fit. */
export function boxAt(point: TreePoint): TreeBounds {
  return {
    minX: point.x - TREE_BOX.w / 2,
    maxX: point.x + TREE_BOX.w / 2,
    minY: point.y - TREE_BOX.h / 2,
    maxY: point.y + TREE_BOX.h / 2,
  };
}

export function boxesOverlap(a: TreeBounds, b: TreeBounds, gap = 0): boolean {
  return !(
    a.maxX + gap <= b.minX ||
    b.maxX + gap <= a.minX ||
    a.maxY + gap <= b.minY ||
    b.maxY + gap <= a.minY
  );
}

/**
 * Where each node sits. Divergences alternate wings in chapter order, so the
 * two wings stay balanced even when a story has an odd number of them, and the
 * nth divergence on a wing is placed further out and further down than the
 * one before it.
 */
export function layoutStoryTree(tree: StoryTree): TreeGeometry {
  const positions = new Map<string, TreePoint>();

  const events = tree.nodes
    .filter((n): n is Extract<TreeNode, { kind: 'event' }> => n.kind === 'event')
    .sort((a, b) => a.depth - b.depth);

  const spineY = new Map<string, number>();
  events.forEach((node, i) => {
    const y = i * ROW;
    spineY.set(node.id, y);
    positions.set(node.id, { x: 0, y });
  });

  const canon = tree.nodes.find(
    (n): n is Extract<TreeNode, { kind: 'ending' }> => n.kind === 'ending' && n.canon,
  );
  const alternates = tree.nodes
    .filter((n): n is Extract<TreeNode, { kind: 'ending' }> => n.kind === 'ending' && !n.canon)
    .sort((a, b) => a.depth - b.depth || a.id.localeCompare(b.id));

  let left = 0;
  let right = 0;
  for (const [i, node] of alternates.entries()) {
    // Even index to the right, odd to the left: the first branch sets the
    // pattern and the wings fill evenly.
    const side = i % 2 === 0 ? 1 : -1;
    const k = side > 0 ? right : left;
    if (side > 0) right += 1;
    else left += 1;

    const parentY = spineY.get(`event:${node.eventId}`) ?? (events.length - 1) * ROW;
    positions.set(node.id, {
      x: side * (FAN_NEAR + k * FAN_STEP),
      y: parentY + FAN_DROP + k * FAN_SWEEP,
    });
  }

  const tailY = Math.max(ROW, events.length * ROW);
  if (canon) {
    positions.set(canon.id, { x: 0, y: tailY });
  }

  const bounds: TreeBounds = { minX: 0, maxX: 0, minY: 0, maxY: 0 };
  let first = true;
  for (const point of positions.values()) {
    const box = boxAt(point);
    if (first) {
      bounds.minX = box.minX;
      bounds.maxX = box.maxX;
      bounds.minY = box.minY;
      bounds.maxY = box.maxY;
      first = false;
      continue;
    }
    bounds.minX = Math.min(bounds.minX, box.minX);
    bounds.maxX = Math.max(bounds.maxX, box.maxX);
    bounds.minY = Math.min(bounds.minY, box.minY);
    bounds.maxY = Math.max(bounds.maxY, box.maxY);
  }

  return {
    positions,
    bounds,
    quillX: 0,
    tailY: canon ? tailY : Math.max(0, (events.length - 1) * ROW),
    wingCounts: { left, right },
  };
}

/**
 * Every pair of cards that would touch. Empty on a healthy layout; the test
 * suite asserts this so a spacing tweak cannot silently stack two endings.
 */
export function layoutCollisions(geometry: TreeGeometry, gap = 8): Array<[string, string]> {
  const entries = [...geometry.positions.entries()];
  const out: Array<[string, string]> = [];
  for (let i = 0; i < entries.length; i++) {
    for (let j = i + 1; j < entries.length; j++) {
      const [idA, a] = entries[i]!;
      const [idB, b] = entries[j]!;
      if (boxesOverlap(boxAt(a), boxAt(b), gap)) out.push([idA, idB]);
    }
  }
  return out;
}

/**
 * Opening camera: close enough to read a chapter, wide enough that the first
 * pair of branches is on screen. The old default sat inside the fan, so the
 * tree looked like a single column until you dragged sideways.
 */
export function focusTransform(
  geometry: TreeGeometry,
  viewport: { w: number; h: number },
  focus: TreePoint | null,
): { zoom: number; panX: number; panY: number } {
  // Span of the near wings plus a margin, i.e. what must fit horizontally.
  const wingSpan = 2 * (FAN_NEAR + TREE_BOX.w / 2) + 96;
  const zoom = Math.max(0.42, Math.min(0.86, (viewport.w - 40) / wingSpan));
  const targetX = focus?.x ?? geometry.quillX;
  const targetY = focus?.y ?? 0;
  return {
    zoom,
    panX: -targetX,
    panY: -0.2 * (viewport.h / zoom) - targetY,
  };
}

/** Fit transform for the whole life, so the Fit button shows the feather. */
export function fitTransform(
  geometry: TreeGeometry,
  viewport: { w: number; h: number },
  padding = 48,
): { zoom: number; panX: number; panY: number } {
  const { bounds } = geometry;
  const width = Math.max(1, bounds.maxX - bounds.minX);
  const height = Math.max(1, bounds.maxY - bounds.minY);
  const zoom = Math.max(
    0.14,
    Math.min(1.1, Math.min((viewport.w - padding) / width, (viewport.h - padding) / height)),
  );
  const centreX = (bounds.minX + bounds.maxX) / 2;
  const centreY = (bounds.minY + bounds.maxY) / 2;
  return { zoom, panX: -centreX, panY: -centreY };
}
