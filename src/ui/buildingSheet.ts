/** Building inspection sheet: production, worker slots, upgrade/demolish. */

import { COLORS, FONTS, LOGICAL_HEIGHT, LOGICAL_WIDTH } from '../core/theme';
import { drawButton, drawText, fillRoundRect, rectContains, strokeRoundRect } from '../ui/draw';
import type { BuildingDef } from '../game/cityEconomy';
import type { ResourcePool } from '../game/state';
import { RESOURCE_KEYS } from '../game/state';
import { formatPool } from './cityTray';
import type { Tile } from '../game/cityMap';
import type { LandValueBreakdown } from '../game/landValue';

export const SHEET_H = 420;

export interface SheetData {
  tile: Tile;
  def: BuildingDef;
  output: ResourcePool;
  adjacency: ResourcePool;
  employed: number;
  idle: number;
  land?: LandValueBreakdown;
  /** Next level's land requirement, if it can still upgrade. */
  nextLevelAt?: number;
  /** 0..1 progress toward the next level. */
  growth?: number;
}

export class BuildingSheet {
  open = false;
  private anim = 0;
  data: SheetData | null = null;
  onAssign: ((tileIndex: number, delta: number) => void) | null = null;
  onUpgrade: ((tileIndex: number) => void) | null = null;
  onDemolish: ((tileIndex: number) => void) | null = null;
  onClose: (() => void) | null = null;

  rect = { x: 0, y: LOGICAL_HEIGHT - SHEET_H, w: LOGICAL_WIDTH, h: SHEET_H };
  private closeRect = { x: LOGICAL_WIDTH - 104, y: LOGICAL_HEIGHT - SHEET_H + 22, w: 72, h: 72 };
  private upgradeRect = { x: 32, y: 0, w: 0, h: 86 };
  private demolishRect = { x: 0, y: 0, w: 0, h: 86 };
  private slotRects: Array<{ x: number; y: number; w: number; h: number }> = [];

  show(data: SheetData): void {
    this.data = data;
    this.open = true;
  }

  hide(): void {
    this.open = false;
  }

  update(dtMs: number): void {
    const target = this.open ? 1 : 0;
    const step = dtMs / 150;
    this.anim = target > this.anim ? Math.min(1, this.anim + step) : Math.max(0, this.anim - step);
  }

  handlePointer(type: 'down' | 'up', x: number, y: number): boolean {
    if (!this.open || this.anim < 0.5) return false;
    if (type === 'down') return true;
    if (rectContains(this.closeRect, x, y)) {
      this.onClose?.();
      return true;
    }
    if (this.data) {
      if (rectContains(this.upgradeRect, x, y)) {
        this.onUpgrade?.(this.data.tile.i);
        return true;
      }
      if (rectContains(this.demolishRect, x, y)) {
        this.onDemolish?.(this.data.tile.i);
        return true;
      }
      for (let s = 0; s < this.slotRects.length; s++) {
        const r = this.slotRects[s];
        if (r && rectContains(r, x, y)) {
          const filled = s < this.data.employed;
          this.onAssign?.(this.data.tile.i, filled ? -1 : 1);
          return true;
        }
      }
    }
    if (y < this.rect.y) this.onClose?.();
    return true;
  }

  layout(): void {
    const top = LOGICAL_HEIGHT - SHEET_H;
    this.upgradeRect = { x: 32, y: top + SHEET_H - 116, w: (LOGICAL_WIDTH - 96) / 2, h: 84 };
    this.demolishRect = { x: 64 + (LOGICAL_WIDTH - 96) / 2, y: top + SHEET_H - 116, w: (LOGICAL_WIDTH - 96) / 2, h: 84 };
    const slots = this.data?.def.workers ?? 0;
    this.slotRects = [];
    const slotSize = 68;
    for (let i = 0; i < slots; i++) {
      this.slotRects.push({ x: 32 + i * (slotSize + 12), y: top + 236, w: slotSize, h: slotSize });
    }
  }

  render(ctx: CanvasRenderingContext2D): void {
    if (this.anim <= 0.01 || !this.data) return;
    this.layout();
    const ease = 1 - Math.pow(1 - this.anim, 3);
    const offset = (1 - ease) * SHEET_H;
    const top = LOGICAL_HEIGHT - SHEET_H;

    ctx.save();
    ctx.globalAlpha = 0.5 * ease;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, LOGICAL_WIDTH, top);
    ctx.restore();

    ctx.save();
    ctx.translate(0, offset);
    fillRoundRect(ctx, { x: 0, y: top, w: LOGICAL_WIDTH, h: SHEET_H + 30 }, 30, COLORS.panel);
    fillRoundRect(ctx, { x: LOGICAL_WIDTH / 2 - 44, y: top + 12, w: 88, h: 7 }, 4, COLORS.hairline);

    const { def, tile, output, adjacency, employed, idle, land, nextLevelAt } = this.data;
    const maxed = tile.level >= 3;

