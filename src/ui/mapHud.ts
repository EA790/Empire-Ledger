/**
 * Top status bar, clock controls and bottom action tray for the strategic map.
 *
 * The game runs on a real-time clock, not a turn button, so the bottom tray
 * holds transport controls (pause / play / speed) and the date above them moves
 * on its own. The menu chip sits alone in the top-left safe area: it is the one
 * control that must be reachable without covering the map.
 */

import { COLORS, FONTS, LOGICAL_HEIGHT, LOGICAL_WIDTH, TOP_SAFE_PX, tapMin, type Rect } from '../core/theme';
import { drawText, fillRoundRect, rectContains, strokeRoundRect } from '../ui/draw';
import type { GameState, ResourceKey } from '../game/state';
import { format } from '../core/histDate';

/** Tray height in design units, scaled to the screen so it stays thumb-sized. */
export function trayHeight(): number {
  return Math.round(Math.min(280, Math.max(210, LOGICAL_HEIGHT * 0.122)));
}

/** Playing speeds the clock can run at. */
export const CLOCK_SPEEDS = [1, 2] as const;
export type ClockSpeed = (typeof CLOCK_SPEEDS)[number];

export interface ClockView {
  playing: boolean;
  speed: ClockSpeed;
  /** 0..1 progress through the current season, for the tick bar. */
  progress: number;
  /** Days simulated per real second, for the "time passing" readout. */
  seasonSeconds: number;
}

export interface MapHudActions {
  onTogglePlay(): void;
  onSetSpeed(speed: ClockSpeed): void;
  onHome(): void;
}

export interface MapHudLayout {
  home: Rect;
  play: Rect;
  speed1: Rect;
  speed2: Rect;
  hudChip: Rect;
}

export function mapHudLayout(): MapHudLayout {
  const trayY = LOGICAL_HEIGHT - trayHeight();
  const safeTop = Math.max(TOP_SAFE_PX * 0.12, 14);
  // Never below the 44 CSS px tap floor, even when a resize narrows the design space.
  const chip = Math.max(132, tapMin());
  // Clock cluster: big play button on the left of the tray, then speeds.
  const play = { x: 40, y: trayY + 92, w: chip + 56, h: 108 };
  const speedW = 132;
  return {
    home: { x: 28, y: safeTop + 6, w: Math.round(chip * 1.55), h: chip },
    play,
    speed1: { x: play.x + play.w + 18, y: play.y, w: speedW, h: 108 },
    speed2: { x: play.x + play.w + 18 + speedW + 12, y: play.y, w: speedW, h: 108 },
    hudChip: { x: LOGICAL_WIDTH - 200, y: 22, w: 176, h: 52 },
  };
}

const RES_META: Array<{ key: ResourceKey; label: string; color: string }> = [
  { key: 'food', label: 'FOOD', color: '#7bbf8a' },
  { key: 'coin', label: 'COIN', color: '#d9a441' },
  { key: 'manpower', label: 'MAN', color: '#c46a5a' },
  { key: 'influence', label: 'INFL', color: '#7f9ec9' },
];

