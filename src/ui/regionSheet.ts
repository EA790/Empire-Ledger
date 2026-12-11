/** Bottom sheet for a tapped region: name, biome, yields, owner, found city. */

import { COLORS, FONTS, LOGICAL_HEIGHT, LOGICAL_WIDTH, TAP_TARGET_MIN } from '../core/theme';
import { drawButton, drawText, fillRoundRect, rectContains, roundRect, strokeRoundRect } from '../ui/draw';
import type { RegionGeo } from '../world/worldModel';
import type { GameState } from '../game/state';
import { FOUNDING_COST, RESOURCE_KEYS } from '../game/state';
import { canAfford } from '../game/rules';

export interface SheetActions {
  onFound(regionId: string): void;
  onClose(): void;
  /** Open the army/diplomacy panel for this region. */
  onOpenArmy?(regionId: string): void;
  /** Jump to the capital's city screen, where the research tab lives. */
  onResearch?(): void;
}

const SHEET_HEIGHT = 470;

export class RegionSheet {
  readonly rect = { x: 0, y: LOGICAL_HEIGHT - SHEET_HEIGHT, w: LOGICAL_WIDTH, h: SHEET_HEIGHT };
  private open = false;
  private anim = 0;
  private region: RegionGeo | null = null;
  private state: GameState | null = null;
  private actions: SheetActions | null = null;
  private closeRect = { x: LOGICAL_WIDTH - 108, y: LOGICAL_HEIGHT - SHEET_HEIGHT + 26, w: 72, h: 72 };
  private foundRect = {
    x: 48,
    y: LOGICAL_HEIGHT - 128,
    w: LOGICAL_WIDTH - 96,
    h: 92,
  };
  private armyRect = { x: 48, y: LOGICAL_HEIGHT - 236, w: 470, h: 88 };
  private researchRect = { x: 562, y: LOGICAL_HEIGHT - 236, w: 470, h: 88 };

  show(region: RegionGeo, state: GameState, actions: SheetActions): void {
    this.region = region;
    this.state = state;
    this.actions = actions;
    this.open = true;
  }

  updateState(state: GameState): void {
    this.state = state;
  }

  hide(): void {
    this.open = false;
  }

  get isOpen(): boolean {
    return this.open;
  }

  /** Returns true when the tap was consumed by the sheet. */
  handlePointer(type: 'down' | 'up', x: number, y: number): boolean {
    if (!this.open) return false;
    if (type === 'down') return true;
    if (rectContains(this.closeRect, x, y)) {
      this.actions?.onClose();
      return true;
    }
    if (this.region && rectContains(this.armyRect, x, y)) {
      this.actions?.onOpenArmy?.(this.region.id);
      return true;
    }
    if (this.region && rectContains(this.researchRect, x, y)) {
      this.actions?.onResearch?.();
      return true;
    }
    if (this.region && rectContains(this.foundRect, x, y)) {
      this.actions?.onFound(this.region.id);
      return true;
    }
    if (y < this.rect.y) this.actions?.onClose();
    return true;
  }

  update(dtMs: number): void {
    const target = this.open ? 1 : 0;
    const speed = dtMs / 160;
    this.anim = target > this.anim ? Math.min(1, this.anim + speed) : Math.max(0, this.anim - speed);
  }

  render(ctx: CanvasRenderingContext2D): void {
    if (this.anim <= 0.01 || !this.region) return;
    const ease = 1 - Math.pow(1 - this.anim, 3);
    const offset = (1 - ease) * SHEET_HEIGHT;
    const y = this.rect.y + offset;

    ctx.save();
    ctx.globalAlpha = 0.55 * ease;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT - 600);
    ctx.restore();

    // Panel
    ctx.save();
    ctx.translate(0, offset);
    fillRoundRect(ctx, { x: 0, y: this.rect.y, w: LOGICAL_WIDTH, h: SHEET_HEIGHT + 40 }, 34, COLORS.panel);
    ctx.strokeStyle = COLORS.hairline;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, this.rect.y + 2);
    ctx.lineTo(LOGICAL_WIDTH, this.rect.y + 2);
    ctx.stroke();

    // Grabber
    fillRoundRect(ctx, { x: LOGICAL_WIDTH / 2 - 44, y: this.rect.y + 14, w: 88, h: 8 }, 4, COLORS.hairline);

    drawSheetContents(
      ctx,
      this.region,
      this.state,
      this.closeRect,
      this.foundRect,
      this.actions,
      { army: this.armyRect, research: this.researchRect },
    );
    ctx.restore();
    void y;
  }
}

