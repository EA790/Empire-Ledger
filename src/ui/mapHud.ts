/**
 * Strategic map HUD: clock and resources along the top, tabs along the bottom.
 *
 * Layout reference: a classic grand-strategy map screen (Crusader Kings,
 * Europa Universalis, and historical map sites such as tracingorigins.com):
 * date and money fixed at the top, a persistent tab strip at the foot, and
 * the map occupying everything between them. Nothing floats over the map
 * except the menu chip, which lives in the top-left safe area.
 *
 * All measurements are design units (1080 wide). The tray respects the
 * bottom safe-area inset so on a gesture-bar phone the tabs sit above the bar
 * rather than under it.
 */

import { COLORS, FONTS, LOGICAL_HEIGHT, LOGICAL_WIDTH, TOP_SAFE_PX, type Rect } from '../core/theme';
import { drawText, fillRoundRect, rectContains, strokeRoundRect } from '../ui/draw';
import type { GameState, ResourceKey } from '../game/state';
import { format } from '../core/histDate';

/** Bottom safe-area inset, in design units, provided by the shell. */
export let BOTTOM_SAFE_PX = 0;
export function setBottomSafe(px: number): void {
  BOTTOM_SAFE_PX = Math.max(0, px);
}

export const CLOCK_SPEEDS = [1, 2] as const;
export type ClockSpeed = (typeof CLOCK_SPEEDS)[number];

export interface ClockView {
  playing: boolean;
  speed: ClockSpeed;
  /** 0..1 through the current season. */
  progress: number;
}

export type MapTab = 'army' | 'city' | 'research' | 'people';

export const MAP_TABS: Array<{ id: MapTab; label: string; glyph: string }> = [
  { id: 'army', label: 'ARMY', glyph: '⚔' },
  { id: 'city', label: 'CITY', glyph: '⌂' },
  { id: 'research', label: 'RESEARCH', glyph: '✦' },
  { id: 'people', label: 'PEOPLE', glyph: '☺' },
];

export interface MapHudLayout {
  menu: Rect;
  /** Clock cluster: play/pause and the two speeds, on the top strip. */
  play: Rect;
  speed1: Rect;
  speed2: Rect;
  /** Top strip bottom edge; the map starts here. */
  mapTop: number;
  /** Tab strip top edge; the map ends here. */
  mapBottom: number;
  tabs: Rect[];
  /** The tray panel behind the tabs. */
  tray: Rect;
}

/** Height of the top information block (date + resources + clock). */
export function topPanelHeight(): number {
  // One date line and one control row. Deliberately compact: the map is the
  // product, the HUD is chrome.
  return Math.round(Math.max(TOP_SAFE_PX * 0.55, 96) + 196);
}

/** Height of the bottom tab strip, including the safe-area inset. */
export function trayHeight(): number {
  return Math.round(Math.max(150, Math.min(190, LOGICAL_HEIGHT * 0.078)) + BOTTOM_SAFE_PX);
}

