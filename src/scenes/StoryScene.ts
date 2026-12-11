/**
 * Story Mode: choose a life, then walk its authored timeline.
 *
 * Two stages share one scene so the android back button and the router see a
 * single route:
 *
 *   figures  — one card per historical figure, with the campaigns that exist
 *   campaign — a vertical timeline of event cards. Past cards keep the chosen
 *              path; the current card offers two buttons with their effects;
 *              future cards are sealed. Choosing applies the effects, stamps
 *              the card and advances the cursor (see game/campaign.ts).
 *
 * Backdrops are the real atlas under a heavy navy wash plus the figure's
 * palette, never a photograph: the whole app stays hand-drawn Canvas 2D.
 */

import type { PointerEventLike, Scene, SceneHost } from '../core/router';
import {
  COLORS,
  FONTS,
  LOGICAL_HEIGHT,
  LOGICAL_WIDTH,
  TOP_SAFE_PX,
  type Rect,
} from '../core/theme';
import type { GameData } from '../data/schemas';
import type { Story, StoryEnding, StoryEvent } from '../data/storySchema';
import {
  buildTree,
  choose,
  currentEvent,
  endingFor,
  endingRequirementLabel,
  endingRequirementMet,
  formatDelta,
  formatStatDelta,
  isComplete,
  legacyScore,
  startRun,
  STAT_KEYS,
  STAT_LABELS,
  type CampaignRun,
  type StoryTree,
  type TreeEdge,
  type TreeNode,
} from '../game/campaign';
import type { StorySnapshot } from '../game/storySaves';
import {
  fitTransform,
  focusTransform,
  layoutStoryTree,
  TREE_BOX,
  type TreeGeometry,
} from '../game/treeLayout';
import { drawAtlasBackdrop } from '../ui/backdrop';
import {
  drawText,
  fillRoundRect,
  rectContains,
  strokeRoundRect,
  wrapText,
} from '../ui/draw';

export interface StorySceneParams {
  onExit: () => void;
  /** Open straight into one campaign; used by the QA handle and deep links. */
  character?: string;
  /** Restore saved lives from a slot, if the player loaded one. */
  snapshot?: StorySnapshot;
  /** Called after every choice so the autosave slot stays current. */
  onAutosave?: (snapshot: StorySnapshot) => void;
}

interface FigureCard {
  id: string;
  name: string;
  title: string;
  dates: string;
  chapters: number;
  fate: number;
  story: Story | null;
  accent: string;
  rect: Rect;
}

interface TimelineCard {
  kind: 'event' | 'epilogue';
  event?: StoryEvent;
  rect: Rect;
  /** Height of the card, before scrolling. */
  height: number;
  optionRects: Rect[];
  complete?: boolean;
}

/**
 * Progress survives leaving the scene and is written to the mode's autosave
 * slot after every choice, so a closed tab resumes the same chapter.
 */
const runs: Record<string, CampaignRun> = {};
let lastCharacter: string | null = null;

export function storySnapshot(): StorySnapshot {
  return { runs: { ...runs }, lastCharacter };
}

export function restoreStorySnapshot(snapshot: StorySnapshot): void {
  for (const key of Object.keys(runs)) delete runs[key];
  for (const [id, run] of Object.entries(snapshot.runs)) runs[id] = run;
  lastCharacter = snapshot.lastCharacter;
}

const GUTTER = 40;
/** Only used before the layout has been computed. */
const ROW_FALLBACK = 196;
const CARD_W = LOGICAL_WIDTH - GUTTER * 2;

function yearLabel(year: number): string {
  return year < 0 ? `${-year} BCE` : `${year} CE`;
}

function dateRange(story: Story): string {
  return `${yearLabel(story.span.from)} – ${yearLabel(story.span.to)}`;
}

function seasonName(season: number): string {
  return ['Spring', 'Summer', 'Autumn', 'Winter'][season] ?? '';
}

export class StoryScene implements Scene {
  readonly name = 'StoryScene';

  private data: GameData;
  private params: StorySceneParams | null = null;
  private stage: 'figures' | 'campaign' | 'tree' = 'figures';
  private openCharacter: string | null = null;
  private figureCards: FigureCard[] = [];
  private timeline: TimelineCard[] = [];
  private scroll = 0;
  private maxScroll = 0;
  private dragFrom = 0;
  private dragStartScroll = 0;
  private dragging = false;
  private moved = false;
  private pressed: string | null = null;
  private now = 0;
  private lastLayoutFor = 0;
  private backRect: Rect = { x: 0, y: 0, w: 0, h: 0 };
  private restartRect: Rect = { x: 0, y: 0, w: 0, h: 0 };
  private figuresRect: Rect = { x: 0, y: 0, w: 0, h: 0 };
  private listTop = 0;
  private listBottom = 0;

  // Rubber-band scrolling: velocity in logical px/frame, plus the bound the
  // list springs back to when the finger pulls past either end.
  private scrollVelocity = 0;
  private lastMoveAt = 0;

  // Tree view: world-space zoom/pan plus the two-pointer pinch baseline.
  private tree: StoryTree | null = null;
  private treeLayout: TreeGeometry | null = null;
  private treeZoom = 0.9;
  private treePanX = 0;
  private treePanY = 0;
  private treeDragFrom = { x: 0, y: 0, panX: 0, panY: 0 };
  private treePointers = new Map<number, { x: number; y: number }>();
  private pinchStart = 0;
  private pinchZoom = 0;
  private treeViewport: Rect = { x: 0, y: 0, w: 0, h: 0 };
  private treeControls: Array<{ rect: Rect; action: 'in' | 'out' | 'fit' }> = [];
  private treeButton: Rect = { x: 0, y: 0, w: 0, h: 0 };
  private treeFitPending = true;

  constructor(_host: SceneHost, data: GameData) {
    this.data = data;
  }

  enter(params?: unknown): void {
    this.params = (params as StorySceneParams) ?? null;
    if (this.params?.snapshot) restoreStorySnapshot(this.params.snapshot);
    this.now = 0;
    this.pressed = null;
    this.scroll = 0;
    this.scrollVelocity = 0;
    this.stage = this.params?.character ? 'campaign' : 'figures';
    this.openCharacter = this.params?.character ?? null;
    this.treeFitPending = true;
    this.layout();
    if (typeof window !== 'undefined') {
      window.addEventListener('wheel', this.onWheel, { passive: false });
    }
  }

  exit(): void {
    if (typeof window !== 'undefined') window.removeEventListener('wheel', this.onWheel);
  }

  reflow(): void {
    this.layout();
    this.treeFitPending = true;
  }

  update(dtMs: number): void {
    this.now += dtMs;
    if (this.lastLayoutFor !== LOGICAL_HEIGHT) this.layout();

    // Inertia + rubber-band spring for the two scrolling lists.
    if (!this.dragging && this.stage !== 'tree' && this.maxScroll >= 0) {
      const frames = Math.min(3, dtMs / 16.667);
      const boundsOut = this.scroll < 0 || this.scroll > this.maxScroll;
      if (boundsOut) {
        const target = this.scroll < 0 ? 0 : this.maxScroll;
        this.scroll += (target - this.scroll) * Math.min(1, 0.16 * frames);
        this.scrollVelocity *= 0.82;
        if (Math.abs(target - this.scroll) < 0.4) {
          this.scroll = target;
          this.scrollVelocity = 0;
        }
      } else if (Math.abs(this.scrollVelocity) > 0.02) {
        this.scroll += this.scrollVelocity * frames;
        this.scrollVelocity *= 0.93;
        if (this.scroll < 0 || this.scroll > this.maxScroll) this.scrollVelocity = 0;
      }
    }
  }

  private onWheel = (e: WheelEvent): void => {
    if (this.stage !== 'tree') return;
    e.preventDefault();
    const canvas = document.querySelector('canvas');
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * LOGICAL_WIDTH;
    const y = ((e.clientY - rect.top) / rect.height) * LOGICAL_HEIGHT;
    this.zoomTreeAt(e.deltaY < 0 ? 1.12 : 0.89, x, y);
  };

  onBack(): boolean {
    if (this.stage === 'tree') {
      this.stage = 'campaign';
      this.layout();
      return true;
    }
    if (this.stage === 'campaign') {
      this.stage = 'figures';
      this.openCharacter = null;
      this.scroll = 0;
      this.scrollVelocity = 0;
      this.layout();
      return true;
    }
    this.params?.onExit();
    return true;
  }

  // ---------------------------------------------------------------- stories

  private stories(): Story[] {
    return this.data.stories.stories;
  }

