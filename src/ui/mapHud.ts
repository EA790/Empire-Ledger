/** Top status bar + bottom action tray for the strategic map. */

import { COLORS, FONTS, LOGICAL_HEIGHT, LOGICAL_WIDTH, TOP_SAFE_PX } from '../core/theme';
import { drawText, fillRoundRect, rectContains, strokeRoundRect } from '../ui/draw';
import type { GameState, ResourceKey } from '../game/state';
import { format } from '../core/histDate';

/** Tray height in design units, scaled to the screen so it stays thumb-sized. */
export function trayHeight(): number {
  return Math.round(Math.min(260, Math.max(190, LOGICAL_HEIGHT * 0.11)));
}

export interface MapHudActions {
  onEndTurn(): void;
  onHome(): void;
  onToggleHud(): void;
}

export interface MapHudLayout {
  home: { x: number; y: number; w: number; h: number };
  endTurn: { x: number; y: number; w: number; h: number };
  hudChip: { x: number; y: number; w: number; h: number };
}

const RES_META: Array<{ key: ResourceKey; label: string; color: string }> = [
  { key: 'food', label: 'FOOD', color: '#7bbf8a' },
  { key: 'coin', label: 'COIN', color: '#d9a441' },
  { key: 'manpower', label: 'MAN', color: '#c46a5a' },
  { key: 'influence', label: 'INFL', color: '#7f9ec9' },
];

export function mapHudLayout(): MapHudLayout {
  const trayY = LOGICAL_HEIGHT - trayHeight();
  // Respect the notch: the menu chip drops below the status bar inset.
  const safeTop = Math.max(TOP_SAFE_PX * 0.12, 12);
  return {
    home: { x: 24, y: safeTop + 8, w: 150, h: 132 },
    endTurn: { x: LOGICAL_WIDTH - 316, y: trayY + 26, w: 292, h: 104 },
    hudChip: { x: LOGICAL_WIDTH - 200, y: 22, w: 176, h: 52 },
  };
}

export function drawMapHud(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  pressed: string | null,
  ownedCount: number,
  onShowSheet: boolean,
): MapHudLayout {
  const layout = mapHudLayout();

  // ---- Top bar
  const grad = ctx.createLinearGradient(0, 0, 0, TOP_SAFE_PX + 40);
  grad.addColorStop(0, 'rgba(12,10,9,0.96)');
  grad.addColorStop(1, 'rgba(12,10,9,0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, LOGICAL_WIDTH, TOP_SAFE_PX + 60);

  const home = layout.home;
  fillRoundRect(ctx, home, 14, pressed === 'home' ? COLORS.panelRaised : 'rgba(30,22,16,0.92)');
  strokeRoundRect(ctx, home, 14, COLORS.hairline, 1.5);
  drawText(ctx, '‹', home.x + 26, home.y + home.h / 2 + 3, {
    font: FONTS.display(38, 400),
    color: COLORS.text,
    baseline: 'middle',
  });
  drawText(ctx, 'MENU', home.x + 54, home.y + home.h / 2 + 2, {
    font: FONTS.body(22, 600),
    color: COLORS.textMuted,
    baseline: 'middle',
  });

  // Date block
  const dateLabel = format(state.date);
  const dateY = Math.max(58, TOP_SAFE_PX * 0.12 + 44);
  drawText(ctx, dateLabel, LOGICAL_WIDTH / 2, dateY, {
    font: FONTS.display(40, 700),
    color: COLORS.parchment,
    align: 'center',
  });
  drawText(ctx, `TURN ${state.turn}  ·  ${state.player.name.toUpperCase()}`, LOGICAL_WIDTH / 2, dateY + 38, {
    font: FONTS.mono(19, 500),
    color: COLORS.textMuted,
    align: 'center',
    letterSpacing: 2,
  });

  // Resources strip under the date, above the untouchable line is too tight:
  // place it just below the 15% safe line as a read-only status strip.
  const stripY = TOP_SAFE_PX + 10;
  const stripH = 84;
  fillRoundRect(ctx, { x: 24, y: stripY, w: LOGICAL_WIDTH - 48, h: stripH }, 16, 'rgba(18,14,11,0.9)');
  strokeRoundRect(ctx, { x: 24, y: stripY, w: LOGICAL_WIDTH - 48, h: stripH }, 16, COLORS.hairline, 1);

  const cellW = (LOGICAL_WIDTH - 48) / 4;
  RES_META.forEach((meta, i) => {
    const x = 24 + i * cellW;
    if (i > 0) {
      ctx.strokeStyle = 'rgba(58,43,31,0.8)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, stripY + 12);
      ctx.lineTo(x, stripY + stripH - 12);
      ctx.stroke();
    }
    drawText(ctx, meta.label, x + 20, stripY + 26, {
      font: FONTS.mono(17, 600),
      color: COLORS.textMuted,
      letterSpacing: 2,
    });
    drawText(ctx, String(Math.floor(state.resources[meta.key])), x + 20, stripY + 62, {
      font: FONTS.display(34, 700),
      color: meta.color,
    });
    const inc = state.income[meta.key];
    drawText(ctx, `${inc >= 0 ? '+' : ''}${inc}/t`, x + cellW - 18, stripY + 62, {
      font: FONTS.mono(19, 500),
      color: inc > 0 ? COLORS.positive : inc < 0 ? COLORS.danger : COLORS.textMuted,
      align: 'right',
    });
  });

  // ---- Bottom tray
  const trayY = LOGICAL_HEIGHT - trayHeight();
  const trayGrad = ctx.createLinearGradient(0, trayY - 40, 0, LOGICAL_HEIGHT);
  trayGrad.addColorStop(0, 'rgba(10,8,7,0)');
  trayGrad.addColorStop(0.25, 'rgba(14,11,9,0.95)');
  trayGrad.addColorStop(1, 'rgba(16,12,9,1)');
  ctx.fillStyle = trayGrad;
  ctx.fillRect(0, trayY - 40, LOGICAL_WIDTH, trayHeight() + 40);

  drawText(ctx, `${ownedCount} REGION${ownedCount === 1 ? '' : 'S'} HELD`, 40, trayY + 40, {
    font: FONTS.mono(18, 600),
    color: COLORS.textMuted,
    letterSpacing: 2.5,
  });
  drawText(ctx, onShowSheet ? 'Region selected' : 'Tap a region to inspect', 40, trayY + 72, {
    font: FONTS.body(24, 500),
    color: COLORS.textMuted,
  });

  // End turn
  const et = layout.endTurn;
  const y = et.y + (pressed === 'endTurn' ? 3 : 0);
  fillRoundRect(ctx, { x: et.x, y: et.y + 5, w: et.w, h: et.h }, 18, 'rgba(0,0,0,0.5)');
  fillRoundRect(ctx, { x: et.x, y, w: et.w, h: et.h }, 18, pressed === 'endTurn' ? COLORS.goldBright : COLORS.gold);
  drawText(ctx, 'END TURN', et.x + 32, y + 44, {
    font: FONTS.body(32, 700),
    color: COLORS.ink,
    letterSpacing: 1,
  });
  drawText(ctx, 'next season ›', et.x + 32, y + 76, {
    font: FONTS.body(21, 500),
    color: 'rgba(35,26,18,0.72)',
  });

  return layout;
}

export function hudHit(layout: MapHudLayout, x: number, y: number): string | null {
  if (rectContains(layout.home, x, y)) return 'home';
  if (rectContains(layout.endTurn, x, y)) return 'endTurn';
  return null;
}