export function mapHudLayout(): MapHudLayout {
  const mapTop = topPanelHeight();
  const trayH = trayHeight();
  const mapBottom = LOGICAL_HEIGHT - trayH;
  const trayY = mapBottom;

  const chip = Math.max(132, Math.round(TOP_SAFE_PX * 0.86));
  const menu: Rect = { x: 24, y: Math.max(16, TOP_SAFE_PX * 0.1), w: chip, h: chip };

  // Clock cluster sits at the right of the resource strip.
  // Every control clears the 44 CSS px tap floor (132 design units).
  const clockH = 132;
  const clockY = mapTop - clockH - 14;
  const speedW = 132;
  const playW = 200;
  const play: Rect = { x: LOGICAL_WIDTH - speedW * 2 - 24 - 12 - playW, y: clockY, w: playW, h: clockH };
  const speed1: Rect = { x: LOGICAL_WIDTH - speedW * 2 - 24 - 12, y: clockY, w: speedW, h: clockH };
  const speed2: Rect = { x: LOGICAL_WIDTH - speedW - 24, y: clockY, w: speedW, h: clockH };

  const tray: Rect = { x: 0, y: trayY, w: LOGICAL_WIDTH, h: trayH };
  const tabGap = 10;
  const tabW = (LOGICAL_WIDTH - 32 - tabGap * (MAP_TABS.length - 1)) / MAP_TABS.length;
  const tabs = MAP_TABS.map((_, i) => ({
    x: 16 + i * (tabW + tabGap),
    y: trayY + 12,
    w: tabW,
    h: trayH - BOTTOM_SAFE_PX - 24,
  }));

  return { menu, play, speed1, speed2, mapTop, mapBottom, tabs, tray };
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
  eraLabel: string,
  activeTab: MapTab | null,
): MapHudLayout {
  const layout = mapHudLayout();

  // ---- Top panel: semi-transparent navy, so terrain still shows through.
  const topGrad = ctx.createLinearGradient(0, 0, 0, layout.mapTop);
  topGrad.addColorStop(0, 'rgba(9,15,34,0.94)');
  topGrad.addColorStop(0.8, 'rgba(10,17,40,0.84)');
  topGrad.addColorStop(1, 'rgba(10,17,40,0.70)');
  ctx.fillStyle = topGrad;
  ctx.fillRect(0, 0, LOGICAL_WIDTH, layout.mapTop);
  // Gold hairline under the panel, so the map edge is crisp.
  ctx.fillStyle = 'rgba(212,175,55,0.26)';
  ctx.fillRect(0, layout.mapTop - 2, LOGICAL_WIDTH, 2);

  // Hamburger, top-left safe area.
  const menu = layout.menu;
  const down = pressed === 'menu';
  fillRoundRect(ctx, { ...menu, y: menu.y + (down ? 3 : 0) }, 16, down ? COLORS.panelRaised : 'rgba(18,30,56,0.86)');
  strokeRoundRect(ctx, menu, 16, 'rgba(212,175,55,0.28)', 1.5);
  const bx = menu.x + menu.w / 2;
  const by = menu.y + menu.h / 2;
  for (let i = 0; i < 3; i++) {
    fillRoundRect(ctx, { x: bx - 22, y: by - 16 + i * 15, w: 44, h: 5 }, 2.5, COLORS.gold);
  }

  // Date, centred on the top row.
  const dateY = menu.y + menu.h * 0.62;
  drawText(ctx, format(state.date), LOGICAL_WIDTH / 2, dateY, {
    font: FONTS.display(46, 700),
    color: COLORS.parchment,
    align: 'center',
  });
  drawText(ctx, eraLabel.toUpperCase(), LOGICAL_WIDTH / 2, dateY + 38, {
    font: FONTS.mono(17, 500),
    color: COLORS.gold,
    align: 'center',
    letterSpacing: 2.2,
    maxWidth: LOGICAL_WIDTH - menu.w * 2 - 80,
  });

  // ---- Resource strip + clock, the row above the map.
  const stripY = layout.mapTop - 146;
  const stripH = 132;
  const clockLeft = layout.play.x - 20;
  const strip: Rect = { x: 20, y: stripY, w: clockLeft - 20, h: stripH };
  fillRoundRect(ctx, strip, 16, 'rgba(18,30,56,0.72)');
  strokeRoundRect(ctx, strip, 16, 'rgba(212,175,55,0.18)', 1);

  const cellW = strip.w / 4;
  RES_META.forEach((meta, i) => {
    const x = strip.x + i * cellW;
    if (i > 0) {
      ctx.fillStyle = 'rgba(74,111,165,0.35)';
      ctx.fillRect(x, strip.y + 16, 1.5, strip.h - 32);
    }
    drawText(ctx, meta.label, x + 18, strip.y + 32, {
      font: FONTS.mono(16, 700),
      color: COLORS.textMuted,
      letterSpacing: 1.8,
    });
    drawText(ctx, String(Math.floor(state.resources[meta.key])), x + 18, strip.y + 78, {
      font: FONTS.display(36, 700),
      color: meta.color,
    });
    const inc = state.income[meta.key];
    drawText(ctx, `${inc >= 0 ? '+' : ''}${inc}`, x + cellW - 14, strip.y + 78, {
      font: FONTS.mono(17, 500),
      color: inc > 0 ? COLORS.positive : inc < 0 ? COLORS.danger : COLORS.textMuted,
      align: 'right',
    });
  });

  // Clock: pause/play then 1x/2x.
  const p = layout.play;
  fillRoundRect(ctx, p, 14, clock.playing ? 'rgba(255,255,255,0.06)' : COLORS.gold);
  strokeRoundRect(ctx, p, 14, clock.playing ? COLORS.gold : COLORS.gold, 1.6);
  if (clock.playing) {
    const cx = p.x + 44;
    const cy = p.y + p.h / 2;
    fillRoundRect(ctx, { x: cx - 13, y: cy - 19, w: 9, h: 38 }, 3, COLORS.gold);
    fillRoundRect(ctx, { x: cx + 4, y: cy - 19, w: 9, h: 38 }, 3, COLORS.gold);
    drawText(ctx, 'PAUSE', p.x + 74, cy + 2, {
      font: FONTS.mono(20, 700),
      color: COLORS.parchment,
      baseline: 'middle',
      letterSpacing: 1.2,
    });
  } else {
    const cx = p.x + 44;
    const cy = p.y + p.h / 2;
    ctx.fillStyle = COLORS.ink;
    ctx.beginPath();
    ctx.moveTo(cx - 12, cy - 20);
    ctx.lineTo(cx + 20, cy);
    ctx.lineTo(cx - 12, cy + 20);
    ctx.closePath();
    ctx.fill();
    drawText(ctx, 'PLAY', p.x + 74, cy + 2, {
      font: FONTS.mono(20, 700),
      color: COLORS.ink,
      baseline: 'middle',
      letterSpacing: 1.2,
    });
  }

  for (const s of [
    { r: layout.speed1, label: '1×', value: 1 as ClockSpeed },
    { r: layout.speed2, label: '2×', value: 2 as ClockSpeed },
  ]) {
    const active = clock.speed === s.value;
    if (active) {
      fillRoundRect(ctx, s.r, 14, COLORS.gold);
    } else {
      fillRoundRect(ctx, s.r, 14, 'rgba(255,255,255,0.04)');
      strokeRoundRect(ctx, s.r, 14, 'rgba(212,175,55,0.2)', 1);
    }
    drawText(ctx, s.label, s.r.x + s.r.w / 2, s.r.y + s.r.h / 2 + 2, {
      font: FONTS.display(30, 700),
      color: active ? COLORS.backdrop : COLORS.textMuted,
      align: 'center',
      baseline: 'middle',
    });
  }

  // ---- Bottom tabs.
  const tray = layout.tray;
  const trayGrad = ctx.createLinearGradient(0, tray.y - 30, 0, LOGICAL_HEIGHT);
  trayGrad.addColorStop(0, 'rgba(10,17,40,0)');
  trayGrad.addColorStop(0.35, 'rgba(8,14,32,0.94)');
  trayGrad.addColorStop(1, 'rgba(7,12,28,1)');
  ctx.fillStyle = trayGrad;
  ctx.fillRect(0, tray.y - 30, LOGICAL_WIDTH, tray.h + 30);

  // Simple icon tabs, no boxes: the active one is gold and gets a short gold
  // rule above it. Everything else recedes to steel grey.
  layout.tabs.forEach((r, i) => {
    const tab = MAP_TABS[i]!;
    const isActive = activeTab === tab.id;
    const isDown = pressed === `tab:${tab.id}`;
    const centre = r.x + r.w / 2;
    const lift = isDown ? 2 : 0;
    if (isActive) {
      ctx.save();
      ctx.shadowColor = 'rgba(212,175,55,0.45)';
      ctx.shadowBlur = 14;
      fillRoundRect(ctx, { x: centre - 34, y: r.y - 3, w: 68, h: 4 }, 2, COLORS.gold);
      ctx.restore();
    }
    drawText(ctx, tab.glyph, centre, r.y + r.h * 0.4 + lift, {
      font: FONTS.body(32, 600),
      color: isActive ? COLORS.gold : 'rgba(143,160,190,0.7)',
      align: 'center',
      baseline: 'middle',
    });
    drawText(ctx, tab.label, centre, r.y + r.h * 0.76 + lift, {
      font: FONTS.mono(16, 700),
      color: isActive ? COLORS.gold : 'rgba(143,160,190,0.62)',
      align: 'center',
      baseline: 'middle',
      letterSpacing: 1.4,
    });
  });

  // Holding count, in the gap the tray gradient leaves.
  drawText(ctx, `${ownedCount} REGION${ownedCount === 1 ? '' : 'S'}`, LOGICAL_WIDTH - 24, tray.y + 8, {
    font: FONTS.mono(14, 600),
    color: 'rgba(143,160,190,0.55)',
    align: 'right',
    letterSpacing: 1.6,
  });

  return layout;
}

export function hudHit(layout: MapHudLayout, x: number, y: number): string | null {
  if (rectContains(layout.menu, x, y)) return 'menu';
  if (rectContains(layout.play, x, y)) return 'play';
  if (rectContains(layout.speed1, x, y)) return 'speed1';
  if (rectContains(layout.speed2, x, y)) return 'speed2';
  for (let i = 0; i < layout.tabs.length; i++) {
    if (rectContains(layout.tabs[i]!, x, y)) return `tab:${MAP_TABS[i]!.id}`;
  }
  return null;
}