  private storyFor(id: string | null): Story | null {
    if (!id) return null;
    return this.stories().find((s) => s.character === id) ?? null;
  }

  private activeStory(): Story | null {
    return this.storyFor(this.openCharacter);
  }

  private runFor(story: Story): CampaignRun {
    const existing = runs[story.character];
    if (existing) return existing;
    const fresh = startRun(story);
    runs[story.character] = fresh;
    return fresh;
  }

  // ----------------------------------------------------------------- layout

  private layout(): void {
    this.lastLayoutFor = LOGICAL_HEIGHT;
    const headerTop = Math.round(Math.max(28, TOP_SAFE_PX * 0.34));
    this.backRect = { x: GUTTER, y: headerTop, w: 104, h: 104 };

    if (this.stage === 'figures') this.layoutFigures(headerTop);
    else if (this.stage === 'tree') {
      this.layoutTreeButton();
      this.layoutTree();
    } else this.layoutTimeline(headerTop);
  }

  private layoutFigures(headerTop: number): void {
    const cardsTop = headerTop + 300;
    const h = 200;
    const gap = 18;
    const figures = this.data.figures.figures;
    this.figureCards = figures.map((f, i) => {
      const story = this.storyFor(f.id);
      const chapters = story?.events.length ?? 0;
      return {
        id: f.id,
        name: f.name,
        title: f.title,
        dates: story ? dateRange(story) : '—',
        chapters,
        fate: story?.fateNodes.length ?? 0,
        story,
        accent: f.palette?.[0] ?? COLORS.gold,
        rect: { x: GUTTER, y: cardsTop + i * (h + gap), w: CARD_W, h },
      };
    });
    this.listTop = cardsTop;
    this.listBottom = LOGICAL_HEIGHT - 24;
    this.maxScroll = Math.max(0, cardsTop + this.figureCards.length * (h + gap) - this.listBottom + 40);
    this.scroll = Math.max(0, Math.min(this.scroll, this.maxScroll));
  }

  private timelineCards(story: Story, run: CampaignRun): TimelineCard[] {
    const cards: TimelineCard[] = [];
    const pad = 34;
    let y = this.listTop;
    const complete = isComplete(story, run);

    // Only chapters the player has actually reached. Anything ahead stays out
    // of the timeline; the tree shows it as an unknown node instead.
    const shown = complete
      ? story.events.slice(0, run.choices.length)
      : story.events.slice(0, Math.min(story.events.length, run.choices.length + 1));

    const textW = CARD_W - pad * 2;
    shown.forEach((event, i) => {
      const isCurrent = !complete && i === run.choices.length;
      const isPast = !isCurrent;
      let height: number;
      if (isCurrent) height = currentCardHeight(event, textW);
      else height = isPast ? pastCardHeight(event, textW) : 112;

      const rect: Rect = { x: GUTTER, y, w: CARD_W, h: height };
      const optionRects: Rect[] = [];
      if (isCurrent) {
        const baseY = y + height - pad - 2 * 132 - 18;
        optionRects.push({ x: rect.x + pad, y: baseY, w: textW, h: 120 });
        optionRects.push({ x: rect.x + pad, y: baseY + 132, w: textW, h: 120 });
      }
      cards.push({ kind: 'event', event, rect, height, optionRects });
      y += height + 18;
    });

    if (complete) {
      const ending = endingFor(story, run);
      const height = epilogueHeight(ending, textW);
      cards.push({
        kind: 'epilogue',
        rect: { x: GUTTER, y, w: CARD_W, h: height },
        height,
        optionRects: [],
        complete: true,
      });
      y += height + 22;
    }

    this.maxScroll = Math.max(0, y - this.listBottom);
    return cards;
  }

  private layoutTimeline(headerTop: number): void {
    const story = this.activeStory();
    if (!story) {
      this.stage = 'figures';
      this.layoutFigures(headerTop);
      return;
    }
    this.layoutTreeButton();
    this.listTop = Math.round(headerTop + 312);
    this.listBottom = LOGICAL_HEIGHT - 26;
    this.timeline = this.timelineCards(story, this.runFor(story));
    this.scroll = Math.max(0, Math.min(this.scroll, this.maxScroll));
    // Epilogue buttons sit at the bottom of the final card.
    const epi = this.timeline.find((c) => c.kind === 'epilogue');
    if (epi) {
      const w = (CARD_W - 34 * 2 - 16) / 2;
      this.restartRect = { x: epi.rect.x + 34, y: epi.rect.y + epi.height - 34 - 100, w, h: 100 };
      this.figuresRect = { x: epi.rect.x + 34 + w + 16, y: epi.rect.y + epi.height - 34 - 100, w, h: 100 };
    }
  }

  // ---------------------------------------------------------------- pointer

  onPointer(ev: PointerEventLike): void {
    if (this.stage === 'tree') {
      this.treePointer(ev);
      return;
    }

    const nowMs = typeof performance !== 'undefined' ? performance.now() : this.now;

    if (ev.type === 'down') {
      this.dragging = true;
      this.moved = false;
      this.dragFrom = ev.y;
      this.dragStartScroll = this.scroll;
      this.scrollVelocity = 0;
      this.lastMoveAt = nowMs;
      if (rectContains(this.backRect, ev.x, ev.y)) {
        this.pressed = 'back';
        this.dragging = false;
        return;
      }
      if (this.stage === 'figures') {
        const idx = this.figureCards.findIndex((c) => c.story && rectContains(c.rect, ev.x, ev.y));
        this.pressed = idx >= 0 ? `figure:${idx}` : null;
        if (idx < 0) {
          const locked = this.figureCards.find((c) => rectContains(c.rect, ev.x, ev.y));
          this.pressed = locked ? `locked:${locked.id}` : null;
        }
        return;
      }
      if (rectContains(this.treeButton, ev.x, ev.y)) {
        this.pressed = 'tree';
        this.dragging = false;
        return;
      }
      // Timeline taps only count once we know it was not a scroll.
      const opt = this.optionAt(ev.x, ev.y);
      const story = this.activeStory();
      const option = opt && story ? currentEvent(story, this.runFor(story))?.options.find((o) => o.id === opt.optionId) : null;
      const lock =
        story && option ? this.optionLock(story, option, this.runFor(story)) : null;
      this.pressed = opt && !lock ? `option:${opt.optionId}` : null;
      if (!opt && rectContains(this.shifted(this.restartRect), ev.x, ev.y)) this.pressed = 'restart';
      if (!opt && rectContains(this.shifted(this.figuresRect), ev.x, ev.y)) this.pressed = 'figures';
      return;
    }

    if (ev.type === 'move') {
      if (!this.dragging) return;
      const dy = ev.y - this.dragFrom;
      if (Math.abs(dy) > 10) this.moved = true;
      const raw = this.dragStartScroll - dy;
      const previous = this.scroll;
      if (raw < 0) this.scroll = raw * 0.34;
      else if (raw > this.maxScroll) this.scroll = this.maxScroll + (raw - this.maxScroll) * 0.34;
      else this.scroll = raw;
      const dt = Math.max(8, nowMs - this.lastMoveAt);
      this.scrollVelocity = ((this.scroll - previous) / dt) * 16.667;
      this.lastMoveAt = nowMs;
      return;
    }

    if (ev.type !== 'up') {
      this.dragging = false;
      return;
    }

    this.dragging = false;
    const was = this.pressed;
    this.pressed = null;
    if (this.moved) return; // inertia takes over; a scroll is not a tap
    this.scrollVelocity = 0;

    if (was === 'back' && rectContains(this.backRect, ev.x, ev.y)) {
      this.onBack();
      return;
    }

    if (this.stage === 'figures') {
      if (was?.startsWith('figure:')) {
        const idx = Number(was.slice(7));
        const card = this.figureCards[idx];
        if (card?.story && rectContains(card.rect, ev.x, ev.y)) this.openCampaign(card.story);
      }
      return;
    }

    if (was === 'tree' && rectContains(this.treeButton, ev.x, ev.y)) {
      this.openTree();
      return;
    }

    if (was === 'restart' && rectContains(this.shifted(this.restartRect), ev.x, ev.y)) {
      const story = this.activeStory();
      if (story) {
        runs[story.character] = startRun(story);
        this.scroll = 0;
        this.scrollVelocity = 0;
        this.layout();
      }
      return;
    }
    if (was === 'figures' && rectContains(this.shifted(this.figuresRect), ev.x, ev.y)) {
      this.stage = 'figures';
      this.openCharacter = null;
      this.scroll = 0;
      this.scrollVelocity = 0;
      this.layout();
      return;
    }

    if (was?.startsWith('option:')) {
      const optionId = was.slice(7) as 'canon' | 'diverge';
      const hit = this.optionAt(ev.x, ev.y);
      const story = this.activeStory();
      if (!hit || hit.optionId !== optionId || !story) return;
      const run = this.runFor(story);
      if (currentEvent(story, run)?.id !== hit.eventId) return;

      const next = choose(story, run, optionId);
      runs[story.character] = next;
      this.params?.onAutosave?.(storySnapshot());
      this.scrollVelocity = 0;
      this.layout();

      // Completed runs land on the epilogue; otherwise bring the new current
      // card under the header.
      if (isComplete(story, next)) {
        this.scroll = this.maxScroll;
      } else {
        const card = this.timeline.find((c) => c.event?.id === currentEvent(story, next)?.id);
        if (card) {
          const target = card.rect.y - this.listTop - 12;
          this.scroll = Math.max(0, Math.min(this.maxScroll, target));
        } else {
          this.scroll = 0;
        }
      }
    }
  }

