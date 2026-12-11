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

import type { Scene, SceneHost } from '../core/router';
import {
  COLORS,
  FONTS,
  LOGICAL_HEIGHT,
  LOGICAL_WIDTH,
  TOP_SAFE_PX,
  type Rect,
} from '../core/theme';
import type { GameData } from '../data/schemas';
import type { Story, StoryEvent } from '../data/storySchema';
import {
  choose,
  currentEvent,
  formatDelta,
  isComplete,
  legacyScore,
  startRun,
  type CampaignRun,
} from '../game/campaign';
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

/** Progress survives leaving the scene; it is a session, not a save file. */
const runs: Record<string, CampaignRun> = {};

const GUTTER = 40;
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
  private stage: 'figures' | 'campaign' = 'figures';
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

  constructor(_host: SceneHost, data: GameData) {
    this.data = data;
  }

  enter(params?: unknown): void {
    this.params = (params as StorySceneParams) ?? null;
    this.now = 0;
    this.pressed = null;
    this.scroll = 0;
    this.stage = this.params?.character ? 'campaign' : 'figures';
    this.openCharacter = this.params?.character ?? null;
    this.layout();
  }

  exit(): void {}

  reflow(): void {
    this.layout();
  }

  update(dtMs: number): void {
    this.now += dtMs;
    if (this.lastLayoutFor !== LOGICAL_HEIGHT) this.layout();
    // Ease the scroll toward its target so a flick settles instead of sticking.
  }

  onBack(): boolean {
    if (this.stage === 'campaign') {
      this.stage = 'figures';
      this.openCharacter = null;
      this.scroll = 0;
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
    else this.layoutTimeline(headerTop);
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

    if (isComplete(story, run)) {
      const height = 360;
      cards.push({
        kind: 'epilogue',
        rect: { x: GUTTER, y, w: CARD_W, h: height },
        height,
        optionRects: [],
        complete: true,
      });
      y += height + 22;
    }

    const textW = CARD_W - pad * 2;

    story.events.forEach((event, i) => {
      const isCurrent = i === run.index && !isComplete(story, run);
      const isPast = i < run.index;
      let height: number;

      if (isCurrent) {
        height = currentCardHeight(event, textW);
      } else {
        height = isPast ? 170 : 112;
      }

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
    this.listTop = Math.round(headerTop + 250);
    this.listBottom = LOGICAL_HEIGHT - 26;
    this.timeline = this.timelineCards(story, this.runFor(story));
    this.scroll = Math.max(0, Math.min(this.scroll, this.maxScroll));
    // Epilogue buttons sit inside the first card.
    const epi = this.timeline.find((c) => c.kind === 'epilogue');
    if (epi) {
      const w = (CARD_W - 34 * 2 - 16) / 2;
      this.restartRect = { x: epi.rect.x + 34, y: epi.rect.y + 236, w, h: 100 };
      this.figuresRect = { x: epi.rect.x + 34 + w + 16, y: epi.rect.y + 236, w, h: 100 };
    }
  }

  // ---------------------------------------------------------------- pointer

  onPointer(ev: { type: string; x: number; y: number }): void {
    if (ev.type === 'down') {
      this.dragging = true;
      this.moved = false;
      this.dragFrom = ev.y;
      this.dragStartScroll = this.scroll;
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
      // Timeline taps only count once we know it was not a scroll.
      const opt = this.optionAt(ev.x, ev.y);
      this.pressed = opt ? `option:${opt.optionId}` : null;
      if (!opt && rectContains(this.shifted(this.restartRect), ev.x, ev.y)) this.pressed = 'restart';
      if (!opt && rectContains(this.shifted(this.figuresRect), ev.x, ev.y)) this.pressed = 'figures';
      return;
    }

    if (ev.type === 'move') {
      if (!this.dragging) return;
      const dy = ev.y - this.dragFrom;
      if (Math.abs(dy) > 10) this.moved = true;
      this.scroll = Math.max(0, Math.min(this.maxScroll, this.dragStartScroll - dy));
      return;
    }

    if (ev.type !== 'up') {
      this.dragging = false;
      return;
    }

    this.dragging = false;
    const was = this.pressed;
    this.pressed = null;
    if (this.moved) return; // a scroll is not a tap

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

    if (was === 'restart' && rectContains(this.shifted(this.restartRect), ev.x, ev.y)) {
      const story = this.activeStory();
      if (story) {
        runs[story.character] = startRun(story);
        this.scroll = 0;
        this.layout();
      }
      return;
    }
    if (was === 'figures' && rectContains(this.shifted(this.figuresRect), ev.x, ev.y)) {
      this.stage = 'figures';
      this.openCharacter = null;
      this.scroll = 0;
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
      this.layout();

      // Keep the newly current card in view, just under the header.
      const card = this.timeline.find((c) => c.event?.id === currentEvent(story, next)?.id);
      if (card) {
        const target = card.rect.y - this.listTop - 12;
        this.scroll = Math.max(0, Math.min(this.maxScroll, target));
      } else {
        this.scroll = 0;
      }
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
    this.scroll = 0;
    this.runFor(story);
    this.layout();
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
    else this.renderCampaign(ctx, story);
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
    const chapter = Math.min(run.index + 1, story.events.length);
    const figure = this.data.figures.figures.find((f) => f.id === story.character);
    const title = figure?.name ?? story.character;

    this.renderHeader(ctx, title, `${dateRange(story)} · ${chapter} OF ${story.events.length} CHAPTERS`);

    // Resource chips, right under the header, above the scrolling list.
    const chipsY = this.backRect.y + 118;
    this.drawResourceChips(ctx, run, chipsY);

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

    const alpha = isCurrent ? 1 : isPast ? 0.9 : 0.52;
    ctx.save();
    ctx.globalAlpha = alpha;

    fillRoundRect(ctx, { x, y, w: CARD_W, h }, 22, isCurrent ? 'rgba(20,33,62,0.92)' : 'rgba(15,25,46,0.72)');
    strokeRoundRect(
      ctx,
      { x, y, w: CARD_W, h },
      22,
      isCurrent ? 'rgba(212,175,55,0.55)' : isPast ? 'rgba(212,175,55,0.2)' : 'rgba(74,111,165,0.16)',
      isCurrent ? 2.5 : 1.5,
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
      drawText(ctx, label, x + pad, y + h - 58, {
        font: FONTS.body(24, 500),
        color: 'rgba(201,188,164,0.8)',
        maxWidth: CARD_W - pad * 2 - 220,
      });
      const delta = choice ? Object.entries(choice.deltas) : [];
      const chips = delta.map(([k, v]) => formatDelta(k as 'influence', v as number));
      let cx = x + CARD_W - pad;
      for (const chip of chips.reverse()) {
        const w = chip.length * 11 + 22;
        const positive = chip.startsWith('+');
        cx -= w;
        fillRoundRect(ctx, { x: cx, y: y + h - 78, w, h: 34 }, 17, positive ? 'rgba(123,191,138,0.12)' : 'rgba(194,90,74,0.14)');
        drawText(ctx, chip, cx + w / 2, y + h - 55, {
          font: FONTS.body(17, 600),
          color: positive ? COLORS.positive : '#D98C7A',
          align: 'center',
        });
        cx -= 8;
      }
      ctx.restore();
      return;
    }

    if (!isCurrent) {
      drawText(ctx, 'SEALED', x + CARD_W - pad, y + pad + 6, {
        font: FONTS.body(17, 700),
        color: 'rgba(143,160,190,0.55)',
        align: 'right',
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
      this.drawOption(ctx, this.shifted(r), option, this.pressed === `option:${option.id}`, i === 0);
    });

    ctx.restore();
  }

  private drawOption(
    ctx: CanvasRenderingContext2D,
    r: Rect,
    option: StoryEvent['options'][number],
    pressed: boolean,
    canon: boolean,
  ): void {
    const dy = pressed ? 3 : 0;
    const base = canon ? 'rgba(212,175,55,0.1)' : 'rgba(74,111,165,0.14)';
    fillRoundRect(ctx, { ...r, y: r.y + dy }, 18, base);
    strokeRoundRect(ctx, { ...r, y: r.y + dy }, 18, canon ? 'rgba(212,175,55,0.6)' : 'rgba(124,155,201,0.5)', 2);

    const inner = r.w - 44;
    const labelFont = FONTS.body(26, 600);
    const labelLines = wrapText(ctx, option.label, inner - 170, labelFont).slice(0, 2);
    let ly = r.y + dy + (labelLines.length === 1 ? 48 : 36);
    for (const line of labelLines) {
      drawText(ctx, line, r.x + 22, ly, {
        font: labelFont,
        color: canon ? COLORS.parchment : '#D6E2F2',
      });
      ly += 32;
    }
    drawText(ctx, canon ? 'CANON' : 'DIVERGE', r.x + 22, r.y + dy + r.h - 22, {
      font: FONTS.body(16, 700),
      color: canon ? COLORS.gold : COLORS.steelBright,
      letterSpacing: 1.8,
    });

    // Effect chips, stacked on the right.
    const chips = option.effects
      .filter((e) => e.resource && typeof e.amount === 'number')
      .map((e) => formatDelta(e.resource as 'influence', e.amount as number));
    let cy = r.y + dy + 22;
    for (const chip of chips) {
      const positive = chip.startsWith('+');
      const w = Math.max(112, chip.length * 10.4 + 20);
      fillRoundRect(ctx, { x: r.x + r.w - w - 18, y: cy, w, h: 32 }, 16, positive ? 'rgba(123,191,138,0.14)' : 'rgba(194,90,74,0.16)');
      drawText(ctx, chip, r.x + r.w - w / 2 - 18, cy + 22, {
        font: FONTS.body(16, 700),
        color: positive ? COLORS.positive : '#E3A091',
        align: 'center',
      });
      cy += 40;
    }
  }

  private drawEpilogue(
    ctx: CanvasRenderingContext2D,
    card: TimelineCard,
    y: number,
    run: CampaignRun,
  ): void {
    const x = card.rect.x;
    const pad = 34;
    fillRoundRect(ctx, { x, y, w: CARD_W, h: card.height }, 22, 'rgba(20,33,62,0.94)');
    strokeRoundRect(ctx, { x, y, w: CARD_W, h: card.height }, 22, 'rgba(212,175,55,0.55)', 2.5);

    drawText(ctx, 'THE RECORD CLOSES', x + pad, y + 58, {
      font: FONTS.body(18, 700),
      color: COLORS.gold,
      letterSpacing: 2.4,
    });
    drawText(ctx, `${run.choices.length} chapters lived`, x + pad, y + 112, {
      font: FONTS.display(40, 700),
      color: COLORS.parchment,
    });
    drawText(ctx, `Legacy ${legacyScore(run)} · ${run.resources.influence} influence · ${run.resources.coin} coin`, x + pad, y + 154, {
      font: FONTS.body(23, 500),
      color: COLORS.textMuted,
    });
    const diverged = run.choices.filter((c) => c.optionId === 'diverge').length;
    drawText(
      ctx,
      diverged === 0
        ? 'You kept to the record from first page to last.'
        : `You left the record ${diverged} time${diverged === 1 ? '' : 's'}.`,
      x + pad,
      y + 196,
      { font: FONTS.body(24, 400), color: 'rgba(232,226,212,0.88)', maxWidth: CARD_W - pad * 2 },
    );

    for (const [r, label, primary] of [
      [this.restartRect, 'RUN AGAIN', true],
      [this.figuresRect, 'OTHER LIVES', false],
    ] as Array<[Rect, string, boolean]>) {
      const down = (primary && this.pressed === 'restart') || (!primary && this.pressed === 'figures');
      fillRoundRect(ctx, { x: r.x, y: y + (r.y - card.rect.y) + (down ? 3 : 0), w: r.w, h: r.h }, 18, primary ? COLORS.gold : 'rgba(74,111,165,0.22)');
      strokeRoundRect(ctx, { x: r.x, y: y + (r.y - card.rect.y) + (down ? 3 : 0), w: r.w, h: r.h }, 18, primary ? COLORS.goldBright : 'rgba(124,155,201,0.5)', 2);
      drawText(ctx, label, r.x + r.w / 2, y + (r.y - card.rect.y) + r.h / 2 + 8 + (down ? 3 : 0), {
        font: FONTS.body(24, 700),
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
