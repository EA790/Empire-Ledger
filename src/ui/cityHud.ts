/** Compact city HUD: name, date, population, projected income, back button. */

import { COLORS, FONTS, LOGICAL_WIDTH, TOP_SAFE_PX } from '../core/theme';
import { drawText, fillRoundRect, rectContains, strokeRoundRect } from '../ui/draw';
import type { ResourcePool } from '../game/state';
import type { MaterialMeta } from '../game/materials';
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
  /** Mean land value 0..100 of built-up land. */
  landValue: number;
  /** Extra coin per turn from desirable land. */
  taxBonus: number;
  paused: boolean;
  speed: number;
  /** Buildings at each level. */
  levels: { one: number; two: number; three: number };
  /** Overlay state for the land strip button. */
  showLandValue: boolean;
  /** Material stock for this city, and the order it draws in. */
  materials: Record<string, number>;
  materialOrder: readonly string[];
  materialMeta: Record<string, MaterialMeta>;
  /** Research Points banked and per turn, from scholars. */
  researchPoints: number;
  researchIncome: number;
  /** Craft queue head, for a single-line status chip. */
  craftLabel: string | null;
}

export interface CityHudRects {
  back: { x: number; y: number; w: number; h: number };
  pause: { x: number; y: number; w: number; h: number };
  speed: { x: number; y: number; w: number; h: number };
  land: { x: number; y: number; w: number; h: number };
  materials: { x: number; y: number; w: number; h: number };
}

/** Pause + speed buttons live opposite the back button, both reachable. */
export function cityHudRects(paused: boolean): CityHudRects {
  const h = 66;
  const y = TOP_SAFE_PX + 14;
  const speed = { x: LOGICAL_WIDTH - 22 - 104, y, w: 104, h };
  const pause = { x: speed.x - 12 - 104, y, w: 104, h };
  void paused;
  return {
    back: { x: 22, y, w: 116, h },
    pause,
    speed,
    land: { x: 20, y: TOP_SAFE_PX + 84, w: LOGICAL_WIDTH - 40, h: 58 },
    materials: { x: 0, y: TOP_SAFE_PX + 156, w: LOGICAL_WIDTH, h: 72 },
  };
}