  // ------------------------------------------------------------------- tree

  private openTree(): void {
    const story = this.activeStory();
    if (!story) return;
    this.tree = buildTree(story, this.runFor(story));
    this.treeLayout = layoutStoryTree(this.tree);
    this.stage = 'tree';
    this.treeFitPending = true;
    this.treePointers.clear();
    this.layout();
  }

  private layoutTree(): void {
    const top = this.backRect.y + 150;
    this.treeViewport = {
      x: 0,
      y: top,
      w: LOGICAL_WIDTH,
      h: Math.max(200, LOGICAL_HEIGHT - top - 28),
    };
    const size = 78;
    const x = LOGICAL_WIDTH - GUTTER - size;
    this.treeControls = [
      { rect: { x, y: this.treeViewport.y + 12, w: size, h: size }, action: 'in' },
      { rect: { x, y: this.treeViewport.y + 12 + size + 10, w: size, h: size }, action: 'out' },
      { rect: { x, y: this.treeViewport.y + 12 + (size + 10) * 2, w: size, h: size }, action: 'fit' },
    ];
    if (this.treeFitPending) {
      this.treeFitPending = false;
      this.centerTree();
    }
  }

  private layoutTreeButton(): void {
    const w = 132;
    const h = 52;
    this.treeButton = {
      x: LOGICAL_WIDTH - GUTTER - w,
      y: this.backRect.y + 48,
      w,
      h,
    };
  }

  /** Readable default: the current chapter sits in the upper third, with the
   *  near branches in frame so the fan is visible without dragging. */
  private centerTree(): void {
    const current = this.findCurrentNode();
    const focus = current ? this.nodePoint(current) : null;
    const camera = focusTransform(
      this.treeLayout ?? layoutStoryTree(this.tree ?? { nodes: [], edges: [], frontier: 0 }),
      this.treeViewport,
      focus,
    );
    this.treeZoom = camera.zoom;
    this.treePanX = camera.panX;
    this.treePanY = camera.panY;
  }

  /** Whole-life overview for the Fit button: the feather, edge to edge. */
  private fitTree(): void {
    if (!this.treeLayout) return;
    const fit = fitTransform(this.treeLayout, {
      w: this.treeViewport.w,
      h: this.treeViewport.h,
    });
    this.treeZoom = fit.zoom;
    this.treePanX = fit.panX;
    this.treePanY = fit.panY;
  }

  private findCurrentNode(): TreeNode | null {
    if (!this.tree) return null;
    return (
      this.tree.nodes.find((n) => n.current) ??
      this.tree.nodes.find((n) => n.kind === 'ending' && n.reached) ??
      this.tree.nodes[0] ??
      null
    );
  }

  private zoomTreeAt(factor: number, sx: number, sy: number): void {
    const cx = this.treeViewport.x + this.treeViewport.w / 2;
    const cy = this.treeViewport.y + this.treeViewport.h / 2;
    const wx = (sx - cx) / this.treeZoom - this.treePanX;
    const wy = (sy - cy) / this.treeZoom - this.treePanY;
    const next = Math.max(0.2, Math.min(2.4, this.treeZoom * factor));
    this.treePanX = (sx - cx) / next - wx;
    this.treePanY = (sy - cy) / next - wy;
    this.treeZoom = next;
  }

  private treePointer(ev: PointerEventLike): void {
    const nowMs = typeof performance !== 'undefined' ? performance.now() : this.now;
    if (ev.type === 'down') {
      const control = this.treeControls.find((c) => rectContains(c.rect, ev.x, ev.y));
      if (control) {
        this.pressed = `tree:${control.action}`;
        return;
      }
      if (rectContains(this.backRect, ev.x, ev.y)) {
        this.pressed = 'back';
        return;
      }
      this.treePointers.set(ev.id, { x: ev.x, y: ev.y });
      if (this.treePointers.size === 1) {
        this.treeDragFrom = { x: ev.x, y: ev.y, panX: this.treePanX, panY: this.treePanY };
        this.moved = false;
      } else if (this.treePointers.size === 2) {
        const [a, b] = [...this.treePointers.values()];
        this.pinchStart = Math.hypot((a?.x ?? 0) - (b?.x ?? 0), (a?.y ?? 0) - (b?.y ?? 0));
        this.pinchZoom = this.treeZoom;
      }
      this.lastMoveAt = nowMs;
      return;
    }

    if (ev.type === 'move') {
      if (!this.treePointers.has(ev.id)) return;
      this.treePointers.set(ev.id, { x: ev.x, y: ev.y });
      if (this.treePointers.size >= 2 && this.pinchStart > 4) {
        const [a, b] = [...this.treePointers.values()];
        const dist = Math.hypot((a?.x ?? 0) - (b?.x ?? 0), (a?.y ?? 0) - (b?.y ?? 0));
        this.treeZoom = Math.max(0.2, Math.min(2.4, this.pinchZoom * (dist / this.pinchStart)));
        this.moved = true;
        return;
      }
      if (this.treePointers.size === 1) {
        const dx = (ev.x - this.treeDragFrom.x) / this.treeZoom;
        const dy = (ev.y - this.treeDragFrom.y) / this.treeZoom;
        if (Math.hypot(ev.x - this.treeDragFrom.x, ev.y - this.treeDragFrom.y) > 8) this.moved = true;
        this.treePanX = this.treeDragFrom.panX + dx;
        this.treePanY = this.treeDragFrom.panY + dy;
      }
      this.lastMoveAt = nowMs;
      return;
    }

    // up / cancel
    this.treePointers.delete(ev.id);
    if (this.treePointers.size === 1) {
      const [p] = [...this.treePointers.values()];
      if (p) this.treeDragFrom = { x: p.x, y: p.y, panX: this.treePanX, panY: this.treePanY };
    }
    if (this.treePointers.size === 0) this.pinchStart = 0;
    const was = this.pressed;
    this.pressed = null;
    if (this.moved) {
      this.moved = false;
      return;
    }
    if (was?.startsWith('tree:')) {
      const action = was.slice(5);
      if (action === 'in') this.zoomTreeAt(1.18, LOGICAL_WIDTH / 2, this.treeViewport.y + this.treeViewport.h / 2);
      if (action === 'out') this.zoomTreeAt(1 / 1.18, LOGICAL_WIDTH / 2, this.treeViewport.y + this.treeViewport.h / 2);
      if (action === 'fit') this.fitTree();
      return;
    }
    if (was === 'back' && rectContains(this.backRect, ev.x, ev.y)) {
      this.stage = 'campaign';
      this.layout();
    }
  }

  /** A timeline rect in screen space, accounting for the current scroll. */
  private shifted(r: Rect): Rect {
    return { ...r, y: r.y - this.scroll };
  }

  /**
   * The option button under the finger. Option rects are stored in timeline
   * space, so the scroll offset is applied here rather than cached per frame.
   */
  private optionAt(x: number, y: number): { eventId: string; optionId: 'canon' | 'diverge' } | null {
    for (const card of this.timeline) {
      if (!card.event) continue;
      for (let i = 0; i < card.optionRects.length; i++) {
        const r = this.shifted(card.optionRects[i]!);
        if (rectContains(r, x, y)) {
          return { eventId: card.event.id, optionId: i === 0 ? 'canon' : 'diverge' };
        }
      }
    }
    return null;
  }

  private openCampaign(story: Story): void {
    this.stage = 'campaign';
    this.openCharacter = story.character;
    lastCharacter = story.character;
    this.scroll = 0;
    this.scrollVelocity = 0;
    this.treeButton = { x: 0, y: 0, w: 0, h: 0 };
    const run = this.runFor(story);
    this.layout();
    this.layoutTreeButton();
    if (isComplete(story, run)) this.scroll = this.maxScroll;
  }

