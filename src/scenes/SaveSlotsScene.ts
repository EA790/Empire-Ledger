/**
 * Save slots: one autosave plus fifteen manual slots, for both modes.
 *
 * Load and save share the same grid. In load mode a filled slot resumes; in
 * save mode a slot writes the state handed in by the scene that opened it.
 * Free Play hands over a GameState; Story Mode hands over its campaign runs.
 */

import type { PointerEventLike, Scene, SceneHost } from '../core/router';
import { COLORS, FONTS, LOGICAL_HEIGHT, LOGICAL_WIDTH, TOP_SAFE_PX, type Rect } from '../core/theme';
import { drawAtlasBackdrop } from '../ui/backdrop';
import { drawText, fillRoundRect, rectContains, strokeRoundRect } from '../ui/draw';
import {
  AUTOSAVE_SLOT,
  SLOT_COUNT,
  listSaves,
  loadGame,
  saveGame,
  type SaveSlot,
} from '../game/save';
import {
  listStorySlots,
  loadStory,
  saveStory,
  type StorySlotInfo,
  type StorySnapshot,
} from '../game/storySaves';
import type { GameData } from '../data/schemas';
import type { GameState } from '../game/state';

export interface SaveSlotsParams {
  mode: 'free' | 'story';
  intent: 'load' | 'save';
  onBack(): void;
  onLoadFree?(state: GameState): void;
  onLoadStory?(snapshot: StorySnapshot): void;
  onNewGame?(): void;
  /** Present in save mode for Free Play. */
  freeState?: GameState;
  /** Present in save mode for Story Mode. */
  storySnapshot?: StorySnapshot;
}

interface SlotCard {
  slot: number;
  rect: Rect;
  filled: boolean;
  title: string;
  sub: string;
  savedAt: string | null;
}

const GUTTER = 40;
const CARD_W = (LOGICAL_WIDTH - GUTTER * 2 - 16) / 2;
const CARD_H = 132;

export class SaveSlotsScene implements Scene {
  readonly name = 'SaveSlotsScene';

  private data: GameData;
  private params: SaveSlotsParams | null = null;
  private cards: SlotCard[] = [];
  private backRect: Rect = { x: 0, y: 0, w: 0, h: 0 };
  private newRect: Rect = { x: 0, y: 0, w: 0, h: 0 };
  private pressed: string | null = null;
  private now = 0;
  private listTop = 0;
  private loading = true;
  private toast = '';
  private toastUntil = 0;
  private lastLayoutFor = 0;

  constructor(_host: SceneHost, data: GameData) {
    this.data = data;
  }

  enter(params?: unknown): void {
    this.params = (params as SaveSlotsParams) ?? null;
    this.pressed = null;
    this.toast = '';
    this.loading = true;
    this.layout();
    void this.refresh();
  }

  exit(): void {}

  reflow(): void {
    this.layout();
  }

  update(dtMs: number): void {
    this.now += dtMs;
    if (this.lastLayoutFor !== LOGICAL_HEIGHT) this.layout();
    if (this.toast && this.now > this.toastUntil) this.toast = '';
  }

  private layout(): void {
    this.lastLayoutFor = LOGICAL_HEIGHT;
    const top = Math.round(Math.max(28, TOP_SAFE_PX * 0.36));
    this.backRect = { x: GUTTER, y: top, w: 96, h: 96 };
    this.listTop = top + 340;
    this.newRect = { x: GUTTER, y: LOGICAL_HEIGHT - 150, w: LOGICAL_WIDTH - GUTTER * 2, h: 104 };
    this.cards = Array.from({ length: SLOT_COUNT + 1 }, (_, slot) => ({
      slot,
      rect: {
        x: GUTTER + (slot % 2) * (CARD_W + 16),
        y: this.listTop + Math.floor(slot / 2) * (CARD_H + 14),
        w: CARD_W,
        h: CARD_H,
      },
      filled: false,
      title: '',
      sub: '',
      savedAt: null,
    }));
  }

  private async refresh(): Promise<void> {
    const mode = this.params?.mode ?? 'free';
    if (mode === 'free') {
      const rows: SaveSlot[] = await listSaves('free');
      for (const card of this.cards) {
        const row = rows.find((r) => r.slot === card.slot);
        card.filled = Boolean(row?.filled);
        card.savedAt = row?.savedAt ?? null;
        card.title = row?.playerName || (card.slot === AUTOSAVE_SLOT ? 'Autosave' : 'An empire');
        card.sub = row?.filled ? row.summary : '';
      }
    } else {
      const rows: StorySlotInfo[] = await listStorySlots();
      for (const card of this.cards) {
        const row = rows.find((r) => r.slot === card.slot);
        card.filled = Boolean(row?.filled);
        card.savedAt = row?.savedAt ?? null;
        card.title = row?.title ? titleFor(row.title) : card.slot === AUTOSAVE_SLOT ? 'Autosave' : 'A life';
        card.sub = row?.filled ? `${row.figures} lives · chapter ${row.chapter}` : '';
      }
    }
    this.loading = false;
  }

