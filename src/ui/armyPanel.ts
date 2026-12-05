/**
 * Army panel: opens from a region with the player's stack or from the map
 * tray. Three panes share the bottom sheet area:
 *
 *   MENU    raise new units, select a stack to inspect
 *   STACK   unit list, split/merge/move controls
 *
 * The battle result report is a separate screen (BattleScene).
 */

import { COLORS, FONTS, LOGICAL_HEIGHT, LOGICAL_WIDTH } from '../core/theme';
import { drawText, fillRoundRect, rectContains, strokeRoundRect } from '../ui/draw';
import type { GameState, Stack } from '../game/state';
import { totalUnits } from '../game/state';
import type { RulesData } from '../game/rules';
import { unitAvailable, unitCost, canAfford } from '../game/rules';

export const ARMY_SHEET_H = 760;

export interface ArmyActions {
  onRaise(regionId: string, unitId: string, count: number): void;
  onMove(stackId: string): void;
  onSplit(stackId: string): void;
  onMerge(stackId: string, otherId: string): void;
  onDeclareWar(civId: string): void;
  onMakePeace(civId: string): void;
  onClose(): void;
}

export class ArmyPanel {
  open = false;
  private anim = 0;
  private regionId: string | null = null;
  private stackId: string | null = null;
  private state: GameState | null = null;
  private data: RulesData | null = null;
  private actions: ArmyActions | null = null;
  private raiseCount = 1;
  private unitRects: Array<{ id: string; rect: { x: number; y: number; w: number; h: number } }> = [];
  private raiseRects: Array<{ x: number; y: number; w: number; h: number }> = [];
  private closeRect = { x: 0, y: 0, w: 0, h: 0 };
  private actionRects: Array<{ id: string; rect: { x: number; y: number; w: number; h: number } }> = [];
  private civRects: Array<{ id: string; rect: { x: number; y: number; w: number; h: number } }> = [];
  private mode: 'stack' | 'raise' = 'stack';
  onMoveRequest: ((stackId: string) => void) | null = null;

  get rect() {
    return { x: 0, y: LOGICAL_HEIGHT - ARMY_SHEET_H, w: LOGICAL_WIDTH, h: ARMY_SHEET_H };
  }