  // ----------------------------------------------------------------- render

  render(ctx: CanvasRenderingContext2D): void {
    const story = this.activeStory();
    const accent = story
      ? (this.data.figures.figures.find((f) => f.id === story.character)?.palette?.[0] ?? COLORS.gold)
      : COLORS.gold;

    drawAtlasBackdrop(ctx, this.data.world, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    // Figure palette, laid over the atlas so each life feels differently lit.
    ctx.save();
    const glow = ctx.createRadialGradient(
      LOGICAL_WIDTH * 0.5,
      LOGICAL_HEIGHT * 0.12,
      40,
      LOGICAL_WIDTH * 0.5,
      LOGICAL_HEIGHT * 0.2,
      LOGICAL_HEIGHT * 0.9,
    );
    glow.addColorStop(0, `${accent}3d`);
    glow.addColorStop(0.45, 'rgba(10,17,40,0.35)');
    glow.addColorStop(1, 'rgba(6,11,26,0.86)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
    ctx.restore();

    if (this.stage === 'figures') this.renderFigures(ctx);
    else if (this.stage === 'tree') this.renderTree(ctx, story);
    else this.renderCampaign(ctx, story);
  }

  // ------------------------------------------------------------- tree render

  /** Card centre for a node, from the feather layout (see game/treeLayout). */
  private nodePoint(node: TreeNode): { x: number; y: number } {
    return this.treeLayout?.positions.get(node.id) ?? { x: 0, y: node.depth * ROW_FALLBACK };
  }

  private renderTree(ctx: CanvasRenderingContext2D, story: Story | null): void {
    if (!story) return;
    const run = this.runFor(story);
    const tree = this.tree ?? buildTree(story, run);
    this.tree = tree;
    if (!this.treeLayout) this.treeLayout = layoutStoryTree(tree);
    const figure = this.data.figures.figures.find((f) => f.id === story.character);
    const found = tree.nodes.filter((n) => n.kind === 'ending' && n.reached).length;
    const total = tree.nodes.filter((n) => n.kind === 'ending').length;

    this.renderHeader(
      ctx,
      figure?.name ?? story.character,
      `STORY TREE · ${run.choices.length}/${story.events.length} CHAPTERS · ${found}/${total} ENDINGS FOUND`,
    );

    // Legend under the header.
    const legendY = this.backRect.y + 124;
    let lx = GUTTER;
    const legend: Array<[string, string, boolean]> = [
      ['Reached', COLORS.gold, false],
      ['Unknown', 'rgba(186,199,222,0.55)', false],
      ['You are here', COLORS.goldBright, true],
    ];
    for (const [label, color, pulse] of legend) {
      ctx.beginPath();
      ctx.arc(lx + 7, legendY - 5, 7, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.globalAlpha = pulse ? 0.55 + 0.45 * Math.sin(this.now / 420) : 1;
      ctx.fill();
      ctx.globalAlpha = 1;
      drawText(ctx, label.toUpperCase(), lx + 22, legendY, {
        font: FONTS.body(13, 600),
        color: 'rgba(143,160,190,0.85)',
        letterSpacing: 1.2,
      });
      lx += label.length * 10 + 62;
    }

    const vp = this.treeViewport;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, vp.y, LOGICAL_WIDTH, vp.h);
    ctx.clip();
    // A soft well rather than a hard panel edge.
    const wash = ctx.createLinearGradient(0, vp.y, 0, vp.y + vp.h);
    wash.addColorStop(0, 'rgba(8,14,30,0.5)');
    wash.addColorStop(1, 'rgba(6,11,26,0.78)');
    ctx.fillStyle = wash;
    ctx.fillRect(0, vp.y, LOGICAL_WIDTH, vp.h);

    const cx = vp.x + vp.w / 2;
    const cy = vp.y + vp.h / 2;
    ctx.translate(cx, cy);
    ctx.scale(this.treeZoom, this.treeZoom);
    ctx.translate(this.treePanX, this.treePanY);

    // Edges first, so nodes sit on top of them.
    for (const edge of tree.edges) {
      const from = tree.nodes.find((n) => n.id === edge.from);
      const to = tree.nodes.find((n) => n.id === edge.to);
      if (!from || !to) continue;
      this.drawTreeEdge(ctx, from, to, edge);
    }

    for (const node of tree.nodes) this.drawTreeNode(ctx, node);

    ctx.restore();

    // Zoom controls, fixed to the screen.
    for (const control of this.treeControls) {
      const down = this.pressed === `tree:${control.action}`;
      fillRoundRect(ctx, { ...control.rect, y: control.rect.y + (down ? 2 : 0) }, 20, 'rgba(18,30,58,0.86)');
      strokeRoundRect(
        ctx,
        { ...control.rect, y: control.rect.y + (down ? 2 : 0) },
        20,
        'rgba(212,175,55,0.32)',
        1.2,
      );
      const mx = control.rect.x + control.rect.w / 2;
      const my = control.rect.y + control.rect.h / 2 + (down ? 2 : 0);
      ctx.strokeStyle = COLORS.gold;
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      if (control.action === 'in' || control.action === 'out') {
        ctx.beginPath();
        ctx.moveTo(mx - 12, my);
        ctx.lineTo(mx + 12, my);
        if (control.action === 'in') {
          ctx.moveTo(mx, my - 12);
          ctx.lineTo(mx, my + 12);
        }
        ctx.stroke();
      } else {
        for (const [x1, y1, x2, y2] of [
          [mx - 12, my - 6, mx + 12, my - 6],
          [mx - 12, my - 6, mx - 12, my + 12],
          [mx + 12, my + 6, mx - 12, my + 6],
          [mx + 12, my + 6, mx + 12, my - 12],
        ] as const) {
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();
        }
      }
    }

    const zoomLabel = `${Math.round(this.treeZoom * 100)}%`;
    drawText(ctx, zoomLabel, LOGICAL_WIDTH / 2, LOGICAL_HEIGHT - 18, {
      font: FONTS.body(15, 600),
      color: 'rgba(143,160,190,0.7)',
      align: 'center',
      letterSpacing: 1.4,
    });
    drawText(ctx, 'Drag to travel · pinch or scroll to zoom', LOGICAL_WIDTH / 2, vp.y + 22, {
      font: FONTS.body(14, 500),
      color: 'rgba(143,160,190,0.55)',
      align: 'center',
    });
  }

  private drawTreeEdge(
    ctx: CanvasRenderingContext2D,
    from: TreeNode,
    to: TreeNode,
    edge: TreeEdge,
  ): void {
    const a = this.nodePoint(from);
    const b = this.nodePoint(to);
    const halfW = 180;
    const halfH = 70;
    const startsSide = a.x !== b.x;
    const x1 = a.x + (startsSide ? (b.x > a.x ? halfW : -halfW) : 0);
    const y1 = a.y + (startsSide ? 10 : halfH);
    const x2 = b.x + (startsSide ? (b.x > a.x ? -halfW : halfW) : 0);
    const y2 = b.y + (startsSide ? 10 : -halfH);
    const reached = edge.reached;
    const color = reached ? COLORS.gold : 'rgba(120,138,170,0.34)';
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = reached ? 3.4 : 2.2;
    if (!reached) ctx.setLineDash([7, 7]);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    if (startsSide) {
      const mid = (x1 + x2) / 2;
      ctx.bezierCurveTo(mid, y1, mid, y2, x2, y2);
    } else {
      const bend = edge.kind === 'diverge' ? 30 : 0;
      ctx.bezierCurveTo(x1 + bend, y1 + 34, x2 + bend, y2 - 34, x2, y2);
    }
    ctx.stroke();
    ctx.setLineDash([]);
    // Arrow head at the target end.
    const angle = startsSide ? (b.x > a.x ? 0 : Math.PI) : Math.PI / 2;
    ctx.translate(x2, y2);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-11, -6);
    ctx.lineTo(-11, 6);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.restore();
  }

  private drawTreeNode(ctx: CanvasRenderingContext2D, node: TreeNode): void {
    const p = this.nodePoint(node);
    const w = TREE_BOX.w;
    const h = TREE_BOX.h;
    const rect: Rect = { x: p.x - w / 2, y: p.y - h / 2, w, h };
    const pulse = 0.55 + 0.45 * Math.sin(this.now / 380);

    if (node.kind === 'ending') {
      const accent = node.canon ? COLORS.gold : endingAccent(node.endingType);
      if (!node.reached) {
        // Sealed, not invisible: a locked ending still has to show that the
        // branch exists, or the tree looks like a bare spine.
        fillRoundRect(ctx, rect, 18, 'rgba(31,43,73,0.94)');
        strokeRoundRect(ctx, rect, 18, 'rgba(150,170,205,0.36)', 1.5);
        ctx.setLineDash([7, 6]);
        strokeRoundRect(ctx, rect, 18, 'rgba(150,170,205,0.28)', 1.5);
        ctx.setLineDash([]);
        drawText(ctx, '?', p.x, p.y + 24, {
          font: FONTS.display(58, 700),
          color: 'rgba(186,199,222,0.6)',
          align: 'center',
        });
        return;
      }
      fillRoundRect(ctx, rect, 18, 'rgba(24,36,64,0.96)');
      strokeRoundRect(ctx, rect, 18, `${accent}cc`, 2);
      drawText(ctx, endingLabel(node.endingType), rect.x + 22, rect.y + 34, {
        font: FONTS.body(19, 700),
        color: accent,
        letterSpacing: 2,
      });
      const lines = wrapTextLines(node.title, w - 44, FONTS.display(34, 700)).slice(0, 2);
      lines.forEach((line, i) => {
        drawText(ctx, line, rect.x + 22, rect.y + 78 + i * 38, {
          font: FONTS.display(34, 700),
          color: COLORS.parchment,
        });
      });
      return;
    }

    if (!node.reached) {
      fillRoundRect(ctx, rect, 18, 'rgba(26,37,62,0.94)');
      strokeRoundRect(ctx, rect, 18, 'rgba(146,166,200,0.34)', 1.5);
      ctx.setLineDash([7, 6]);
      strokeRoundRect(ctx, rect, 18, 'rgba(146,166,200,0.26)', 1.5);
      ctx.setLineDash([]);
      drawText(ctx, '?', p.x, p.y + 16, {
        font: FONTS.display(38, 700),
        color: 'rgba(186,199,222,0.62)',
        align: 'center',
      });
      return;
    }

    fillRoundRect(ctx, rect, 18, node.current ? 'rgba(30,44,76,0.98)' : 'rgba(22,34,60,0.95)');
    strokeRoundRect(
      ctx,
      rect,
      18,
      node.current ? `rgba(212,175,55,${0.55 + 0.35 * pulse})` : 'rgba(212,175,55,0.62)',
      node.current ? 3 : 1.6,
    );
    if (node.current) {
      ctx.save();
      ctx.shadowColor = 'rgba(212,175,55,0.4)';
      ctx.shadowBlur = 26;
      strokeRoundRect(ctx, rect, 18, 'rgba(212,175,55,0.32)', 2);
      ctx.restore();
    }

    const year = `${Math.abs(node.year)} ${node.year < 0 ? 'BCE' : 'CE'}`;
    drawText(ctx, year, rect.x + 22, rect.y + 32, {
      font: FONTS.body(21, 700),
      color: COLORS.gold,
      letterSpacing: 1.8,
    });
    if (node.taken) {
      drawText(ctx, node.taken === 'canon' ? 'CANON' : 'DIVERGED', rect.x + w - 22, rect.y + 32, {
        font: FONTS.body(18, 700),
        color: node.taken === 'canon' ? COLORS.gold : COLORS.steelBright,
        align: 'right',
        letterSpacing: 1.6,
      });
    } else if (node.current) {
      drawText(ctx, 'NOW', rect.x + w - 22, rect.y + 32, {
        font: FONTS.body(19, 700),
        color: COLORS.goldBright,
        align: 'right',
        letterSpacing: 1.8,
      });
    }
    const lines = wrapTextLines(node.title, w - 44, FONTS.display(34, 700)).slice(0, 2);
    lines.forEach((line, i) => {
      drawText(ctx, line, rect.x + 22, rect.y + 76 + i * 38, {
        font: FONTS.display(34, 700),
        color: COLORS.parchment,
      });
    });
  }

  private renderHeader(ctx: CanvasRenderingContext2D, title: string, sub: string): void {
    // A navy cap so scrolled cards never collide with the status area.
    const capH = this.listTop > 0 ? this.listTop + 8 : Math.round(TOP_SAFE_PX);
    const cap = ctx.createLinearGradient(0, 0, 0, capH);
    cap.addColorStop(0, 'rgba(10,17,40,0.98)');
    cap.addColorStop(0.8, 'rgba(10,17,40,0.92)');
    cap.addColorStop(1, 'rgba(10,17,40,0)');
    ctx.fillStyle = cap;
    ctx.fillRect(0, 0, LOGICAL_WIDTH, capH);

    this.drawBack(ctx);

    const x = GUTTER + 132;
    drawText(ctx, title, x, this.backRect.y + 42, {
      font: FONTS.display(48, 700),
      color: COLORS.parchment,
    });
    if (sub) {
      drawText(ctx, sub, x, this.backRect.y + 84, {
        font: FONTS.body(24, 500),
        color: COLORS.textMuted,
        letterSpacing: 1.6,
      });
    }
  }

  private drawBack(ctx: CanvasRenderingContext2D): void {
    const r = this.backRect;
    const down = this.pressed === 'back';
    fillRoundRect(ctx, { ...r, y: r.y + (down ? 3 : 0) }, 52, 'rgba(18,30,58,0.72)');
    strokeRoundRect(ctx, { ...r, y: r.y + (down ? 3 : 0) }, 52, COLORS.glassEdge, 2);
    ctx.save();
    ctx.strokeStyle = COLORS.gold;
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const cx = r.x + r.w / 2;
    const cy = r.y + r.h / 2 + (down ? 3 : 0);
    ctx.beginPath();
    ctx.moveTo(cx + 10, cy - 18);
    ctx.lineTo(cx - 10, cy);
    ctx.lineTo(cx + 10, cy + 18);
    ctx.stroke();
    ctx.restore();
  }

  private renderFigures(ctx: CanvasRenderingContext2D): void {
    this.renderHeader(
      ctx,
      'Choose a life',
      `${this.stories().length} campaigns · ${this.totalEvents()} authored events`,
    );

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, this.listTop - 6, LOGICAL_WIDTH, this.listBottom - this.listTop + 6);
    ctx.clip();
    for (const card of this.figureCards) {
      const y = card.rect.y - this.scroll;
      if (y > this.listBottom || y + card.rect.h < this.listTop - 10) continue;
      this.drawFigureCard(ctx, card, y);
    }
    ctx.restore();

    this.drawScrollHint(ctx);
  }