  onBack(): boolean {
    this.params?.onBack();
    return true;
  }

  onPointer(ev: PointerEventLike): void {
    if (ev.type === 'down') {
      if (rectContains(this.backRect, ev.x, ev.y)) this.pressed = 'back';
      else if (this.params?.onNewGame && rectContains(this.newRect, ev.x, ev.y)) this.pressed = 'new';
      else {
        const card = this.cards.find((c) => rectContains(c.rect, ev.x, ev.y));
        this.pressed = card ? `slot:${card.slot}` : null;
      }
      return;
    }
    if (ev.type !== 'up') return;
    const was = this.pressed;
    this.pressed = null;
    if (was === 'back' && rectContains(this.backRect, ev.x, ev.y)) {
      this.params?.onBack();
      return;
    }
    if (was === 'new' && rectContains(this.newRect, ev.x, ev.y)) {
      this.params?.onNewGame?.();
      return;
    }
    if (!was?.startsWith('slot:')) return;
    const slot = Number(was.slice(5));
    const card = this.cards.find((c) => c.slot === slot);
    if (!card || !rectContains(card.rect, ev.x, ev.y)) return;
    if (this.params?.intent === 'save') void this.saveTo(slot);
    else void this.loadFrom(slot, card.filled);
  }

  private async saveTo(slot: number): Promise<void> {
    const params = this.params;
    if (!params) return;
    if (params.mode === 'free' && params.freeState) {
      await saveGame(params.freeState, 'free', slot);
    } else if (params.mode === 'story' && params.storySnapshot) {
      await saveStory(slot, params.storySnapshot);
    } else {
      this.flash('Nothing to save in this life');
      return;
    }
    await this.refresh();
    this.flash(slot === AUTOSAVE_SLOT ? 'Autosave written' : `Saved to slot ${slot}`);
  }

  private async loadFrom(slot: number, filled: boolean): Promise<void> {
    if (!filled) {
      this.flash('That slot is empty');
      return;
    }
    const params = this.params;
    if (!params) return;
    if (params.mode === 'free') {
      const result = await loadGame('free', slot);
      if (!result.ok || !result.state) {
        this.flash(result.reason ?? 'Could not read that save');
        return;
      }
      params.onLoadFree?.(result.state);
    } else {
      const snapshot = await loadStory(slot);
      if (!snapshot) {
        this.flash('That story save is unreadable');
        return;
      }
      params.onLoadStory?.(snapshot);
    }
  }

  private flash(message: string): void {
    this.toast = message;
    this.toastUntil = this.now + 2200;
  }

  render(ctx: CanvasRenderingContext2D): void {
    drawAtlasBackdrop(ctx, this.data.world, LOGICAL_WIDTH, LOGICAL_HEIGHT);
    const ground = ctx.createLinearGradient(0, 0, 0, LOGICAL_HEIGHT);
    ground.addColorStop(0, 'rgba(18,30,58,0.97)');
    ground.addColorStop(0.5, 'rgba(10,17,40,0.985)');
    ground.addColorStop(1, 'rgba(6,11,26,1)');
    ctx.fillStyle = ground;
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    this.drawHeader(ctx);
    for (const card of this.cards) this.drawCard(ctx, card);
    this.drawFooter(ctx);

    if (this.toast) {
      const w = Math.min(LOGICAL_WIDTH - 96, Math.max(420, this.toast.length * 20));
      const r = { x: (LOGICAL_WIDTH - w) / 2, y: LOGICAL_HEIGHT - 300, w, h: 72 };
      fillRoundRect(ctx, r, 18, 'rgba(212,175,55,0.96)');
      drawText(ctx, this.toast, LOGICAL_WIDTH / 2, r.y + 46, {
        font: FONTS.body(19, 700),
        color: COLORS.ink,
        align: 'center',
        maxWidth: r.w - 32,
      });
    }
  }