    drawText(ctx, def.category.toUpperCase(), 32, top + 56, {
      font: FONTS.mono(19, 600),
      color: COLORS.textMuted,
      letterSpacing: 3,
    });
    drawText(ctx, `${def.name}  ·  Lv ${tile.level}`, 32, top + 106, {
      font: FONTS.display(44, 700),
      color: COLORS.parchment,
    });
    for (let i = 0; i < 3; i++) {
      const filled = i < tile.level;
      fillRoundRect(
        ctx,
        { x: 34 + i * 30, y: top + 122, w: 22, h: 9 },
        4,
        filled ? COLORS.gold : 'rgba(255,255,255,0.12)',
      );
    }
    if (land) {
      drawText(ctx, `LAND ${land.value}`, LOGICAL_WIDTH - 40, top + 100, {
        font: FONTS.mono(20, 700),
        color:
          land.value >= 72 ? COLORS.goldBright : land.value >= 50 ? COLORS.positive : COLORS.danger,
        align: 'right',
      });
      drawText(
        ctx,
        `water +${land.water} · temple +${land.temple} · monument +${land.monument}`,
        LOGICAL_WIDTH - 40,
        top + 126,
        {
          font: FONTS.mono(13, 500),
          color: COLORS.textMuted,
          align: 'right',
        },
      );
    }

    fillRoundRect(ctx, this.closeRect, 18, COLORS.panelRaised);
    drawText(ctx, '✕', this.closeRect.x + 36, this.closeRect.y + 38, {
      font: FONTS.body(32),
      color: COLORS.textMuted,
      align: 'center',
      baseline: 'middle',
    });

    // Production line
    drawText(ctx, 'PRODUCTION', 32, top + 152, {
      font: FONTS.mono(17, 600),
      color: COLORS.textMuted,
      letterSpacing: 2,
    });
    drawText(ctx, formatPool(output) || 'No yield', 32, top + 186, {
      font: FONTS.body(26, 600),
      color: COLORS.text,
    });
    if (RESOURCE_KEYS.some((k) => adjacency[k] !== 0)) {
      drawText(ctx, `adjacency ${formatPool(adjacency)}`, 32, top + 214, {
        font: FONTS.body(21),
        color: COLORS.positive,
      });
    }

    // Worker slots
    drawText(ctx, `WORKERS  ${employed}/${def.workers}  (${idle} idle)`, 32, top + 226, {
      font: FONTS.mono(17, 600),
      color: COLORS.textMuted,
      letterSpacing: 1.5,
    });
    for (let i = 0; i < this.slotRects.length; i++) {
      const r = this.slotRects[i]!;
      const filled = i < employed;
      fillRoundRect(ctx, r, 12, filled ? 'rgba(123,191,138,0.25)' : COLORS.panelRaised);
      strokeRoundRect(ctx, r, 12, filled ? COLORS.positive : COLORS.hairline, 1.5);
      drawText(ctx, filled ? '●' : '○', r.x + r.w / 2, r.y + r.h / 2 + 2, {
        font: FONTS.body(26),
        color: filled ? COLORS.positive : COLORS.textMuted,
        align: 'center',
        baseline: 'middle',
      });
    }
    if (def.workers === 0) {
      drawText(ctx, 'This building needs no workers.', 32, top + 262, {
        font: FONTS.body(21),
        color: COLORS.textMuted,
      });
    }

    // Upgrade status: buildings level up on their own when the land supports it.
    const canUpgrade = !maxed && nextLevelAt !== undefined && (land?.value ?? 0) >= nextLevelAt;
    const progress = Math.max(0, Math.min(1, this.data.growth ?? 0));
    drawButton(
      ctx,
      this.upgradeRect,
      maxed ? 'Max level' : canUpgrade ? `Upgrading ${Math.round(progress * 100)}%` : `Needs land ${nextLevelAt ?? '—'}`,
      { disabled: !canUpgrade },
    );
    if (!maxed) {
      const bar = { x: this.upgradeRect.x + 14, y: this.upgradeRect.y + this.upgradeRect.h - 14, w: this.upgradeRect.w - 28, h: 6 };
      fillRoundRect(ctx, bar, 3, 'rgba(0,0,0,0.35)');
      fillRoundRect(ctx, { ...bar, w: Math.max(3, bar.w * progress) }, 3, COLORS.goldBright);
    }
    drawButton(ctx, this.demolishRect, 'Demolish');
    drawText(
      ctx,
      maxed
        ? 'This building is fully developed.'
        : canUpgrade
          ? 'Road access and good land: it will level up on its own.'
          : 'Land value here is too low to grow further.',
      LOGICAL_WIDTH / 2,
      top + SHEET_H - 14,
      {
        font: FONTS.body(18),
        color: 'rgba(160,141,120,0.8)',
        align: 'center',
      },
    );
    ctx.restore();
  }
}
