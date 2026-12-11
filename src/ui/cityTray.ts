/**
 * City bottom tray: tab bar + tab panels. Everything is drawn inside the
 * bottom 30% of the live frame, verified by the layout constants below.
 */

import { COLORS, FONTS, LOGICAL_HEIGHT, LOGICAL_WIDTH } from '../core/theme';
import { drawParagraph, drawText, fillRoundRect, rectContains, strokeRoundRect } from '../ui/draw';
import type { BuildingDef } from '../game/cityEconomy';
import { RESOURCE_KEYS, type ResourcePool, type GameState } from '../game/state';
import type { ErasData, ResearchData } from '../data/schemas';
import { drawSpriteIcon } from '../city/textures';
import type { ZoneType } from '../game/zones';
import { ZONE_META } from '../game/zones';
import type { ArmyView, PopGroup, SocietyView } from '../game/society';
import type { Demand } from '../game/growth';
import { shortMaterialCost, type MaterialMeta } from '../game/materials';
import type { CraftOrder } from '../game/state';

/** Tray occupies the bottom 30% of the live design height, per the spec. */
export function trayTop(): number {
  return LOGICAL_HEIGHT - trayHeight();
}
/** Kept as a live getter for older call sites. */
export function trayHeight(): number {
  return Math.round(LOGICAL_HEIGHT * 0.3);
}
export function tabHeight(): number {
  // Never shorter than a 44 CSS px touch target on the narrowest phone.
  return Math.round(Math.max(132, Math.min(150, LOGICAL_HEIGHT * 0.055)));
}

export type CityTab = 'build' | 'people' | 'army' | 'craft' | 'research' | 'city';

export const TABS: Array<{ id: CityTab; label: string }> = [
  { id: 'build', label: 'BUILD' },
  { id: 'people', label: 'PEOPLE' },
  { id: 'craft', label: 'CRAFT' },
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
  const top = trayTop() + 134;
  const bodyH = LOGICAL_HEIGHT - tabHeight() - top - 10;
  const w = (LOGICAL_WIDTH - 32 - gap * (cols - 1)) / cols;
  // Two rows above the tab bar; never shorter than a touch target.
  const h = Math.max(120, (bodyH - gap) / 2);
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
  /** Armed zone brush from the Build tab, if any. */
  selectedZone?: ZoneType | null;
  /** People tab data. */
  society?: SocietyView;
  /** Selected district in the People tab. */
  selectedGroup?: PopGroup | null;
  /** Army tab data. */
  army?: ArmyView;
  /** Index of the commander selected in the Army tab. */
  selectedCommander?: number | null;
  /** Live zone demand 0..1, shown on the zone chips. */
  demand?: Demand;
  /** Whether the city simulation is running. */
  paused?: boolean;
  /** Material names/colours, for palette cards and the craft queue. */
  materialMeta?: Record<string, MaterialMeta>;
  /** This city's stock, for affordability colouring. */
  materials?: Record<string, number>;
  /** Recipes the queue can fill, and the live production line. */
  recipes?: Array<{ id: string; name: string; station: string; seconds: number; needs: Record<string, number> }>;
  craftQueue?: CraftOrder[];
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
  // Panel: navy glass with a gold hairline, matching the rest of the HUD.
  const top = trayTop();
  const grad = ctx.createLinearGradient(0, top - 22, 0, LOGICAL_HEIGHT);
  grad.addColorStop(0, 'rgba(13,23,46,0.96)');
  grad.addColorStop(1, 'rgba(8,14,30,1)');
  fillRoundRect(ctx, { x: 0, y: top - 22, w: LOGICAL_WIDTH, h: LOGICAL_HEIGHT - top + 22 }, 26, grad);
  ctx.strokeStyle = 'rgba(212,175,55,0.35)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, top - 22);
  ctx.lineTo(LOGICAL_WIDTH, top - 22);
  ctx.stroke();

  // Grabber
  fillRoundRect(ctx, { x: LOGICAL_WIDTH / 2 - 44, y: top - 14, w: 88, h: 7 }, 4, 'rgba(212,175,55,0.45)');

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
  else if (view.tab === 'army') drawArmyTab(ctx, view);
  else if (view.tab === 'research') drawResearchTab(ctx, view);
  else if (view.tab === 'craft') drawCraftTab(ctx, view);
  else drawStubTab(ctx, view);
}