  private totalEvents(): number {
    return this.stories().reduce((n, s) => n + s.events.length, 0);
  }

  private drawFigureCard(ctx: CanvasRenderingContext2D, card: FigureCard, y: number): void {
    const h = card.rect.h;
    const open = card.story !== null;
    const pressed = this.pressed === `figure:${this.figureCards.indexOf(card)}`;
    const dy = pressed ? 3 : 0;

    fillRoundRect(ctx, { x: card.rect.x, y: y + dy, w: CARD_W, h }, 24, open ? 'rgba(18,30,58,0.78)' : 'rgba(14,22,42,0.55)');
    strokeRoundRect(
      ctx,
      { x: card.rect.x, y: y + dy, w: CARD_W, h },
      24,
      open ? 'rgba(212,175,55,0.34)' : 'rgba(74,111,165,0.18)',
      2,
    );
    // Accent spine, the same language as the mode cards.
    fillRoundRect(ctx, { x: card.rect.x, y: y + dy + 24, w: 5, h: h - 48 }, 3, open ? card.accent : 'rgba(120,135,160,0.35)');

    const padX = 34;
    const x = card.rect.x + padX;
    const nameColor = open ? COLORS.parchment : 'rgba(232,226,212,0.45)';

    drawText(ctx, card.dates, card.rect.x + CARD_W - padX, y + dy + 52, {
      font: FONTS.body(22, 600),
      color: open ? COLORS.textMuted : 'rgba(143,160,190,0.5)',
      align: 'right',
      letterSpacing: 1.2,
    });
    drawText(ctx, card.name, x, y + dy + 66, {
      font: FONTS.display(46, 700),
      color: nameColor,
    });
    drawText(ctx, card.title.toUpperCase(), x, y + dy + 104, {
      font: FONTS.body(20, 600),
      color: open ? card.accent : 'rgba(143,160,190,0.45)',
      letterSpacing: 1.8,
    });

    if (open) {
      const run = runs[card.id];
      const done = run ? run.choices.length : 0;
      const meta = `${card.chapters} chapters${card.fate ? ` · ${card.fate} fate node${card.fate > 1 ? 's' : ''}` : ''}`;
      drawText(ctx, meta, x, y + dy + 150, {
        font: FONTS.body(24, 500),
        color: COLORS.textMuted,
      });
      if (done > 0) {
        const label = done >= card.chapters ? 'COMPLETE' : `RESUME · ${done}/${card.chapters}`;
        const w = label.length * 12 + 28;
        fillRoundRect(ctx, { x: x + 8, y: y + dy + h - 56, w, h: 38 }, 19, 'rgba(212,175,55,0.14)');
        drawText(ctx, label, x + 8 + w / 2, y + dy + h - 30, {
          font: FONTS.body(20, 700),
          color: COLORS.goldBright,
          align: 'center',
          letterSpacing: 1.2,
        });
      }
      drawText(ctx, 'OPEN  ›', card.rect.x + CARD_W - padX, y + dy + h - 30, {
        font: FONTS.body(22, 700),
        color: COLORS.gold,
        align: 'right',
        letterSpacing: 2,
      });
    } else {
      drawText(ctx, 'No campaign written yet', x, y + dy + 148, {
        font: FONTS.body(23, 500),
        color: 'rgba(143,160,190,0.55)',
      });
    }
  }