  private drawHeader(ctx: CanvasRenderingContext2D): void {
    const r = this.backRect;
    const down = this.pressed === 'back';
    fillRoundRect(ctx, { ...r, y: r.y + (down ? 3 : 0) }, 48, 'rgba(18,30,58,0.72)');
    strokeRoundRect(ctx, { ...r, y: r.y + (down ? 3 : 0) }, 48, COLORS.glassEdge, 1.4);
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

    const save = this.params?.intent === 'save';
    drawText(ctx, this.params?.mode === 'story' ? 'STORY MODE' : 'FREE PLAY', GUTTER, r.y + 34, {
      font: FONTS.body(15, 700),
      color: COLORS.gold,
      letterSpacing: 2.4,
    });
    drawText(ctx, save ? 'Save this life' : 'Load a life', GUTTER, r.y + 88, {
      font: FONTS.display(46, 700),
      color: COLORS.parchment,
      maxWidth: LOGICAL_WIDTH - GUTTER * 2,
    });
    drawText(
      ctx,
      save
        ? 'Choose a slot. Autosave belongs to the game; the fifteen below are yours.'
        : 'Fifteen saved lives and the autosave. Tap one to continue.',
      GUTTER,
      r.y + 136,
      {
        font: FONTS.body(19, 400),
        color: 'rgba(159,174,199,0.9)',
        maxWidth: LOGICAL_WIDTH - GUTTER * 2,
      },
    );
  }

  private drawCard(ctx: CanvasRenderingContext2D, card: SlotCard): void {
    const r = card.rect;
    const auto = card.slot === AUTOSAVE_SLOT;
    const down = this.pressed === `slot:${card.slot}`;
    const y = r.y + (down ? 2 : 0);
    fillRoundRect(
      ctx,
      { ...r, y },
      18,
      card.filled ? 'rgba(27,39,68,0.92)' : 'rgba(16,24,44,0.72)',
    );
    strokeRoundRect(
      ctx,
      { ...r, y },
      18,
      card.filled ? 'rgba(212,175,55,0.42)' : 'rgba(120,138,170,0.16)',
      card.filled ? 1.4 : 1,
    );

    drawText(ctx, auto ? 'AUTOSAVE' : `SLOT ${String(card.slot).padStart(2, '0')}`, r.x + 22, y + 30, {
      font: FONTS.body(13, 700),
      color: auto ? COLORS.goldBright : 'rgba(143,160,190,0.9)',
      letterSpacing: 1.6,
    });
    drawText(ctx, this.loading ? 'Reading…' : card.filled ? card.title : 'Empty', r.x + 22, y + 66, {
      font: FONTS.display(26, 700),
      color: card.filled ? COLORS.parchment : 'rgba(180,190,208,0.55)',
      maxWidth: r.w - 44,
    });
    if (card.filled && card.sub) {
      drawText(ctx, card.sub, r.x + 22, y + 94, {
        font: FONTS.body(16, 400),
        color: 'rgba(159,174,199,0.9)',
        maxWidth: r.w - 44,
      });
    }
    if (card.filled && card.savedAt) {
      drawText(ctx, card.savedAt.slice(0, 10), r.x + 22, y + 118, {
        font: FONTS.body(13, 500),
        color: 'rgba(143,160,190,0.7)',
      });
    } else if (!card.filled && this.params?.intent === 'save') {
      drawText(ctx, 'Tap to write this life', r.x + 22, y + 100, {
        font: FONTS.body(15, 500),
        color: 'rgba(143,160,190,0.6)',
      });
    }
  }

  private drawFooter(ctx: CanvasRenderingContext2D): void {
    if (this.params?.intent === 'save') {
      const r = this.newRect;
      fillRoundRect(ctx, r, 20, 'rgba(22,32,54,0.8)');
      strokeRoundRect(ctx, r, 20, 'rgba(120,138,170,0.2)', 1);
      drawText(ctx, 'THE GAME ALSO AUTOSAVES EVERY SEASON', LOGICAL_WIDTH / 2, r.y + 44, {
        font: FONTS.body(14, 600),
        color: 'rgba(159,174,199,0.75)',
        align: 'center',
        letterSpacing: 1.2,
      });
      drawText(ctx, 'Manual slots never overwrite themselves', LOGICAL_WIDTH / 2, r.y + 74, {
        font: FONTS.body(15, 500),
        color: 'rgba(143,160,190,0.6)',
        align: 'center',
      });
      return;
    }
    if (!this.params?.onNewGame) return;
    const r = this.newRect;
    const down = this.pressed === 'new';
    fillRoundRect(ctx, { ...r, y: r.y + (down ? 3 : 0) }, 24, COLORS.gold);
    drawText(ctx, 'BEGIN A NEW LIFE', LOGICAL_WIDTH / 2, r.y + 62 + (down ? 3 : 0), {
      font: FONTS.body(21, 700),
      color: COLORS.ink,
      align: 'center',
      letterSpacing: 2.2,
    });
  }
}

function titleFor(id: string): string {
  return id
    .split(/[_-]/)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