  show(
    regionId: string,
    state: GameState,
    data: RulesData,
    actions: ArmyActions,
    stackId: string | null = null,
  ): void {
    this.regionId = regionId;
    this.stackId = stackId;
    this.state = state;
    this.data = data;
    this.actions = actions;
    this.mode = stackId ? 'stack' : 'raise';
    this.raiseCount = 1;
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

  update(dtMs: number): void {
    const target = this.open ? 1 : 0;
    const step = dtMs / 150;
    this.anim = target > this.anim ? Math.min(1, this.anim + step) : Math.max(0, this.anim - step);
  }

  private selectedStack(): Stack | null {
    if (!this.state) return null;
    return this.state.stacks.find((s) => s.id === this.stackId) ?? null;
  }

  layout(): void {
    const top = LOGICAL_HEIGHT - ARMY_SHEET_H;
    this.closeRect = { x: LOGICAL_WIDTH - 96, y: top + 22, w: 68, h: 68 };
    this.unitRects = [];
    this.actionRects = [];
    this.civRects = [];
    if (!this.state || !this.data || !this.regionId) return;

    if (this.mode === 'raise') {
      const units = this.data.eras.eras.find((e) => e.id === this.state!.eraId)?.units ?? [];
      units.forEach((uid, i) => {
        this.unitRects.push({
          id: uid,
          rect: { x: 32 + (i % 2) * 512, y: top + 150 + Math.floor(i / 2) * 84, w: 496, h: 72 },
        });
      });
      this.raiseRects = [
        { x: 32, y: top + ARMY_SHEET_H - 132, w: 190, h: 88 },
        { x: LOGICAL_WIDTH - 222, y: top + ARMY_SHEET_H - 132, w: 190, h: 88 },
      ];
      return;
    }

    const stack = this.selectedStack();
    if (!stack) return;
    let y = top + 154;
    for (const [uid, count] of Object.entries(stack.units)) {
      if (count <= 0) continue;
      this.unitRects.push({ id: uid, rect: { x: 32, y, w: LOGICAL_WIDTH - 64, h: 58 } });
      y += 64;
    }
    const actions: Array<[string, string]> = [['split', 'SPLIT OFF 1'], ['merge', 'MERGE'], ['move', 'MOVE'], ['raise', 'RAISE']];
    actions.forEach(([id], i) => {
      this.actionRects.push({
        id,
        rect: { x: 32 + i * 256, y: top + ARMY_SHEET_H - 120, w: 244, h: 76 },
      });
    });

    // Diplomacy rows for civs at war / adjacent
    const neighbourOwners = new Set<string>();
    for (const n of this.data.adjacency.adjacency[this.regionId] ?? []) {
      const o = this.state.regions[n]?.owner;
      if (o && o !== this.state.player.civId) neighbourOwners.add(o);
    }
    let cy = top + 380;
    for (const civ of this.data.civs.civs) {
      if (!this.state.activeCivs.includes(civ.id)) continue;
      if (!neighbourOwners.has(civ.id) && this.state.diplomacy[civ.id] !== 'war') continue;
      this.civRects.push({ id: civ.id, rect: { x: 32, y: cy, w: LOGICAL_WIDTH - 64, h: 62 } });
      cy += 68;
    }
  }

  handlePointer(type: 'down' | 'up', x: number, y: number): boolean {
    if (!this.open || this.anim < 0.5) return false;
    if (type === 'down') return true;
    this.layout();
    if (rectContains(this.closeRect, x, y)) {
      this.actions?.onClose();
      return true;
    }
    if (this.mode === 'raise') {
      const unit = this.unitRects.find((u) => rectContains(u.rect, x, y));
      if (unit) {
        this.actions?.onRaise(this.regionId!, unit.id, this.raiseCount);
        return true;
      }
      if (this.raiseRects[0] && rectContains(this.raiseRects[0], x, y)) {
        this.raiseCount = Math.max(1, this.raiseCount - 1);
        return true;
      }
      if (this.raiseRects[1] && rectContains(this.raiseRects[1], x, y)) {
        this.raiseCount = Math.min(10, this.raiseCount + 1);
        return true;
      }
      return true;
    }

    const action = this.actionRects.find((a) => rectContains(a.rect, x, y));
    if (action && this.stackId) {
      if (action.id === 'split') this.actions?.onSplit(this.stackId);
      else if (action.id === 'merge') {
        const others = this.state!.stacks.filter(
          (s) => s.id !== this.stackId && s.owner === this.state!.player.civId && s.regionId === this.regionId,
        );
        if (others[0]) this.actions?.onMerge(this.stackId, others[0].id);
      } else if (action.id === 'move') this.actions?.onMove(this.stackId);
      else if (action.id === 'raise') {
        this.mode = 'raise';
      }
      return true;
    }
    const civ = this.civRects.find((c) => rectContains(c.rect, x, y));
    if (civ) {
      if (this.state!.diplomacy[civ.id] === 'war') this.actions?.onMakePeace(civ.id);
      else this.actions?.onDeclareWar(civ.id);
      return true;
    }
    return true;
  }

  render(ctx: CanvasRenderingContext2D): void {
    if (this.anim <= 0.01 || !this.state || !this.regionId) return;
    this.layout();
    const ease = 1 - Math.pow(1 - this.anim, 3);
    const top = LOGICAL_HEIGHT - ARMY_SHEET_H;
    const offset = (1 - ease) * ARMY_SHEET_H;

    ctx.save();
    ctx.globalAlpha = 0.55 * ease;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, LOGICAL_WIDTH, top);
    ctx.restore();

    ctx.save();
    ctx.translate(0, offset);
    fillRoundRect(ctx, { x: 0, y: top, w: LOGICAL_WIDTH, h: ARMY_SHEET_H + 40 }, 30, COLORS.panel);
    fillRoundRect(ctx, { x: LOGICAL_WIDTH / 2 - 44, y: top + 12, w: 88, h: 7 }, 4, COLORS.hairline);

    const seat = this.data!.world.regions.find((r) => r.id === this.regionId);
    drawText(ctx, `${seat?.name.toUpperCase() ?? this.regionId} · ARMIES`, 32, top + 56, {
      font: FONTS.mono(19, 600),
      color: COLORS.textMuted,
      letterSpacing: 3,
    });

    fillRoundRect(ctx, this.closeRect, 18, COLORS.panelRaised);
    drawText(ctx, '✕', this.closeRect.x + 34, this.closeRect.y + 36, {
      font: FONTS.body(30),
      color: COLORS.textMuted,
      align: 'center',
      baseline: 'middle',
    });

    if (this.mode === 'raise') {
      this.drawRaise(ctx, top + (offset === 0 ? 0 : 0));
    } else {
      this.drawStack(ctx, top);
    }
    ctx.restore();
  }