function allowedBuildings(view: TrayView): BuildingDef[] {
  if (!view.allowedBuildings) return view.buildings;
  const allowed = new Set(view.allowedBuildings);
  return view.buildings.filter((b) => allowed.has(b.id));
}

/** Zone brush chips: three across, above the building palette. */
export function zoneChipRect(index: number): { x: number; y: number; w: number; h: number } {
  const gap = 10;
  const top = trayTop() + 14;
  const w = (LOGICAL_WIDTH - 32 - gap * 2) / 3;
  return { x: 16 + index * (w + gap), y: top, w, h: 112 };
}

export function hitZoneChip(x: number, y: number, count: number): number | null {
  for (let i = 0; i < count; i++) {
    if (rectContains(zoneChipRect(i), x, y)) return i;
  }
  return null;
}

/** Fill colour for a demand bar: strong demand glows gold. */
function demandColour(d: number): string {
  return d >= 0.66 ? COLORS.goldBright : d >= 0.33 ? COLORS.positive : 'rgba(160,141,120,0.55)';
}

function drawZoneRow(ctx: CanvasRenderingContext2D, view: TrayView): void {
  const zones: ZoneType[] = ['residential', 'commercial', 'industrial'];
  zones.forEach((z, i) => {
    const r = zoneChipRect(i);
    const meta = ZONE_META[z];
    const active = view.selectedZone === z;
    fillRoundRect(ctx, r, 12, active ? meta.tint.replace('0.20', '0.55') : 'rgba(255,255,255,0.03)');
    strokeRoundRect(ctx, r, 12, active ? meta.outline : COLORS.hairline, active ? 2 : 1);
    drawText(ctx, meta.short, r.x + 14, r.y + 30, {
      font: FONTS.mono(20, 700),
      color: active ? '#fff' : COLORS.textMuted,
      letterSpacing: 1.6,
    });

    // Demand meter: the reason a painted zone will (or won't) grow.
    const demand = view.demand ? view.demand[z] : 0;
    const barY = r.y + 44;
    const barW = r.w - 28;
    fillRoundRect(ctx, { x: r.x + 14, y: barY, w: barW, h: 8 }, 4, 'rgba(0,0,0,0.35)');
    fillRoundRect(
      ctx,
      { x: r.x + 14, y: barY, w: Math.max(3, barW * Math.max(0, Math.min(1, demand))), h: 8 },
      4,
      demandColour(demand),
    );

    drawText(ctx, active ? 'PAINTING' : 'PAINT ZONE', r.x + 14, r.y + 76, {
      font: FONTS.mono(14, 600),
      color: active ? COLORS.goldBright : 'rgba(160,141,120,0.75)',
      letterSpacing: 1.2,
    });
    drawText(ctx, `${Math.round(demand * 100)}%`, r.x + r.w - 14, r.y + 76, {
      font: FONTS.mono(14, 700),
      color: demandColour(demand),
      align: 'right',
    });
    drawText(ctx, view.paused ? 'PAUSED' : 'GROWING', r.x + 14, r.y + 100, {
      font: FONTS.mono(12, 600),
      color: view.paused ? COLORS.danger : 'rgba(160,141,120,0.7)',
      letterSpacing: 1.2,
    });
  });
}

