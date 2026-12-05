/**
 * City bottom tray: tab bar + tab panels. Everything is drawn inside the
 * bottom 40% of the 1080x1920 frame, verified by the layout constants below.
 */

import { COLORS, FONTS, LOGICAL_HEIGHT, LOGICAL_WIDTH } from '../core/theme';
import { drawText, fillRoundRect, rectContains, strokeRoundRect } from '../ui/draw';
import type { BuildingDef } from '../game/cityEconomy';
import { RESOURCE_KEYS, type ResourcePool } from '../game/state';
import { drawSpriteIcon } from '../city/textures';

export const TRAY_TOP = Math.round(LOGICAL_HEIGHT * 0.6);
export const TRAY_HEIGHT = LOGICAL_HEIGHT - TRAY_TOP;
export const TAB_HEIGHT = 96;

export type CityTab = 'build' | 'workers' | 'research' | 'army' | 'city';

export const TABS: Array<{ id: CityTab; label: string }> = [
  { id: 'build', label: 'BUILD' },
  { id: 'workers', label: 'WORKERS' },
  { id: 'research', label: 'RESEARCH' },
  { id: 'army', label: 'ARMY' },
  { id: 'city', label: 'CITY' },
];

export function tabRect(index: number): { x: number; y: number; w: number; h: number } {
  const w = (LOGICAL_WIDTH - 32) / TABS.length;
  return { x: 16 + index * w, y: LOGICAL_HEIGHT - TAB_HEIGHT, w, h: TAB_HEIGHT };
}

/** Build palette cards, 2 rows of 4 in the tray body. */
export function paletteCardRect(index: number): { x: number; y: number; w: number; h: number } {
  const cols = 4;
  const gap = 14;
  const top = TRAY_TOP + 26;
  const bodyH = LOGICAL_HEIGHT - TAB_HEIGHT - top - 18;
  const w = (LOGICAL_WIDTH - 32 - gap * (cols - 1)) / cols;
  const h = (bodyH - gap) / 2;
  const col = index % cols;
  const row = Math.floor(index / cols);
  return { x: 16 + col * (w + gap), y: top + row * (h + gap), w, h };
}

export interface TrayView {
  tab: CityTab;
  buildings: BuildingDef[];
  selectedBuildingId: string | null;
  resources: ResourcePool;
  income: ResourcePool;
  employed: number;
  idle: number;
  happiness: number;
  population: number;
}

export function drawTray(ctx: CanvasRenderingContext2D, view: TrayView, pressed: string | null): void {
  // Panel
  fillRoundRect(ctx, { x: 0, y: TRAY_TOP - 24, w: LOGICAL_WIDTH, h: TRAY_HEIGHT + 24 }, 26, COLORS.panel);
  ctx.strokeStyle = COLORS.hairline;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, TRAY_TOP - 24);
  ctx.lineTo(LOGICAL_WIDTH, TRAY_TOP - 24);
  ctx.stroke();

  // Grabber
  fillRoundRect(ctx, { x: LOGICAL_WIDTH / 2 - 44, y: TRAY_TOP - 16, w: 88, h: 7 }, 4, COLORS.hairline);

  // Tab strip
  TABS.forEach((tab, i) => {
    const r = tabRect(i);
    const active = view.tab === tab.id;
    if (active) {
      fillRoundRect(ctx, { x: r.x + 6, y: r.y + 8, w: r.w - 12, h: r.h - 12 }, 12, COLORS.panelRaised);
      ctx.fillStyle = COLORS.gold;
      ctx.fillRect(r.x + 16, r.y + 10, r.w - 32, 4);
    } else if (pressed === `tab:${tab.id}`) {
      fillRoundRect(ctx, { x: r.x + 6, y: r.y + 8, w: r.w - 12, h: r.h - 12 }, 12, 'rgba(255,255,255,0.05)');
    }
    drawText(ctx, tab.label, r.x + r.w / 2, r.y + r.h / 2 + 2, {
      font: FONTS.mono(19, active ? 700 : 500),
      color: active ? COLORS.gold : COLORS.textMuted,
      align: 'center',
      baseline: 'middle',
      letterSpacing: 1.4,
    });
  });

  if (view.tab === 'build') drawBuildTab(ctx, view);
  else if (view.tab === 'workers') drawWorkerTab(ctx, view);
  else drawStubTab(ctx, view);
}