  private drawScrollHint(ctx: CanvasRenderingContext2D): void {
    if (this.maxScroll <= 0) return;
    const trackH = this.listBottom - this.listTop - 24;
    const thumbH = Math.max(80, trackH * ((this.listBottom - this.listTop) / (this.maxScroll + this.listBottom - this.listTop)));
    const t = this.maxScroll > 0 ? this.scroll / this.maxScroll : 0;
    const y = this.listTop + 12 + t * (trackH - thumbH);
    fillRoundRect(ctx, { x: LOGICAL_WIDTH - 12, y, w: 4, h: thumbH }, 2, 'rgba(212,175,55,0.28)');
  }

  // --------------------------------------------------------------- campaign

  private renderCampaign(ctx: CanvasRenderingContext2D, story: Story | null): void {
    if (!story) return;
    const run = this.runFor(story);
    const complete = isComplete(story, run);
    const chapter = Math.min(run.choices.length + (complete ? 0 : 1), story.events.length);
    const figure = this.data.figures.figures.find((f) => f.id === story.character);
    const title = figure?.name ?? story.character;
    this.renderHeader(
      ctx,
      title,
      `${dateRange(story)} · ${chapter} OF ${story.events.length} CHAPTERS`,
    );

    // Resource chips, right under the header, above the scrolling list.
    const chipsY = this.backRect.y + 118;
    this.drawResourceChips(ctx, run, chipsY);
    this.drawStatStrip(ctx, run, chipsY + 54);
    this.drawTreeButton(ctx);

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, this.listTop - 6, LOGICAL_WIDTH, this.listBottom - this.listTop + 6);
    ctx.clip();

    for (const card of this.timeline) {
      const y = card.rect.y - this.scroll;
      if (y > this.listBottom || y + card.height < this.listTop - 20) continue;
      if (card.kind === 'epilogue') this.drawEpilogue(ctx, card, y, run);
      else if (card.event) this.drawEventCard(ctx, card, card.event, y, story, run);
    }
    ctx.restore();

