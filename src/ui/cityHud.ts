/** Compact city HUD: name, date, population, projected income, back button. */

import { COLORS, FONTS, LOGICAL_WIDTH, TOP_SAFE_PX } from '../core/theme';
import { drawText, fillRoundRect, rectContains, strokeRoundRect } from '../ui/draw';
import type { ResourcePool } from '../game/state';
import { format } from '../core/histDate';
import type { HistDate } from '../core/histDate';

export interface CityHudModel {
  cityName: string;
  regionName: string;
  date: HistDate;
  population: number;
  employed: number;
  idle: number;
  income: ResourcePool;
  happiness: number;
}

export function drawCityHud(
  ctx: CanvasRenderingContext2D,
  m: CityHudModel,
  pressed: string | null,
): { back: { x: number; y: number; w: number; h: number } } {
  const back = { x: 22, y: TOP_SAFE_PX + 14, w: 116, h: 66 };

  const grad = ctx.createLinearGradient(0, 0, 0, TOP_SAFE_PX + 90);
  grad.addColorStop(0, 'rgba(10,9,8,0.97)');
  grad.addColorStop(1, 'rgba(10,9,8,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, LOGICAL_WIDTH, TOP_SAFE_PX + 90);

  fillRoundRect(ctx, back, 13, pressed === 'back' ? COLORS.panelRaised : 'rgba(28,21,15,0.95)');
  strokeRoundRect(ctx, back, 13, COLORS.hairline, 1.5);
  drawText(ctx, '‹ MAP', back.x + 34, back.y + 34, {
    font: FONTS.body(23, 600),
    color: COLORS.text,
    baseline: 'middle',
  });

  drawText(ctx, m.cityName, LOGICAL_WIDTH / 2, 52, {
    font: FONTS.display(36, 700),
    color: COLORS.parchment,
    align: 'center',
  });
  drawText(ctx, `${m.regionName.toUpperCase()} · ${format(m.date)}`, LOGICAL_WIDTH / 2, 86, {
    font: FONTS.mono(17, 500),
    color: COLORS.textMuted,
    align: 'center',
    letterSpacing: 1.6,
  });

  // Strip under the safe line
  const y = TOP_SAFE_PX + 8;
  fillRoundRect(ctx, { x: 20, y, w: LOGICAL_WIDTH - 40, h: 74 }, 14, 'rgba(18,14,11,0.92)');
  strokeRoundRect(ctx, { x: 20, y, w: LOGICAL_WIDTH - 40, h: 74 }, 14, COLORS.hairline, 1);
  const cellW = (LOGICAL_WIDTH - 40) / 4;
  const cells: Array<[string, string, string]> = [
    ['POP', `${m.population}`, COLORS.parchment],
    ['WORKERS', `${m.employed}/${m.population}`, COLORS.positive],
    ['FOOD', `${m.income.food >= 0 ? '+' : ''}${m.income.food}/t`, COLORS.positive],
    ['COIN', `${m.income.coin >= 0 ? '+' : ''}${m.income.coin}/t`, COLORS.gold],
  ];
  cells.forEach(([label, value, color], i) => {
    const x = 20 + i * cellW;
    if (i > 0) {
      ctx.strokeStyle = 'rgba(58,43,31,0.75)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, y + 12);
      ctx.lineTo(x, y + 62);
      ctx.stroke();
    }
    drawText(ctx, label, x + 18, y + 28, {
      font: FONTS.mono(15, 600),
      color: COLORS.textMuted,
      letterSpacing: 1.5,
    });
    drawText(ctx, value, x + 18, y + 58, { font: FONTS.display(26, 700), color });
  });

  return { back };
}

export function cityHudBackHit(
  back: { x: number; y: number; w: number; h: number },
  x: number,
  y: number,
): boolean {
  return rectContains(back, x, y);
}