function drawBuildTab(ctx: CanvasRenderingContext2D, view: TrayView): void {
  view.buildings.forEach((def, i) => {
    const r = paletteCardRect(i);
    const selected = view.selectedBuildingId === def.id;
    fillRoundRect(ctx, r, 14, selected ? 'rgba(217,164,65,0.18)' : COLORS.panelRaised);
    strokeRoundRect(ctx, r, 14, selected ? COLORS.gold : COLORS.hairline, selected ? 2 : 1);

    drawSpriteIcon(ctx, def.id, r.x + r.w / 2, r.y + r.h * 0.42, Math.min(r.w, r.h) * 0.52);
    drawText(ctx, def.name, r.x + r.w / 2, r.y + r.h - 36, {
      font: FONTS.body(22, 600),
      color: selected ? COLORS.goldBright : COLORS.text,
      align: 'center',
    });
    drawText(ctx, `${def.cost.coin}c · ${def.workers}w`, r.x + r.w / 2, r.y + r.h - 12, {
      font: FONTS.mono(17, 500),
      color: COLORS.textMuted,
      align: 'center',
    });
  });
}

function drawWorkerTab(ctx: CanvasRenderingContext2D, view: TrayView): void {
  const y = TRAY_TOP + 30;
  drawText(ctx, 'POPULATION', 32, y + 8, {
    font: FONTS.mono(18, 600),
    color: COLORS.textMuted,
    letterSpacing: 2,
  });
  drawText(ctx, String(view.population), 32, y + 54, {
    font: FONTS.display(48, 700),
    color: COLORS.parchment,
  });
  drawText(ctx, `${view.employed} employed · ${view.idle} idle`, 32, y + 92, {
    font: FONTS.body(26, 500),
    color: COLORS.textMuted,
  });
  drawText(ctx, 'Idle workers still consume food.', 32, y + 130, {
    font: FONTS.body(21),
    color: 'rgba(160,141,120,0.8)',
  });
  drawText(ctx, 'Tap a building on the map to assign workers.', 32, y + 170, {
    font: FONTS.body(21),
    color: COLORS.gold,
  });
}

function drawStubTab(ctx: CanvasRenderingContext2D, view: TrayView): void {
  const label = TABS.find((t) => t.id === view.tab)?.label ?? '';
  drawText(ctx, label, LOGICAL_WIDTH / 2, TRAY_TOP + 130, {
    font: FONTS.display(44, 700),
    color: COLORS.parchment,
    align: 'center',
  });
  drawText(
    ctx,
    view.tab === 'research' ? 'Research tree arrives in Milestone 4.' : 'Armies arrive in Milestone 4.',
    LOGICAL_WIDTH / 2,
    TRAY_TOP + 182,
    { font: FONTS.body(24), color: COLORS.textMuted, align: 'center' },
  );

  // Happiness readout lives here for now.
  drawText(ctx, `HAPPINESS ${view.happiness}`, LOGICAL_WIDTH / 2, TRAY_TOP + 250, {
    font: FONTS.mono(24, 700),
    color: view.happiness >= 55 ? COLORS.positive : COLORS.danger,
    align: 'center',
    letterSpacing: 2,
  });
  const barW = 520;
  const barX = LOGICAL_WIDTH / 2 - barW / 2;
  fillRoundRect(ctx, { x: barX, y: TRAY_TOP + 272, w: barW, h: 14 }, 7, COLORS.panelRaised);
  fillRoundRect(
    ctx,
    { x: barX, y: TRAY_TOP + 272, w: (barW * view.happiness) / 100, h: 14 },
    7,
    view.happiness >= 55 ? COLORS.positive : COLORS.danger,
  );
}

export function hitTrayTab(x: number, y: number): CityTab | null {
  if (y < LOGICAL_HEIGHT - TAB_HEIGHT) return null;
  for (let i = 0; i < TABS.length; i++) {
    const r = tabRect(i);
    if (rectContains(r, x, y)) return TABS[i]!.id;
  }
  return null;
}

export function hitPaletteCard(x: number, y: number, count: number): number | null {
  for (let i = 0; i < count; i++) {
    if (rectContains(paletteCardRect(i), x, y)) return i;
  }
  return null;
}

export function formatPool(pool: ResourcePool): string {
  return RESOURCE_KEYS.filter((k) => pool[k] !== 0)
    .map((k) => `${pool[k] > 0 ? '+' : ''}${pool[k]} ${k}`)
    .join('  ');
}