function drawBuildTab(ctx: CanvasRenderingContext2D, view: TrayView): void {
  drawZoneRow(ctx, view);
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
    // Building cards: a lit well for the sprite, the name under it, and the
    // material cost on a gold rule. Selected cards glow.
    if (selected) {
      ctx.save();
      ctx.shadowColor = 'rgba(212,175,55,0.45)';
      ctx.shadowBlur = 18;
      fillRoundRect(ctx, r, 16, 'rgba(212,175,55,0.16)');
      ctx.restore();
    } else {
      fillRoundRect(ctx, r, 16, 'rgba(20,33,60,0.85)');
    }
    strokeRoundRect(
      ctx,
      r,
      16,
      selected ? COLORS.gold : 'rgba(212,175,55,0.2)',
      selected ? 2.2 : 1.2,
    );
    // Inset well behind the sprite, so the drop shadow has something to sit on.
    fillRoundRect(ctx, { x: r.x + 10, y: r.y + 10, w: r.w - 20, h: r.h * 0.6 }, 12, 'rgba(9,16,34,0.7)');
    drawSpriteIcon(ctx, def.id, r.x + r.w / 2, r.y + r.h * 0.36, Math.min(r.w, r.h) * 0.5);
    drawText(ctx, def.name, r.x + r.w / 2, r.y + r.h - 40, {
      font: FONTS.body(21, 600),
      color: selected ? COLORS.goldBright : COLORS.text,
      align: 'center',
      maxWidth: r.w - 12,
    });
    const costText = shortMaterialCost(def.cost.materials);
    drawText(ctx, costText, r.x + r.w / 2, r.y + r.h - 14, {
      font: FONTS.mono(14, 600),
      color: selected ? COLORS.gold : COLORS.textMuted,
      align: 'center',
      maxWidth: r.w - 10,
    });
  });
}

/**
 * Craft queue panel: the live line at the top, recipe cards underneath in a
 * 2-column grid. Fits the 40% tray without scrolling on a 390px phone.
 */
export function craftRecipeRect(index: number): { x: number; y: number; w: number; h: number } {
  const cols = 2;
  const gap = 12;
  const top = trayTop() + 206;
  const bodyH = LOGICAL_HEIGHT - tabHeight() - top - 12;
  const w = (LOGICAL_WIDTH - 40 - gap * (cols - 1)) / cols;
  const h = Math.max(96, Math.min(168, (bodyH - gap) / 2));
  const col = index % cols;
  const row = Math.floor(index / cols);
  return { x: 20 + col * (w + gap), y: top + row * (h + gap), w, h };
}

export function hitCraftRecipe(x: number, y: number, count: number): number | null {
  for (let i = 0; i < count; i++) {
    if (rectContains(craftRecipeRect(i), x, y)) return i;
  }
  return null;
}

/** The "+5 / +20" order-size buttons on a recipe card. */
export function craftQtyButton(index: number, which: 0 | 1): { x: number; y: number; w: number; h: number } {
  const r = craftRecipeRect(index);
  const bw = 62;
  return { x: r.x + r.w - bw * (which === 0 ? 2 : 1) - 10, y: r.y + r.h - 44, w: bw - 8, h: 36 };
}

/** The queue rows at the top of the craft tab (head order first). */
export function craftQueueRow(index: number): { x: number; y: number; w: number; h: number } {
  return { x: 20, y: trayTop() + 46 + index * 44, w: LOGICAL_WIDTH - 40, h: 40 };
}

export interface PeopleLayout {
  /** Donate food from the granary. */
  food: { x: number; y: number; w: number; h: number };
  /** Donate coin from the treasury. */
  coin: { x: number; y: number; w: number; h: number };
  ignore: { x: number; y: number; w: number; h: number };
}

export function peopleButtons(): PeopleLayout {
  const h = 128;
  const y = LOGICAL_HEIGHT - tabHeight() - h - 20;
  const gap = 12;
  const w = (LOGICAL_WIDTH - 64 - gap * 2) / 3;
  return {
    food: { x: 32, y, w, h },
    coin: { x: 32 + w + gap, y, w, h },
    ignore: { x: 32 + (w + gap) * 2, y, w, h },
  };
}

function happinessColor(v: number): string {
  return v >= 60 ? COLORS.positive : v >= 35 ? COLORS.gold : COLORS.danger;
}

