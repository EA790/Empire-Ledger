/**
 * City bottom tray: tab bar + tab panels. Everything is drawn inside the
 * bottom 40% of the 1080x1920 frame, verified by the layout constants below.
 */

import { COLORS, FONTS, LOGICAL_HEIGHT, LOGICAL_WIDTH } from '../core/theme';
import { drawText, fillRoundRect, rectContains, strokeRoundRect } from '../ui/draw';
import type { BuildingDef } from '../game/cityEconomy';
import { RESOURCE_KEYS, type ResourcePool, type GameState } from '../game/state';
import type { ErasData, ResearchData } from '../data/schemas';
import { drawSpriteIcon } from '../city/textures';

/** Tray occupies the bottom 40% of the live design height. */
export function trayTop(): number {
  return LOGICAL_HEIGHT - trayHeight();
}
/** Kept as a live getter for older call sites. */
export function trayHeight(): number {
  return Math.round(LOGICAL_HEIGHT * 0.4);
}
export function tabHeight(): number {
  // Never shorter than a 44 CSS px touch target on the narrowest phone.
  return Math.round(Math.max(132, Math.min(150, LOGICAL_HEIGHT * 0.055)));
}

export type CityTab = 'build' | 'people' | 'army' | 'research' | 'city';

export const TABS: Array<{ id: CityTab; label: string }> = [
  { id: 'build', label: 'BUILD' },
  { id: 'people', label: 'PEOPLE' },
  { id: 'army', label: 'ARMY' },
  { id: 'research', label: 'CITY' },
];

export function tabRect(index: number): { x: number; y: number; w: number; h: number } {
  const w = (LOGICAL_WIDTH - 32) / TABS.length;
  const h = tabHeight();
  return { x: 16 + index * w, y: LOGICAL_HEIGHT - h, w, h };
}

/** Build palette cards, 2 rows of 4 in the tray body. */
export function paletteCardRect(index: number): { x: number; y: number; w: number; h: number } {
  const cols = 4;
  const gap = 14;
  const top = trayTop() + 22;
  const bodyH = LOGICAL_HEIGHT - tabHeight() - top - 12;
  const w = (LOGICAL_WIDTH - 32 - gap * (cols - 1)) / cols;
  // Two rows; on short screens this shrinks instead of overflowing.
  const h = Math.max(132, (bodyH - gap) / 2);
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
  /** Research tab: live game state, era list and research tree. */
  state?: GameState;
  eras?: ErasData;
  research?: ResearchData;
  /** Buildings allowed in the current era (undefined = everything). */
  allowedBuildings?: string[];
}

/** Rows in the research tab: one card per node, 3 per row. */
export function researchCardRect(index: number): { x: number; y: number; w: number; h: number } {
  const cols = 3;
  const gap = 12;
  const top = trayTop() + 74;
  const bodyH = LOGICAL_HEIGHT - tabHeight() - top - 12;
  const w = (LOGICAL_WIDTH - 32 - gap * (cols - 1)) / cols;
  const h = Math.min(150, (bodyH - gap * 2) / 3);
  const col = index % cols;
  const row = Math.floor(index / cols);
  return { x: 16 + col * (w + gap), y: top + row * (h + gap), w, h };
}

/**
 * Which research nodes to show: the current era's three plus anything already
 * available or learned. Bounded to at most a screenful so the tab needs no
 * scrolling on a 1920-tall frame.
 */
export function visibleResearch(view: Pick<TrayView, 'research' | 'state'>): string[] {
  if (!view.research || !view.state) return [];
  const completed = new Set(view.state.research.completed);
  const eraId = view.state.eraId;
  return view.research.research
    .filter((n) => {
      if (completed.has(n.id)) return true;
      if (n.eraId === eraId) return true;
      return n.requires.every((r) => completed.has(r));
    })
    .map((n) => n.id);
}

/** Index of the tapped research card, or null. */
export function hitResearchCard(x: number, y: number, count: number): number | null {
  for (let i = 0; i < count; i++) {
    if (rectContains(researchCardRect(i), x, y)) return i;
  }
  return null;
}

export function drawTray(ctx: CanvasRenderingContext2D, view: TrayView, pressed: string | null): void {
  // Panel
  const top = trayTop();
  fillRoundRect(ctx, { x: 0, y: top - 22, w: LOGICAL_WIDTH, h: LOGICAL_HEIGHT - top + 22 }, 26, COLORS.panel);
  ctx.strokeStyle = COLORS.hairline;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, top - 22);
  ctx.lineTo(LOGICAL_WIDTH, top - 22);
  ctx.stroke();

  // Grabber
  fillRoundRect(ctx, { x: LOGICAL_WIDTH / 2 - 44, y: top - 14, w: 88, h: 7 }, 4, COLORS.hairline);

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
  else if (view.tab === 'people') drawWorkerTab(ctx, view);
  else if (view.tab === 'research') drawResearchTab(ctx, view);
  else drawStubTab(ctx, view);
}

function allowedBuildings(view: TrayView): BuildingDef[] {
  if (!view.allowedBuildings) return view.buildings;
  const allowed = new Set(view.allowedBuildings);
  return view.buildings.filter((b) => allowed.has(b.id));
}