export function drawCityHud(
  ctx: CanvasRenderingContext2D,
  m: CityHudModel,
  pressed: string | null,
): CityHudRects {
  const rects = cityHudRects(m.paused);
  const back = rects.back;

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

  // Pause / play, then sim speed.
  const pauseR = rects.pause;
  const pausePressed = pressed === (m.paused ? 'play' : 'pause');
  fillRoundRect(ctx, pauseR, 13, pausePressed ? COLORS.panelRaised : 'rgba(28,21,15,0.95)');
  strokeRoundRect(ctx, pauseR, 13, m.paused ? COLORS.gold : COLORS.hairline, m.paused ? 2 : 1.5);
  if (m.paused) {
    // Play triangle.
    const cx = pauseR.x + pauseR.w / 2 - 4;
    const cy = pauseR.y + pauseR.h / 2;
    ctx.fillStyle = COLORS.goldBright;
    ctx.beginPath();
    ctx.moveTo(cx - 9, cy - 13);
    ctx.lineTo(cx + 14, cy);
    ctx.lineTo(cx - 9, cy + 13);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.fillStyle = COLORS.text;
    ctx.fillRect(pauseR.x + 38, pauseR.y + 20, 9, 26);
    ctx.fillRect(pauseR.x + 55, pauseR.y + 20, 9, 26);
  }

  const speedR = rects.speed;
  fillRoundRect(ctx, speedR, 13, pressed === 'speed' ? COLORS.panelRaised : 'rgba(28,21,15,0.95)');
  strokeRoundRect(ctx, speedR, 13, COLORS.hairline, 1.5);
  drawText(ctx, `×${m.speed}`, speedR.x + speedR.w / 2, speedR.y + speedR.h / 2 + 1, {
    font: FONTS.mono(24, 700),
    color: m.speed > 1 ? COLORS.goldBright : COLORS.text,
    align: 'center',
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

  // Land value strip: the number that drives growth and tax, always visible.
  const stripY = y + 84;
  fillRoundRect(ctx, { x: 20, y: stripY, w: LOGICAL_WIDTH - 40, h: 58 }, 12, 'rgba(14,12,10,0.9)');
  strokeRoundRect(ctx, { x: 20, y: stripY, w: LOGICAL_WIDTH - 40, h: 58 }, 12, COLORS.hairline, 1);
  const band = m.landValue >= 72 ? 'PRIZED' : m.landValue >= 55 ? 'GOOD' : m.landValue >= 38 ? 'FAIR' : 'POOR';
  const bandColor =
    m.landValue >= 72 ? COLORS.goldBright : m.landValue >= 55 ? COLORS.positive : m.landValue >= 38 ? COLORS.text : COLORS.danger;
  drawText(ctx, 'LAND VALUE', 38, stripY + 22, {
    font: FONTS.mono(14, 600),
    color: COLORS.textMuted,
    letterSpacing: 1.6,
  });
  drawText(ctx, `${m.landValue}  ${band}`, 38, stripY + 44, {
    font: FONTS.body(22, 700),
    color: bandColor,
  });
  // Meter
  const meterX = 250;
  const meterW = LOGICAL_WIDTH - 40 - meterX - 18;
  fillRoundRect(ctx, { x: meterX, y: stripY + 25, w: meterW, h: 9 }, 4, 'rgba(255,255,255,0.08)');
  fillRoundRect(
    ctx,
    { x: meterX, y: stripY + 25, w: Math.max(4, (meterW * m.landValue) / 100), h: 9 },
    4,
    bandColor,
  );
  drawText(ctx, `tax +${m.taxBonus}c`, LOGICAL_WIDTH - 38, stripY + 46, {
    font: FONTS.mono(15, 700),
    color: m.taxBonus > 0 ? COLORS.gold : COLORS.textMuted,
    align: 'right',
  });
  drawText(ctx, `L1 ${m.levels.one} · L2 ${m.levels.two} · L3 ${m.levels.three}`, meterX, stripY + 46, {
    font: FONTS.mono(14, 600),
    color: COLORS.textMuted,
  });
  // Materials strip: the physical stock that gates every build and craft.
  const matY = stripY + 66;
  const count = m.materialOrder.length;
  const cellW2 = (LOGICAL_WIDTH - 40) / Math.max(1, count);
  fillRoundRect(ctx, { x: 20, y: matY, w: LOGICAL_WIDTH - 40, h: 64 }, 12, 'rgba(14,12,10,0.9)');
  strokeRoundRect(ctx, { x: 20, y: matY, w: LOGICAL_WIDTH - 40, h: 64 }, 12, COLORS.hairline, 1);
  m.materialOrder.forEach((id, i) => {
    const meta = m.materialMeta[id];
    if (!meta) return;
    const x = 20 + i * cellW2;
    const have = Math.floor(m.materials[id] ?? 0);
    drawText(ctx, meta.short, x + 12, matY + 22, {
      font: FONTS.mono(12, 700),
      color: 'rgba(160,141,120,0.9)',
      letterSpacing: 1,
    });
    drawText(ctx, String(have), x + 12, matY + 50, {
      font: FONTS.display(22, 700),
      color: have > 0 ? meta.color : 'rgba(160,141,120,0.5)',
    });
    if (i < count - 1) {
      ctx.strokeStyle = 'rgba(58,43,31,0.6)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x + cellW2 - 2, matY + 12);
      ctx.lineTo(x + cellW2 - 2, matY + 52);
      ctx.stroke();
    }
  });

  // Scholar line + queue chip sit right under the stock row.
  drawText(
    ctx,
    `RP ${Math.floor(m.researchPoints)}  +${m.researchIncome}/t`,
    LOGICAL_WIDTH - 38,
    matY + 84,
    { font: FONTS.mono(15, 700), color: COLORS.gold, align: 'right' },
  );
  if (m.craftLabel) {
    drawText(ctx, `⚒ ${m.craftLabel}`, 38, matY + 84, {
      font: FONTS.mono(14, 600),
      color: 'rgba(243,230,208,0.75)',
      maxWidth: LOGICAL_WIDTH - 220,
    });
  }

  drawText(
    ctx,
    m.showLandValue ? 'HEAT MAP ON' : 'TAP FOR HEAT MAP',
    LOGICAL_WIDTH - 38,
    stripY + 22,
    {
      font: FONTS.mono(13, 600),
      color: m.showLandValue ? COLORS.goldBright : 'rgba(160,141,120,0.8)',
      align: 'right',
      letterSpacing: 1.2,
    },
  );

  return rects;
}

export function cityHudBackHit(
  back: { x: number; y: number; w: number; h: number },
  x: number,
  y: number,
): boolean {
  return rectContains(back, x, y);
}