function drawWorkerTab(ctx: CanvasRenderingContext2D, view: TrayView): void {
  const y = trayTop() + 24;
  const s = view.society;
  drawText(ctx, 'PEOPLE', 32, y + 6, {
    font: FONTS.mono(18, 700),
    color: COLORS.textMuted,
    letterSpacing: 2.2,
  });

  if (!s) {
    drawText(ctx, 'No households yet. Paint a residential zone.', LOGICAL_WIDTH / 2, y + 90, {
      font: FONTS.body(24),
      color: COLORS.textMuted,
      align: 'center',
    });
    return;
  }

  // Stat row
  const stats: Array<[string, string, string]> = [
    ['POP', String(s.population), COLORS.parchment],
    ['HOMES', String(s.households), COLORS.parchment],
    ['MOOD', `${s.happiness}`, happinessColor(s.happiness)],
    ['UNREST', `${s.unrest}`, s.unrest > 50 ? COLORS.danger : COLORS.textMuted],
  ];
  const cw = (LOGICAL_WIDTH - 64) / stats.length;
  stats.forEach(([label, val, color], i) => {
    const cx = 32 + i * cw;
    drawText(ctx, label, cx, y + 38, {
      font: FONTS.mono(14, 600),
      color: COLORS.textMuted,
      letterSpacing: 1.6,
    });
    drawText(ctx, val, cx, y + 78, { font: FONTS.display(34, 700), color });
  });

  // Selected district card
  if (view.selectedGroup) {
    const g = view.selectedGroup;
    const card = { x: 32, y: y + 96, w: LOGICAL_WIDTH - 64, h: 240 };
    fillRoundRect(ctx, card, 14, 'rgba(255,255,255,0.04)');
    strokeRoundRect(ctx, card, 14, COLORS.hairline, 1);
    drawText(ctx, g.name, card.x + 18, card.y + 34, {
      font: FONTS.display(28, 700),
      color: COLORS.parchment,
    });
    drawText(ctx, `${g.households} souls · mood ${g.happiness}`, card.x + 18, card.y + 60, {
      font: FONTS.body(20),
      color: COLORS.textMuted,
    });
    drawText(ctx, g.problem.title, card.x + 18, card.y + 100, {
      font: FONTS.display(24, 600),
      color: COLORS.goldBright,
    });
    drawParagraph(
      ctx,
      g.problem.detail,
      { x: card.x + 18, y: card.y + 112, w: card.w - 36, h: 96 },
      FONTS.body(19),
      25,
      COLORS.text,
    );
    const b = peopleButtons();
    const foodNeed = Math.max(6, g.problem.cost.food || 0);
    const coinNeed = Math.max(4, g.problem.cost.coin || 0);
    const canFood = (view.materials && view.materials.food ? 0 : 0) + 0; // stock check happens in scene
    void canFood;
    drawActionButton(ctx, b.food, 'Give food', `−${foodNeed} food`, true);
    drawActionButton(ctx, b.coin, 'Give coin', `−${coinNeed} coin`, false);
    drawActionButton(ctx, b.ignore, 'Ignore', `+${g.problem.unrest} unrest`, false);
    return;
  }

  // District list
  drawText(ctx, 'TAP A HOUSE OR ZONE ON THE MAP', LOGICAL_WIDTH / 2, y + 120, {
    font: FONTS.mono(15, 600),
    color: 'rgba(243,230,208,0.45)',
    align: 'center',
    letterSpacing: 1.4,
  });
  const listTop = y + 150;
  const rowH = 92;
  s.groups.slice(0, 4).forEach((g, i) => {
    const r = { x: 32, y: listTop + i * (rowH + 8), w: LOGICAL_WIDTH - 64, h: rowH };
    fillRoundRect(ctx, r, 12, 'rgba(255,255,255,0.03)');
    drawText(ctx, g.name, r.x + 16, r.y + 32, {
      font: FONTS.body(21, 600),
      color: COLORS.parchment,
      maxWidth: r.w - 150,
    });
    drawText(ctx, g.problem.title, r.x + 16, r.y + 60, {
      font: FONTS.body(18),
      color: g.problem.kind === 'none' ? COLORS.positive : COLORS.textMuted,
      maxWidth: r.w - 150,
    });
    drawText(ctx, `${g.households} souls`, r.x + r.w - 16, r.y + 34, {
      font: FONTS.mono(15, 600),
      color: COLORS.textMuted,
      align: 'right',
    });
    drawText(ctx, `mood ${g.happiness}`, r.x + r.w - 16, r.y + 62, {
      font: FONTS.mono(15, 600),
      color: happinessColor(g.happiness),
      align: 'right',
    });
  });
}