function drawSheetContents(
  ctx: CanvasRenderingContext2D,
  region: RegionGeo,
  state: GameState | null,
  closeRect: { x: number; y: number; w: number; h: number },
  foundRect: { x: number; y: number; w: number; h: number },
  actions: SheetActions | null,
  extra: { army: { x: number; y: number; w: number; h: number }; research: { x: number; y: number; w: number; h: number } },
): void {
  const top = LOGICAL_HEIGHT - SHEET_HEIGHT;
  drawText(ctx, `${region.continent.toUpperCase()} · ${region.subregion.toUpperCase()}`, 48, top + 62, {
    font: FONTS.mono(20, 600),
    color: COLORS.textMuted,
    letterSpacing: 3,
  });
  drawText(ctx, region.name, 48, top + 118, { font: FONTS.display(52, 700), color: COLORS.parchment });

  // Close button
  fillRoundRect(ctx, closeRect, 18, COLORS.panelRaised);
  drawText(ctx, '✕', closeRect.x + closeRect.w / 2, closeRect.y + closeRect.h / 2 + 2, {
    font: FONTS.body(34, 500),
    color: COLORS.textMuted,
    align: 'center',
    baseline: 'middle',
  });

  // Owner status
  const owned = state?.regions[region.id]?.owner ?? null;
  // Unclaimed land is a place you can take, not empty scenery: the sheet says
  // so plainly so a first-time player knows the grey map is open to them.
  const ownerLabel = !owned
    ? 'Unclaimed Land · free to settle'
    : owned === state?.player.civId
      ? 'Your territory'
      : 'Held by a rival';
  drawText(ctx, ownerLabel, 48, top + 166, {
    font: FONTS.body(26, 600),
    color: owned ? (owned === state?.player.civId ? COLORS.positive : COLORS.danger) : COLORS.gold,
  });

  // Yield strip
  const chips: Array<[string, number, string]> = [
    ['Food', region.yields.food, '#7bbf8a'],
    ['Coin', region.yields.coin, '#d9a441'],
    ['Manpower', region.yields.manpower, '#c46a5a'],
    ['Influence', region.yields.influence, '#7f9ec9'],
  ];
  const chipW = (LOGICAL_WIDTH - 96 - 3 * 14) / 4;
  chips.forEach(([label, value, color], i) => {
    const r = { x: 48 + i * (chipW + 14), y: top + 196, w: chipW, h: 96 };
    fillRoundRect(ctx, r, 14, COLORS.panelRaised);
    drawText(ctx, String(value), r.x + 16, r.y + 40, { font: FONTS.display(38, 700), color });
    drawText(ctx, label, r.x + 16, r.y + 70, { font: FONTS.body(19), color: COLORS.textMuted });
  });

  // Biome + details line
  drawText(
    ctx,
    `Biome: ${region.biome}   ·   Region id: ${region.id}`,
    48,
    top + 336,
    { font: FONTS.body(22), color: COLORS.textMuted },
  );

  if (!state || !actions) return;

  // Secondary actions: army panel + research (capital city screen).
  const drawSecondary = (r: typeof extra.army, label: string, hint: string) => {
    fillRoundRect(ctx, r, 14, COLORS.panelRaised);
    strokeRoundRect(ctx, r, 14, COLORS.hairline, 1.5);
    drawText(ctx, label, r.x + 22, r.y + 38, {
      font: FONTS.body(24, 700),
      color: COLORS.text,
      letterSpacing: 1,
    });
    drawText(ctx, hint, r.x + 22, r.y + 68, {
      font: FONTS.body(18),
      color: COLORS.textMuted,
    });
  };
  drawSecondary(extra.army, 'ARMIES', 'raise · march · diplomacy');
  drawSecondary(extra.research, 'RESEARCH', 'in the capital city');

  if (owned && owned === state.player.civId) {
    fillRoundRect(ctx, foundRect, 16, 'rgba(123,191,138,0.15)');
    drawText(ctx, 'City founded — open the pin to manage it', LOGICAL_WIDTH / 2, foundRect.y + 54, {
      font: FONTS.body(26, 600),
      color: COLORS.positive,
      align: 'center',
    });
    return;
  }
  if (owned) {
    fillRoundRect(ctx, foundRect, 16, 'rgba(217,86,63,0.15)');
    drawText(ctx, 'Territory held by a rival', LOGICAL_WIDTH / 2, foundRect.y + 54, {
      font: FONTS.body(26, 600),
      color: COLORS.danger,
      align: 'center',
    });
    return;
  }

  const affordable = canAfford(state.resources, FOUNDING_COST);
  drawButton(ctx, foundRect, affordable ? 'Found City Here' : 'Need more resources', {
    primary: affordable,
    disabled: !affordable,
  });
  const cost = RESOURCE_KEYS.filter((k) => FOUNDING_COST[k] > 0)
    .map((k) => `${FOUNDING_COST[k]} ${k}`)
    .join(' · ');
  drawText(ctx, cost, LOGICAL_WIDTH / 2, foundRect.y + 118, {
    font: FONTS.body(19),
    color: COLORS.textMuted,
    align: 'center',
  });
  void TAP_TARGET_MIN;
  void roundRect;
}