  private drawRaise(ctx: CanvasRenderingContext2D, top: number): void {
    const stack = this.state!.stacks.find(
      (s) => s.owner === this.state!.player.civId && s.regionId === this.regionId,
    );
    drawText(ctx, `IN CAMP: ${stack ? totalUnits(stack) : 0} UNITS · RAISE ${this.raiseCount}`, 32, top + 104, {
      font: FONTS.body(24, 600),
      color: COLORS.text,
    });
    drawText(ctx, 'Costs manpower + coin. Requires a Barracks in any city.', 32, top + 132, {
      font: FONTS.body(19),
      color: COLORS.textMuted,
    });

    this.unitRects.forEach(({ id, rect }) => {
      const unit = this.data!.units.units.find((u) => u.id === id)!;
      const cost = unitCost(this.data!, id);
      const available = unitAvailable(this.state!, this.data!, id);
      const total = { food: 0, coin: cost.coin * this.raiseCount, manpower: cost.manpower * this.raiseCount, influence: 0 };
      const affordable = canAfford(this.state!.resources, total);
      const enabled = available && affordable;
      fillRoundRect(ctx, rect, 12, enabled ? COLORS.panelRaised : 'rgba(20,16,13,0.6)');
      strokeRoundRect(ctx, rect, 12, enabled ? COLORS.hairline : 'rgba(58,43,31,0.4)', 1);
      drawText(ctx, unit.name, rect.x + 16, rect.y + 30, {
        font: FONTS.body(22, 600),
        color: enabled ? COLORS.text : COLORS.textMuted,
      });
      drawText(ctx, `STR ${unit.strength} · MOR ${unit.morale}`, rect.x + 16, rect.y + 56, {
        font: FONTS.mono(16),
        color: COLORS.textMuted,
      });
      drawText(ctx, available ? `${total.coin}c ${total.manpower}m` : 'Locked', rect.x + rect.w - 16, rect.y + 40, {
        font: FONTS.mono(18, 600),
        color: available ? (affordable ? COLORS.gold : COLORS.danger) : COLORS.textMuted,
        align: 'right',
      });
    });

    const [minus, plus] = this.raiseRects;
    if (minus) {
      fillRoundRect(ctx, minus, 14, COLORS.panelRaised);
      drawText(ctx, '−', minus.x + minus.w / 2, minus.y + minus.h / 2 + 4, {
        font: FONTS.display(44, 700), color: COLORS.text, align: 'center', baseline: 'middle',
      });
    }
    if (plus) {
      fillRoundRect(ctx, plus, 14, COLORS.panelRaised);
      drawText(ctx, '+', plus.x + plus.w / 2, plus.y + plus.h / 2 + 4, {
        font: FONTS.display(44, 700), color: COLORS.text, align: 'center', baseline: 'middle',
      });
    }
    drawText(ctx, String(this.raiseCount), LOGICAL_WIDTH / 2, (minus?.y ?? top) + 58, {
      font: FONTS.display(56, 700), color: COLORS.parchment, align: 'center',
    });
    drawText(ctx, 'TAP A UNIT TO RAISE', LOGICAL_WIDTH / 2, (minus?.y ?? top) - 22, {
      font: FONTS.mono(17, 600), color: COLORS.gold, align: 'center', letterSpacing: 2,
    });
  }

  private drawStack(ctx: CanvasRenderingContext2D, top: number): void {
    const stack = this.selectedStack();
    if (!stack) return;
    drawText(ctx, `MORALE ${stack.morale}  ·  ${totalUnits(stack)} UNITS`, 32, top + 104, {
      font: FONTS.body(26, 600),
      color: COLORS.text,
    });
    this.unitRects.forEach(({ id, rect }) => {
      const unit = this.data!.units.units.find((u) => u.id === id);
      const count = stack.units[id] ?? 0;
      fillRoundRect(ctx, rect, 10, COLORS.panelRaised);
      drawText(ctx, unit?.name ?? id, rect.x + 14, rect.y + 36, {
        font: FONTS.body(22, 600), color: COLORS.text,
      });
      drawText(ctx, `×${count}`, rect.x + rect.w - 14, rect.y + 36, {
        font: FONTS.display(26, 700), color: COLORS.gold, align: 'right',
      });
    });

    for (const action of this.actionRects) {
      fillRoundRect(ctx, action.rect, 12, COLORS.panelRaised);
      strokeRoundRect(ctx, action.rect, 12, COLORS.gold, 1);
      drawText(ctx, action.id.toUpperCase(), action.rect.x + action.rect.w / 2, action.rect.y + 46, {
        font: FONTS.body(20, 700), color: COLORS.gold, align: 'center', letterSpacing: 1,
      });
    }

    drawText(ctx, 'DIPLOMACY', 32, top + 356, {
      font: FONTS.mono(17, 600), color: COLORS.textMuted, letterSpacing: 2,
    });
    if (this.civRects.length === 0) {
      drawText(ctx, 'No neighbouring rivals.', 32, top + 392, {
        font: FONTS.body(21), color: COLORS.textMuted,
      });
    }
    this.civRects.forEach(({ id, rect }) => {
      const civ = this.data!.civs.civs.find((c) => c.id === id)!;
      const atWar = this.state!.diplomacy[id] === 'war';
      fillRoundRect(ctx, rect, 12, atWar ? 'rgba(166,41,58,0.18)' : COLORS.panelRaised);
      drawText(ctx, civ.name, rect.x + 16, rect.y + 38, {
        font: FONTS.body(22, 600), color: COLORS.text,
      });
      drawText(ctx, atWar ? 'AT WAR · TAP FOR PEACE' : 'AT PEACE · TAP TO DECLARE', rect.x + rect.w - 16, rect.y + 38, {
        font: FONTS.mono(16, 600),
        color: atWar ? COLORS.danger : COLORS.textMuted,
        align: 'right',
      });
    });
  }
}