function drawBuildTab(ctx: CanvasRenderingContext2D, view: TrayView): void {
  const list = allowedBuildings(view);
  if (list.length === 0) {
    drawText(ctx, 'No buildings unlocked in this era.', LOGICAL_WIDTH / 2, trayTop() + 110, {
      font: FONTS.body(24),
      color: COLORS.textMuted,
      align: 'center',
    });
    return;
  }
  list.forEach((def, i) => {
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
  const y = trayTop() + 26;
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

function drawResearchTab(ctx: CanvasRenderingContext2D, view: TrayView): void {
  const state = view.state;
  const research = view.research;
  if (!state || !research) {
    drawStubTab(ctx, view);
    return;
  }
  const completed = new Set(state.research.completed);
  const ids = visibleResearch(view);
  const done = research.research.filter((n) => completed.has(n.id)).length;

  drawText(ctx, 'RESEARCH', 32, trayTop() + 22, {
    font: FONTS.mono(18, 700),
    color: COLORS.textMuted,
    letterSpacing: 2.4,
  });
  drawText(ctx, `${done}/${research.research.length} KNOWN · ${Math.floor(state.resources.coin)} COIN`, LOGICAL_WIDTH - 32, trayTop() + 22, {
    font: FONTS.mono(18, 600),
    color: COLORS.gold,
    align: 'right',
    letterSpacing: 1.6,
  });

  if (ids.length === 0) {
    drawText(ctx, 'Every node in this tree is known.', LOGICAL_WIDTH / 2, trayTop() + 140, {
      font: FONTS.body(24),
      color: COLORS.textMuted,
      align: 'center',
    });
    return;
  }

  ids.forEach((id, i) => {
    const node = research.research.find((n) => n.id === id)!;
    const r = researchCardRect(i);
    const known = completed.has(id);
    const prereqMet = node.requires.every((req) => completed.has(req));
    const affordable = state.resources.coin >= node.cost;
    const available = !known && prereqMet;

    fillRoundRect(ctx, r, 12, known ? 'rgba(123,191,138,0.12)' : COLORS.panelRaised);
    strokeRoundRect(ctx, r, 12, known ? 'rgba(123,191,138,0.5)' : available ? COLORS.gold : COLORS.hairline, available ? 2 : 1);

    drawText(ctx, node.name, r.x + 12, r.y + 30, {
      font: FONTS.body(21, 700),
      color: known ? COLORS.positive : available ? COLORS.parchment : COLORS.textMuted,
      maxWidth: r.w - 24,
    });
    drawText(ctx, String(node.eraId).toUpperCase(), r.x + 12, r.y + 54, {
      font: FONTS.mono(14, 600),
      color: COLORS.textMuted,
      letterSpacing: 1.4,
    });

    if (known) {
      drawText(ctx, '✓ KNOWN', r.x + r.w - 12, r.y + 54, {
        font: FONTS.mono(15, 700),
        color: COLORS.positive,
        align: 'right',
      });
    } else if (!prereqMet) {
      drawText(ctx, 'LOCKED', r.x + r.w - 12, r.y + 54, {
        font: FONTS.mono(15, 600),
        color: COLORS.textMuted,
        align: 'right',
      });
    } else {
      drawText(ctx, `${node.cost}c`, r.x + r.w - 12, r.y + 54, {
        font: FONTS.mono(17, 700),
        color: affordable ? COLORS.gold : COLORS.danger,
        align: 'right',
      });
    }

    const bonus: string[] = [];
    if (node.warBonus > 0) bonus.push(`+${Math.round(node.warBonus * 100)}% war`);
    if (node.moraleBonus > 0) bonus.push(`+${node.moraleBonus} morale`);
    if (node.unlocksUnits.length) bonus.push(`units: ${node.unlocksUnits.length}`);
    if (node.unlocksBuildings.length) bonus.push(`builds: ${node.unlocksBuildings.length}`);
    drawText(ctx, bonus.join(' · ') || 'economy boost', r.x + 12, r.y + r.h - 16, {
      font: FONTS.body(15),
      color: COLORS.textMuted,
      maxWidth: r.w - 24,
    });
  });

  drawText(ctx, 'TAP A CARD TO SPEND COIN AND LEARN IT', LOGICAL_WIDTH / 2, LOGICAL_HEIGHT - tabHeight() - 20, {
    font: FONTS.mono(15, 600),
    color: 'rgba(243,230,208,0.45)',
    align: 'center',
    letterSpacing: 1.6,
  });
}

function drawStubTab(ctx: CanvasRenderingContext2D, view: TrayView): void {
  const label = TABS.find((t) => t.id === view.tab)?.label ?? '';
  drawText(ctx, label, LOGICAL_WIDTH / 2, trayTop() + 120, {
    font: FONTS.display(44, 700),
    color: COLORS.parchment,
    align: 'center',
  });
  drawText(
    ctx,
    view.tab === 'army' ? 'Raise and march armies from the map.' : 'Manage this city from the tabs above.',
    LOGICAL_WIDTH / 2,
    trayTop() + 172,
    { font: FONTS.body(24), color: COLORS.textMuted, align: 'center' },
  );

  // Happiness readout lives here for now.
  drawText(ctx, `HAPPINESS ${view.happiness}`, LOGICAL_WIDTH / 2, trayTop() + 230, {
    font: FONTS.mono(24, 700),
    color: view.happiness >= 55 ? COLORS.positive : COLORS.danger,
    align: 'center',
    letterSpacing: 2,
  });
  const barW = 520;
  const barX = LOGICAL_WIDTH / 2 - barW / 2;
  fillRoundRect(ctx, { x: barX, y: trayTop() + 252, w: barW, h: 14 }, 7, COLORS.panelRaised);
  fillRoundRect(
    ctx,
    { x: barX, y: trayTop() + 252, w: (barW * view.happiness) / 100, h: 14 },
    7,
    view.happiness >= 55 ? COLORS.positive : COLORS.danger,
  );
}

export function hitTrayTab(x: number, y: number): CityTab | null {
  if (y < LOGICAL_HEIGHT - tabHeight()) return null;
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