    // Bottom fade so cards dissolve rather than cut at the edge.
    const fadeH = 90;
    const fade = ctx.createLinearGradient(0, this.listBottom - fadeH, 0, this.listBottom);
    fade.addColorStop(0, 'rgba(10,17,40,0)');
    fade.addColorStop(1, 'rgba(8,13,28,0.95)');
    ctx.fillStyle = fade;
    ctx.fillRect(0, this.listBottom - fadeH, LOGICAL_WIDTH, fadeH);
  }

  private drawResourceChips(ctx: CanvasRenderingContext2D, run: CampaignRun, y: number): void {
    const items: Array<[string, number, string]> = [
      ['Influence', run.resources.influence, COLORS.gold],
      ['Coin', run.resources.coin, COLORS.steelBright],
      ['Manpower', run.resources.manpower, COLORS.parchmentDim],
    ];
    let x = GUTTER;
    for (const [name, value, color] of items) {
      const text = `${name} ${value}`;
      const w = 28 + text.length * 12.4;
      fillRoundRect(ctx, { x, y, w, h: 44 }, 22, 'rgba(18,30,58,0.7)');
      strokeRoundRect(ctx, { x, y, w, h: 44 }, 22, 'rgba(74,111,165,0.32)', 1.5);
      drawText(ctx, text, x + 16, y + 29, {
        font: FONTS.body(21, 600),
        color,
        letterSpacing: 0.4,
      });
      x += w + 10;
    }
  }

  /** Five Free Play stats, compact enough to fit under the resources. */
  private drawStatStrip(ctx: CanvasRenderingContext2D, run: CampaignRun, y: number): void {
    const gap = 8;
    const w = (CARD_W - gap * 4) / 5;
    const tint: Record<string, string> = {
      smart: '#9BB8E0',
      looks: '#D9B9A0',
      happiness: '#7FBF8A',
      sadness: '#C98C86',
      fitness: '#C7B27A',
    };
    STAT_KEYS.forEach((key, i) => {
      const x = GUTTER + i * (w + gap);
      const value = run.stats[key];
      fillRoundRect(ctx, { x, y, w, h: 42 }, 13, 'rgba(16,27,52,0.72)');
      drawText(ctx, STAT_LABELS[key].toUpperCase(), x + 12, y + 18, {
        font: FONTS.body(12, 700),
        color: 'rgba(143,160,190,0.9)',
        letterSpacing: 0.9,
      });
      drawText(ctx, `${value}`, x + w - 10, y + 27, {
        font: FONTS.body(19, 700),
        color: tint[key] ?? COLORS.parchment,
        align: 'right',
      });
      ctx.fillStyle = 'rgba(143,160,190,0.14)';
      ctx.fillRect(x + 12, y + 33, w - 24, 3);
      ctx.fillStyle = tint[key] ?? COLORS.gold;
      ctx.fillRect(x + 12, y + 33, (w - 24) * (value / 100), 3);
    });
  }

  private drawTreeButton(ctx: CanvasRenderingContext2D): void {
    const r = this.treeButton;
    if (r.w <= 0) return;
    const down = this.pressed === 'tree';
    fillRoundRect(ctx, { ...r, y: r.y + (down ? 3 : 0) }, 26, 'rgba(18,30,58,0.78)');
    strokeRoundRect(ctx, { ...r, y: r.y + (down ? 3 : 0) }, 26, 'rgba(212,175,55,0.4)', 1.5);
    // Three connected nodes, the tree in miniature.
    const cx = r.x + 26;
    const cy = r.y + r.h / 2 + (down ? 3 : 0);
    ctx.strokeStyle = COLORS.gold;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 10);
    ctx.lineTo(cx, cy + 10);
    ctx.moveTo(cx, cy - 10);
    ctx.lineTo(cx + 12, cy - 2);
    ctx.stroke();
    for (const [dx, dy, rr] of [[0, -10, 4], [0, 10, 4], [12, -2, 4]] as const) {
      ctx.beginPath();
      ctx.arc(cx + dx, cy + dy, rr, 0, Math.PI * 2);
      ctx.fillStyle = COLORS.gold;
      ctx.fill();
    }
    drawText(ctx, 'TREE', r.x + 46, cy + 8, {
      font: FONTS.body(20, 700),
      color: COLORS.gold,
      letterSpacing: 1.6,
    });
  }

  private drawEventCard(
    ctx: CanvasRenderingContext2D,
    card: TimelineCard,
    event: StoryEvent,
    y: number,
    story: Story,
    run: CampaignRun,
  ): void {
    const idx = story.events.indexOf(event);
    const isCurrent = idx === run.index && !isComplete(story, run);
    const isPast = idx < run.index;
    const choice = run.choices[idx];
    const isFate = story.fateNodes.includes(event.id);
    const pad = 34;
    const x = card.rect.x;
    const h = card.height;

    const alpha = isCurrent ? 1 : isPast ? 0.94 : 0.52;
    ctx.save();
    ctx.globalAlpha = alpha;

    fillRoundRect(ctx, { x, y, w: CARD_W, h }, 22, isCurrent ? 'rgba(24,37,68,0.94)' : 'rgba(18,28,52,0.8)');
    strokeRoundRect(
      ctx,
      { x, y, w: CARD_W, h },
      22,
      isCurrent ? 'rgba(212,175,55,0.5)' : isPast ? 'rgba(212,175,55,0.22)' : 'rgba(74,111,165,0.16)',
      isCurrent ? 2 : 1,
    );
    if (isCurrent) {
      ctx.save();
      ctx.shadowColor = 'rgba(212,175,55,0.35)';
      ctx.shadowBlur = 28;
      strokeRoundRect(ctx, { x, y, w: CARD_W, h }, 22, 'rgba(212,175,55,0.35)', 2);
      ctx.restore();
    }
    // Left rule: date side of the timeline.
    fillRoundRect(ctx, { x, y: y + 20, w: 5, h: h - 40 }, 3, isFate ? COLORS.crimson : COLORS.gold);

    // ---- year + place row
    const yearText = `${Math.abs(event.year)} ${event.year < 0 ? 'BCE' : 'CE'}`;
    drawText(ctx, yearText, x + pad, y + pad + 6, {
      font: FONTS.body(23, 700),
      color: isFate ? '#D98C7A' : COLORS.gold,
      letterSpacing: 2,
    });
    const yearW = 210;
    const place = `${event.place.name.toUpperCase()} · ${seasonName(event.season).toUpperCase()}`;
    drawText(ctx, place, x + pad + yearW, y + pad + 6, {
      font: FONTS.body(19, 600),
      color: 'rgba(143,160,190,0.85)',
      letterSpacing: 1.3,
      maxWidth: CARD_W - pad * 2 - yearW,
    });
    if (isFate && isCurrent) {
      const tag = 'FATE NODE';
      const w = tag.length * 11 + 26;
      fillRoundRect(ctx, { x: x + CARD_W - pad - w, y: y + pad - 4, w, h: 34 }, 17, 'rgba(140,58,58,0.28)');
      drawText(ctx, tag, x + CARD_W - pad - w / 2, y + pad + 18, {
        font: FONTS.body(17, 700),
        color: '#E3A091',
        align: 'center',
        letterSpacing: 1.4,
      });
    }

    // ---- title
    const titleY = y + pad + 62;
    const titleFont = FONTS.display(isCurrent ? 44 : 36, 700);
    const titleLines = wrapText(ctx, event.title, CARD_W - pad * 2 - 20, titleFont);
    let ty = titleY;
    for (const line of titleLines.slice(0, 2)) {
      drawText(ctx, line, x + pad, ty, { font: titleFont, color: isCurrent ? COLORS.parchment : 'rgba(232,226,212,0.8)' });
      ty += isCurrent ? 50 : 42;
    }

    if (isPast) {
      // What the player chose, and what it cost.
      const label = choice ? choice.label : '—';
      const statChip = choice
        ? Object.entries(choice.statDeltas)
            .slice(0, 1)
            .map(([k, v]) => formatStatDelta(k as keyof typeof STAT_LABELS, v as number))[0]
        : undefined;
      drawText(ctx, label, x + pad, y + h - 30, {
        font: FONTS.body(23, 500),
        color: 'rgba(214,202,178,0.82)',
        maxWidth: CARD_W - pad * 2 - 260,
      });
      const right = statChip ?? (choice ? formatDelta('influence', choice.deltas.influence ?? 0) : '');
      if (right) {
        drawText(ctx, right, x + CARD_W - pad, y + h - 30, {
          font: FONTS.body(16, 700),
          color: right.startsWith('+') ? '#A9D3B2' : '#D9A096',
          align: 'right',
          letterSpacing: 0.4,
        });
      }
      ctx.restore();
      return;
    }

    if (!isCurrent) {
      // A chapter the player has not reached: no title, no spoiler.
      drawText(ctx, `${idx + 1}`, x + pad, y + 66, {
        font: FONTS.display(44, 700),
        color: 'rgba(143,160,190,0.32)',
      });
      drawText(ctx, '?', x + CARD_W - pad, y + 66, {
        font: FONTS.display(44, 700),
        color: 'rgba(143,160,190,0.45)',
        align: 'right',
      });
      drawText(ctx, 'SEALED', x + pad, y + 98, {
        font: FONTS.body(15, 700),
        color: 'rgba(143,160,190,0.45)',
        letterSpacing: 2,
      });
      ctx.restore();
      return;
    }

    // ---- current card body
    let cy = ty + 10;
    const bodyFont = FONTS.body(27, 400);
    const lines = wrapText(ctx, event.summary, CARD_W - pad * 2, bodyFont);
    for (const line of lines) {
      drawText(ctx, line, x + pad, cy, { font: bodyFont, color: 'rgba(232,226,212,0.92)' });
      cy += 39;
    }
    cy += 8;

    const whyFont = FONTS.body(24, 400);
    for (const line of wrapText(ctx, event.why, CARD_W - pad * 2, whyFont)) {
      drawText(ctx, line, x + pad, cy, {
        font: whyFont,
        color: 'rgba(143,160,190,0.92)',
      });
      cy += 34;
    }

    // Divider with the choice prompt.
    ctx.strokeStyle = 'rgba(212,175,55,0.18)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x + pad, cy);
    ctx.lineTo(x + CARD_W - pad, cy);
    ctx.stroke();
    cy += 26;
    const prompt = 'YOUR MOVE';
    drawText(ctx, prompt, x + pad, cy, {
      font: FONTS.body(18, 700),
      color: 'rgba(143,160,190,0.9)',
      letterSpacing: 2.2,
    });
    cy += 12;
    const choiceLinesText = wrapText(ctx, event.choice, CARD_W - pad * 2, FONTS.body(25, 500));
    for (const line of choiceLinesText.slice(0, 2)) {
      drawText(ctx, line, x + pad, cy + 24, {
        font: FONTS.body(25, 500),
        color: COLORS.parchmentDim,
      });
      cy += 32;
      // Choice block height is mirrored in currentCardHeight().
    }

    // ---- option buttons
    card.optionRects.forEach((r, i) => {
      const option = event.options[i]!;
      const lock = this.optionLock(story, option, run);
      this.drawOption(
        ctx,
        this.shifted(r),
        option,
        lock ? false : this.pressed === `option:${option.id}`,
        i === 0,
        lock,
      );
    });

    ctx.restore();
  }

  /** Requirement text for the ending attached to a divergence option. */
  private optionLock(story: Story, option: StoryEvent['options'][number], run: CampaignRun): string | null {
    if (!option.ending) return null;
    const ending =
      story.endings.find((e) => e.id === option.ending) ??
      (story.canonEnding.id === option.ending ? story.canonEnding : null);
    if (!ending?.requires) return null;
    return endingRequirementMet(ending, run) ? null : endingRequirementLabel(ending);
  }

  private drawOption(
    ctx: CanvasRenderingContext2D,
    r: Rect,
    option: StoryEvent['options'][number],
    pressed: boolean,
    canon: boolean,
    /** Non-null when the branch's ending needs stats this run does not have. */
    lock: string | null = null,
  ): void {
    const dy = pressed ? 3 : 0;
    const locked = lock !== null && !canon;
    const base = locked
      ? 'rgba(14,21,38,0.58)'
      : canon
        ? 'rgba(212,175,55,0.1)'
        : 'rgba(74,111,165,0.14)';
    fillRoundRect(ctx, { ...r, y: r.y + dy }, 18, base);
    strokeRoundRect(
      ctx,
      { ...r, y: r.y + dy },
      18,
      locked
        ? 'rgba(120,138,170,0.2)'
        : canon
          ? 'rgba(212,175,55,0.55)'
          : 'rgba(124,155,201,0.42)',
      1.5,
    );

    const labelFont = FONTS.body(26, 600);
    const labelLines = wrapText(ctx, option.label, r.w - 44 - 168, labelFont).slice(0, 2);
    let ly = r.y + dy + (labelLines.length === 1 ? 46 : 34);
    for (const line of labelLines) {
      drawText(ctx, line, r.x + 22, ly, {
        font: labelFont,
        color: locked ? 'rgba(214,226,242,0.45)' : canon ? COLORS.parchment : '#D6E2F2',
      });
      ly += 32;
    }
    drawText(
      ctx,
      locked ? `LOCKED · NEEDS ${lock}` : canon ? 'CANON' : 'DIVERGE',
      r.x + 22,
      r.y + dy + r.h - 20,
      {
        font: FONTS.body(15, 700),
        color: locked ? '#D9A096' : canon ? COLORS.gold : COLORS.steelBright,
        letterSpacing: 1.4,
        maxWidth: r.w - 190,
      },
    );

    // Resource chips, stacked on the right.
    const chips = option.effects
      .filter((e) => e.resource && typeof e.amount === 'number')
      .map((e) => formatDelta(e.resource as 'influence', e.amount as number));
    let cy = r.y + dy + 18;
    for (const chip of chips.slice(0, 2)) {
      const positive = chip.startsWith('+');
      const w = Math.max(108, chip.length * 10 + 18);
      fillRoundRect(
        ctx,
        { x: r.x + r.w - w - 16, y: cy, w, h: 30 },
        15,
        positive ? 'rgba(123,191,138,0.13)' : 'rgba(194,90,74,0.15)',
      );
      drawText(ctx, chip, r.x + r.w - w / 2 - 16, cy + 21, {
        font: FONTS.body(15, 700),
        color: positive ? COLORS.positive : '#E3A091',
        align: 'center',
      });
      cy += 36;
    }

    // Stat deltas sit along the bottom, where the eye lands after the label.
    let sx = r.x + 112;
    for (const key of STAT_KEYS) {
      const amount = option.stats[key];
      if (!amount) continue;
      const chip = formatStatDelta(key, amount);
      const w = chip.length * 9 + 18;
      const positive = amount > 0;
      fillRoundRect(
        ctx,
        { x: sx, y: r.y + dy + r.h - 40, w, h: 26 },
        13,
        positive ? 'rgba(123,191,138,0.1)' : 'rgba(194,90,74,0.12)',
      );
      drawText(ctx, chip, sx + w / 2, r.y + dy + r.h - 22, {
        font: FONTS.body(13, 600),
        color: positive ? '#A9D3B2' : '#D9A096',
        align: 'center',
      });
      sx += w + 6;
    }

    if (option.ending) {
      const tag = 'ENDS THIS LIFE';
      const w = tag.length * 9 + 20;
      fillRoundRect(
        ctx,
        { x: r.x + r.w - w - 16, y: r.y + dy + r.h - 40, w, h: 26 },
        13,
        'rgba(212,175,55,0.16)',
      );
      drawText(ctx, tag, r.x + r.w - w / 2 - 16, r.y + dy + r.h - 22, {
        font: FONTS.body(13, 700),
        color: COLORS.goldBright,
        align: 'center',
        letterSpacing: 0.8,
      });
    }
  }

  private drawEpilogue(
    ctx: CanvasRenderingContext2D,
    card: TimelineCard,
    y: number,
    run: CampaignRun,
  ): void {
    const story = this.activeStory();
    const ending = story ? endingFor(story, run) : null;
    const x = card.rect.x;
    const pad = 34;
    const textW = CARD_W - pad * 2;
    const canon = !ending || ending.type === 'canon';
    const accent = canon ? COLORS.gold : endingAccent(ending?.type);

    fillRoundRect(ctx, { x, y, w: CARD_W, h: card.height }, 24, 'rgba(24,37,68,0.96)');
    strokeRoundRect(ctx, { x, y, w: CARD_W, h: card.height }, 24, `${accent}88`, 2);
    ctx.save();
    ctx.shadowColor = `${accent}44`;
    ctx.shadowBlur = 34;
    strokeRoundRect(ctx, { x, y, w: CARD_W, h: card.height }, 24, `${accent}33`, 2);
    ctx.restore();

    const kicker = canon ? 'THE RECORD CLOSES · CANON' : 'THE RECORD CLOSES · ALTERNATE HISTORY';
    drawText(ctx, kicker, x + pad, y + 40, {
      font: FONTS.body(16, 700),
      color: accent,
      letterSpacing: 2.2,
    });

    const titleFont = FONTS.display(38, 700);
    let ty = y + 84;
    if (ending) {
      for (const line of wrapText(ctx, ending.title, textW, titleFont).slice(0, 2)) {
        drawText(ctx, line, x + pad, ty, { font: titleFont, color: COLORS.parchment });
        ty += 44;
      }
      ty += 6;
      const bodyFont = FONTS.body(22, 400);
      for (const line of wrapText(ctx, ending.text, textW, bodyFont)) {
        drawText(ctx, line, x + pad, ty, { font: bodyFont, color: 'rgba(226,219,204,0.9)' });
        ty += 31;
      }
    }
    ty += 16;

    const statLine = STAT_KEYS.map((k) => `${STAT_LABELS[k]} ${run.stats[k]}`).join('  ·  ');
    drawText(ctx, statLine, x + pad, ty, {
      font: FONTS.body(18, 500),
      color: 'rgba(201,188,164,0.9)',
    });
    ty += 28;
    drawText(
      ctx,
      `${run.choices.length} chapters lived · Legacy ${legacyScore(run)} · ${run.resources.influence} influence · ${run.resources.coin} coin`,
      x + pad,
      ty,
      {
        font: FONTS.body(17, 500),
        color: 'rgba(143,160,190,0.9)',
      },
    );

    const diverged = run.choices.filter((c) => c.optionId === 'diverge').length;
    const verdict =
      diverged === 0
        ? 'You kept to the record from first page to last.'
        : `You left the record ${diverged} time${diverged === 1 ? '' : 's'}.`;
    drawText(ctx, verdict, x + pad, ty + 30, {
      font: FONTS.body(20, 400),
      color: 'rgba(226,219,204,0.82)',
      maxWidth: textW,
    });

    for (const [r, label, primary] of [
      [this.restartRect, 'RUN AGAIN', true],
      [this.figuresRect, 'OTHER LIVES', false],
    ] as Array<[Rect, string, boolean]>) {
      const down = (primary && this.pressed === 'restart') || (!primary && this.pressed === 'figures');
      const rect = { x: r.x, y: y + (r.y - card.rect.y) + (down ? 3 : 0), w: r.w, h: r.h };
      fillRoundRect(ctx, rect, 20, primary ? COLORS.gold : 'rgba(74,111,165,0.24)');
      strokeRoundRect(
        ctx,
        rect,
        20,
        primary ? COLORS.goldBright : 'rgba(124,155,201,0.4)',
        1.5,
      );
      drawText(ctx, label, rect.x + rect.w / 2, rect.y + rect.h / 2 + 8, {
        font: FONTS.body(23, 700),
        color: primary ? COLORS.ink : COLORS.parchment,
        align: 'center',
        letterSpacing: 1.6,
      });
    }
  }

}