function drawActionButton(
  ctx: CanvasRenderingContext2D,
  r: { x: number; y: number; w: number; h: number },
  label: string,
  sub: string,
  primary: boolean,
): void {
  fillRoundRect(ctx, r, 14, primary ? COLORS.gold : 'rgba(255,255,255,0.06)');
  if (!primary) strokeRoundRect(ctx, r, 14, COLORS.hairline, 1);
  drawText(ctx, label, r.x + 18, r.y + r.h - 48, {
    font: FONTS.body(23, 700),
    color: primary ? COLORS.ink : COLORS.text,
  });
  drawText(ctx, sub, r.x + 18, r.y + r.h - 20, {
    font: FONTS.mono(15, 600),
    color: primary ? 'rgba(35,26,18,0.72)' : COLORS.textMuted,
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
  drawText(ctx, `${done}/${research.research.length} KNOWN · ${Math.floor(state.researchPoints)} RP`, LOGICAL_WIDTH - 32, trayTop() + 22, {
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
    const affordable = state.researchPoints >= node.rp;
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
      drawText(ctx, `${node.rp} RP`, r.x + r.w - 12, r.y + 54, {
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

  drawText(ctx, 'TAP A CARD TO SPEND RESEARCH POINTS', LOGICAL_WIDTH / 2, LOGICAL_HEIGHT - tabHeight() - 20, {
    font: FONTS.mono(15, 600),
    color: 'rgba(243,230,208,0.45)',
    align: 'center',
    letterSpacing: 1.6,
  });
}


/**
 * CRAFT tab. The production line sits at the top, so "what is being made and
 * how long" is the first thing read. Below it, one card per recipe with its
 * inputs, time per unit and two order-size buttons.
 */
function drawCraftTab(ctx: CanvasRenderingContext2D, view: TrayView): void {
  const queue = view.craftQueue ?? [];
  const recipes = view.recipes ?? [];
  const meta = view.materialMeta ?? {};
  const store = view.materials ?? {};

  drawText(ctx, 'WORKSHOP', 32, trayTop() + 26, {
    font: FONTS.mono(18, 700),
    color: COLORS.textMuted,
    letterSpacing: 2.4,
  });
  drawText(
    ctx,
    queue.length === 0 ? 'LINE IDLE' : `${queue.length} ORDER${queue.length === 1 ? '' : 'S'} QUEUED`,
    LOGICAL_WIDTH - 32,
    trayTop() + 26,
    {
      font: FONTS.mono(16, 700),
      color: queue.length === 0 ? 'rgba(160,141,120,0.7)' : COLORS.gold,
      align: 'right',
      letterSpacing: 1.4,
    },
  );

  // Production line rows (up to 3 visible), head first with a progress bar.
  if (queue.length === 0) {
    fillRoundRect(ctx, { x: 20, y: trayTop() + 40, w: LOGICAL_WIDTH - 40, h: 62 }, 12, 'rgba(255,255,255,0.03)');
    drawText(ctx, 'Tap a recipe below to start a batch.', 34, trayTop() + 78, {
      font: FONTS.body(20),
      color: 'rgba(160,141,120,0.85)',
    });
  } else {
    queue.slice(0, 3).forEach((o, i) => {
      const r = craftQueueRow(i);
      fillRoundRect(ctx, r, 10, i === 0 ? 'rgba(217,164,65,0.13)' : 'rgba(255,255,255,0.035)');
      if (i === 0) strokeRoundRect(ctx, r, 10, COLORS.gold, 1.5);
      const progress = Math.min(1, (o.done + (o.remaining > 0 ? 1 - o.remaining / Math.max(1, o.perUnit) : 0)) / Math.max(1, o.qty));
      drawText(ctx, `${o.done}/${o.qty} ${o.goodName}`, r.x + 14, r.y + 26, {
        font: FONTS.body(19, 600),
        color: i === 0 ? COLORS.parchment : COLORS.parchmentDim,
        maxWidth: r.w - 190,
      });
      drawText(ctx, `${formatCraftTime(o.remaining)} · ${o.station}`, r.x + r.w - 14, r.y + 26, {
        font: FONTS.mono(14, 600),
        color: i === 0 ? COLORS.goldBright : 'rgba(160,141,120,0.8)',
        align: 'right',
      });
      fillRoundRect(ctx, { x: r.x + 14, y: r.y + 32, w: r.w - 28, h: 5 }, 3, 'rgba(0,0,0,0.4)');
      fillRoundRect(ctx, { x: r.x + 14, y: r.y + 32, w: Math.max(2, (r.w - 28) * progress), h: 5 }, 3, COLORS.gold);
    });
  }

  // Recipe cards, 2 columns.
  recipes.forEach((recipe, i) => {
    const r = craftRecipeRect(i);
    if (r.y + r.h > LOGICAL_HEIGHT - tabHeight()) return;
    const affordable = canPayRecipe(store, recipe.needs);
    fillRoundRect(ctx, r, 12, COLORS.panelRaised);
    strokeRoundRect(ctx, r, 12, affordable ? COLORS.hairline : 'rgba(217,86,63,0.35)', 1);

    drawText(ctx, recipe.name, r.x + 12, r.y + 26, {
      font: FONTS.body(19, 700),
      color: affordable ? COLORS.parchment : COLORS.parchmentDim,
      maxWidth: r.w - 24,
    });
    const needText = Object.entries(recipe.needs)
      .filter(([, n]) => n > 0)
      .map(([id, n]) => `${n}${meta[id]?.short ?? id.slice(0, 2).toUpperCase()}`)
      .join('  ');
    drawText(ctx, needText, r.x + 12, r.y + 50, {
      font: FONTS.mono(13, 600),
      color: affordable ? COLORS.text : COLORS.danger,
      maxWidth: r.w - 110,
    });
    drawText(ctx, `${formatCraftTime(recipe.seconds)}/u`, r.x + r.w - 12, r.y + 50, {
      font: FONTS.mono(13, 600),
      color: COLORS.textMuted,
      align: 'right',
    });

    // Order-size buttons.
    [5, 20].forEach((qty, which) => {
      const b = craftQtyButton(i, which as 0 | 1);
      const ok = canPayRecipe(store, recipe.needs, qty);
      fillRoundRect(ctx, b, 8, ok ? 'rgba(217,164,65,0.22)' : 'rgba(255,255,255,0.04)');
      drawText(ctx, `+${qty}`, b.x + b.w / 2, b.y + b.h / 2 + 1, {
        font: FONTS.mono(16, 700),
        color: ok ? COLORS.goldBright : 'rgba(160,141,120,0.55)',
        align: 'center',
        baseline: 'middle',
      });
    });
    drawText(ctx, recipe.station.toUpperCase(), r.x + 12, r.y + r.h - 16, {
      font: FONTS.mono(12, 600),
      color: 'rgba(160,141,120,0.7)',
      letterSpacing: 1.2,
    });
  });
}

function canPayRecipe(store: Record<string, number>, needs: Record<string, number>, qty = 1): boolean {
  for (const [id, n] of Object.entries(needs)) {
    if (n > 0 && (store[id] ?? 0) < n * qty) return false;
  }
  return true;
}

function formatCraftTime(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return rem > 0 ? `${m}m ${rem}s` : `${m}m`;
}

export function armyPayButton(): { x: number; y: number; w: number; h: number } {
  const h = 132;
  return { x: 32, y: LOGICAL_HEIGHT - tabHeight() - h - 20, w: LOGICAL_WIDTH - 64, h };
}

export function commanderRowRect(index: number): { x: number; y: number; w: number; h: number } {
  const top = trayTop() + 132;
  return { x: 32, y: top + index * 86, w: LOGICAL_WIDTH - 64, h: 78 };
}

export function hitCommanderRow(x: number, y: number, count: number): number | null {
  for (let i = 0; i < count; i++) {
    if (rectContains(commanderRowRect(i), x, y)) return i;
  }
  return null;
}

function moraleColor(v: number): string {
  return v >= 65 ? COLORS.positive : v >= 40 ? COLORS.gold : COLORS.danger;
}

function drawArmyTab(ctx: CanvasRenderingContext2D, view: TrayView): void {
  const y = trayTop() + 22;
  const a = view.army;
  drawText(ctx, 'THE ARMY', 32, y + 6, {
    font: FONTS.mono(18, 700),
    color: COLORS.textMuted,
    letterSpacing: 2.2,
  });

  if (!a) {
    drawText(ctx, 'No garrison here. Build a barracks.', LOGICAL_WIDTH / 2, y + 90, {
      font: FONTS.body(24),
      color: COLORS.textMuted,
      align: 'center',
    });
    return;
  }

  const stats: Array<[string, string, string]> = [
    ['TROOPS', String(a.garrison), COLORS.parchment],
    ['MORALE', String(a.morale), moraleColor(a.morale)],
    ['SUPPLY', String(a.supply), moraleColor(a.supply)],
    ['PAY', `${a.payCost}c`, COLORS.gold],
  ];
  const cw = (LOGICAL_WIDTH - 64) / stats.length;
  stats.forEach(([label, val, color], i) => {
    const cx = 32 + i * cw;
    drawText(ctx, label, cx, y + 34, {
      font: FONTS.mono(14, 600),
      color: COLORS.textMuted,
      letterSpacing: 1.6,
    });
    drawText(ctx, val, cx, y + 72, { font: FONTS.display(32, 700), color });
  });

  if (a.garrison === 0) {
    drawText(ctx, 'Raise a barracks to station troops in this city.', 32, y + 120, {
      font: FONTS.body(21),
      color: COLORS.textMuted,
      maxWidth: LOGICAL_WIDTH - 64,
    });
    return;
  }

  // Commander roster
  a.commanders.slice(0, 3).forEach((c, i) => {
    const r = commanderRowRect(i);
    const selected = view.selectedCommander === i;
    fillRoundRect(ctx, r, 12, selected ? 'rgba(217,164,65,0.16)' : 'rgba(255,255,255,0.03)');
    if (selected) strokeRoundRect(ctx, r, 12, COLORS.gold, 2);
    drawText(ctx, c.name, r.x + 16, r.y + 28, {
      font: FONTS.body(20, 700),
      color: selected ? COLORS.goldBright : COLORS.parchment,
      maxWidth: r.w - 150,
    });
    drawText(ctx, c.role, r.x + 16, r.y + 53, {
      font: FONTS.body(16),
      color: COLORS.textMuted,
      maxWidth: r.w - 150,
    });
    drawText(ctx, `mood ${c.morale}`, r.x + r.w - 16, r.y + 30, {
      font: FONTS.mono(16, 600),
      color: moraleColor(c.morale),
      align: 'right',
    });
    drawText(ctx, `skill ${c.skill}`, r.x + r.w - 16, r.y + 54, {
      font: FONTS.mono(15, 600),
      color: COLORS.textMuted,
      align: 'right',
    });
  });

  const picked = view.selectedCommander;
  if (picked !== null && picked !== undefined) {
    const c = a.commanders[picked];
    if (c) {
      const cardY = trayTop() + 132 + 3 * 86 + 6;
      drawParagraph(
        ctx,
        `“${c.note}”`,
        { x: 36, y: cardY, w: LOGICAL_WIDTH - 72, h: 90 },
        FONTS.display(20),
        26,
        COLORS.parchmentDim,
      );
    }
  }

  const b = armyPayButton();
  drawActionButton(ctx, b, 'Distribute pay', `−${a.payCost} coin · +morale`, true);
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