export function drawMapHud(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  pressed: string | null,
  ownedCount: number,
  clock: ClockView,
  /** Snapshot label, e.g. "Achaemenid high tide". */
  eraLabel: string,
): MapHudLayout {
  const layout = mapHudLayout();

  // ---- Top bar: fades out so the map shows through under the notch.
  const grad = ctx.createLinearGradient(0, 0, 0, TOP_SAFE_PX + 70);
  grad.addColorStop(0, 'rgba(9,8,7,0.97)');
  grad.addColorStop(0.72, 'rgba(9,8,7,0.72)');
  grad.addColorStop(1, 'rgba(9,8,7,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, LOGICAL_WIDTH, TOP_SAFE_PX + 70);

  // Menu, top-left, inside the safe area.
  const home = layout.home;
  const homeDown = pressed === 'home';
  fillRoundRect(ctx, { ...home, y: home.y + 4 }, 16, 'rgba(0,0,0,0.45)');
  fillRoundRect(ctx, { ...home, y: home.y + (homeDown ? 3 : 0) }, 16, homeDown ? COLORS.panelRaised : 'rgba(32,24,17,0.96)');
  strokeRoundRect(ctx, home, 16, COLORS.hairline, 1.5);
  drawText(ctx, '☰', home.x + 20, home.y + home.h / 2 + 2, {
    font: FONTS.body(30, 700),
    color: COLORS.text,
    baseline: 'middle',
  });
  drawText(ctx, 'MENU', home.x + 62, home.y + home.h / 2 + 2, {
    font: FONTS.mono(19, 700),
    color: COLORS.textMuted,
    baseline: 'middle',
    letterSpacing: 2.2,
  });

  // Date block, centred. This is the thing the clock drives.
  const dateLabel = format(state.date);
  const dateY = Math.max(64, TOP_SAFE_PX * 0.12 + 50);
  drawText(ctx, dateLabel, LOGICAL_WIDTH / 2, dateY, {
    font: FONTS.display(46, 700),
    color: COLORS.parchment,
    align: 'center',
  });
  drawText(ctx, eraLabel.toUpperCase(), LOGICAL_WIDTH / 2, dateY + 40, {
    font: FONTS.mono(17, 500),
    color: COLORS.gold,
    align: 'center',
    letterSpacing: 2.2,
    maxWidth: LOGICAL_WIDTH - layout.home.w - 120,
  });

  // Season progress: a hairline that fills as the season elapses.
  const barW = LOGICAL_WIDTH * 0.34;
  const barY = dateY + 58;
  fillRoundRect(ctx, { x: LOGICAL_WIDTH / 2 - barW / 2, y: barY, w: barW, h: 5 }, 3, 'rgba(255,255,255,0.1)');
  fillRoundRect(
    ctx,
    { x: LOGICAL_WIDTH / 2 - barW / 2, y: barY, w: Math.max(2, barW * clock.progress), h: 5 },
    3,
    clock.playing ? COLORS.gold : COLORS.textMuted,
  );

  // ---- Resources strip under the date, read-only.
  const stripY = TOP_SAFE_PX + 16;
  const stripH = 82;
  fillRoundRect(ctx, { x: 24, y: stripY, w: LOGICAL_WIDTH - 48, h: stripH }, 16, 'rgba(16,13,10,0.93)');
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
  const trayGrad = ctx.createLinearGradient(0, trayY - 50, 0, LOGICAL_HEIGHT);
  trayGrad.addColorStop(0, 'rgba(10,8,7,0)');
  trayGrad.addColorStop(0.22, 'rgba(13,10,8,0.96)');
  trayGrad.addColorStop(1, 'rgba(15,11,8,1)');
  ctx.fillStyle = trayGrad;
  ctx.fillRect(0, trayY - 50, LOGICAL_WIDTH, trayHeight() + 50);

  drawText(ctx, `${ownedCount} REGION${ownedCount === 1 ? '' : 'S'} HELD`, 44, trayY + 46, {
    font: FONTS.mono(18, 600),
    color: COLORS.textMuted,
    letterSpacing: 2.4,
  });

  // Clock state line.
  const clockLabel = clock.playing
    ? `RUNNING · ${clock.speed}× TIME`
    : 'PAUSED';
  drawText(ctx, clockLabel, LOGICAL_WIDTH - 44, trayY + 46, {
    font: FONTS.mono(18, 700),
    color: clock.playing ? COLORS.positive : COLORS.gold,
    align: 'right',
    letterSpacing: 2.2,
  });

  // Play / pause.
  const p = layout.play;
  const pDown = pressed === 'play';
  const pY = p.y + (pDown ? 3 : 0);
  fillRoundRect(ctx, { x: p.x, y: p.y + 5, w: p.w, h: p.h }, 20, 'rgba(0,0,0,0.5)');
  fillRoundRect(
    ctx,
    { x: p.x, y: pY, w: p.w, h: p.h },
    20,
    clock.playing ? COLORS.panelRaised : COLORS.gold,
  );
  if (clock.playing) {
    strokeRoundRect(ctx, { x: p.x, y: pY, w: p.w, h: p.h }, 20, COLORS.gold, 2);
    // Pause glyph: two bars.
    const barH = 46;
    const barW = 13;
    const cy = pY + p.h / 2;
    const cx = p.x + 46;
    fillRoundRect(ctx, { x: cx - barW - 4, y: cy - barH / 2, w: barW, h: barH }, 4, COLORS.gold);
    fillRoundRect(ctx, { x: cx + 4, y: cy - barH / 2, w: barW, h: barH }, 4, COLORS.gold);
    drawText(ctx, 'PAUSE', p.x + 92, p.h / 2 + pY + 2, {
      font: FONTS.body(30, 700),
      color: COLORS.parchment,
      baseline: 'middle',
    });
  } else {
    // Play glyph: a triangle.
    const cy = pY + p.h / 2;
    const cx = p.x + 48;
    ctx.fillStyle = COLORS.ink;
    ctx.beginPath();
    ctx.moveTo(cx - 14, cy - 24);
    ctx.lineTo(cx + 24, cy);
    ctx.lineTo(cx - 14, cy + 24);
    ctx.closePath();
    ctx.fill();
    drawText(ctx, 'PLAY', p.x + 92, p.h / 2 + pY + 2, {
      font: FONTS.body(30, 700),
      color: COLORS.ink,
      baseline: 'middle',
    });
  }

  // Speed buttons.
  const speeds: Array<{ r: Rect; label: string; value: ClockSpeed }> = [
    { r: layout.speed1, label: '1×', value: 1 },
    { r: layout.speed2, label: '2×', value: 2 },
  ];
  for (const s of speeds) {
    const active = clock.speed === s.value;
    fillRoundRect(ctx, s.r, 18, active ? 'rgba(217,164,65,0.22)' : 'rgba(255,255,255,0.04)');
    strokeRoundRect(ctx, s.r, 18, active ? COLORS.gold : COLORS.hairline, active ? 2 : 1);
    drawText(ctx, s.label, s.r.x + s.r.w / 2, s.r.y + s.r.h / 2 + 2, {
      font: FONTS.display(32, 700),
      color: active ? COLORS.goldBright : COLORS.textMuted,
      align: 'center',
      baseline: 'middle',
    });
  }

  return layout;
}

export function hudHit(layout: MapHudLayout, x: number, y: number): string | null {
  if (rectContains(layout.home, x, y)) return 'home';
  if (rectContains(layout.play, x, y)) return 'play';
  if (rectContains(layout.speed1, x, y)) return 'speed1';
  if (rectContains(layout.speed2, x, y)) return 'speed2';
  return null;
}