/** Wrapping helper that also works when the font is not yet loaded. */
function wrapTextLines(text: string, width: number, font: string): string[] {
  // Canvas is unavailable at layout time in tests; approximate 0.5em glyphs.
  const size = Number(/(\d+)px/.exec(font)?.[1] ?? 28);
  const perLine = Math.max(8, Math.floor(width / (size * 0.52)));
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    if ((line + ' ' + w).trim().length > perLine && line) {
      lines.push(line.trim());
      line = w;
    } else {
      line = `${line} ${w}`.trim();
    }
  }
  if (line) lines.push(line);
  return lines;
}

function pastCardHeight(event: StoryEvent, textW: number): number {
  const tl = Math.min(2, wrapTextLines(event.title, textW - 20, FONTS.display(36, 700)).length);
  return Math.max(210, 34 + 62 + tl * 42 + 48);
}

function epilogueHeight(ending: StoryEnding | null, textW: number): number {
  if (!ending) return 420;
  const tl = Math.min(2, wrapTextLines(ending.title, textW, FONTS.display(38, 700)).length);
  const xl = wrapTextLines(ending.text, textW, FONTS.body(22, 400)).length;
  return 34 + 40 + tl * 44 + 10 + xl * 31 + 16 + 28 + 28 + 30 + 34 + 100 + 34;
}

function endingAccent(type: StoryEnding['type'] | undefined): string {
  switch (type) {
    case 'battle':
      return '#C98C6A';
    case 'assassination':
      return '#C97A7A';
    case 'old-age':
      return '#8FA7C9';
    case 'alt-history':
      return '#B49AC9';
    default:
      return COLORS.gold;
  }
}

function endingLabel(type: StoryEnding['type']): string {
  switch (type) {
    case 'battle':
      return 'BATTLE ENDING';
    case 'assassination':
      return 'ASSASSINATION';
    case 'old-age':
      return 'OLD AGE';
    case 'alt-history':
      return 'ALTERNATE HISTORY';
    default:
      return 'CANON ENDING';
  }
}

/**
 * Height of the expanded current card. The renderer walks the same sequence,
 * so a change here must be mirrored in drawEventCard's cursor arithmetic.
 */
function currentCardHeight(event: StoryEvent, textW: number): number {
  const tl = Math.min(2, wrapTextLines(event.title, textW - 20, FONTS.display(44, 700)).length);
  const sl = wrapTextLines(event.summary, textW, FONTS.body(27, 400)).length;
  const wl = wrapTextLines(event.why, textW, FONTS.body(24, 400)).length;
  const cl = Math.min(2, wrapTextLines(event.choice, textW, FONTS.body(25, 500)).length);
  return 34 + 62 + tl * 50 + 10 + sl * 39 + 8 + wl * 34 + 26 + 24 + cl * 32 + 30 + 2 * 132 + 18 + 34;
}
