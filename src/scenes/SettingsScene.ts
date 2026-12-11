/**
 * Settings: forty options in six categories, on one scrollable sheet.
 *
 * The tabs are categories, not pages: switching one keeps the sheet's place in
 * the list, and a dependent option dims when its parent is off (music volume
 * with music off, autosave interval with autosave off).
 */

import type { PointerEventLike, Scene, SceneHost } from '../core/router';
import { COLORS, FONTS, LOGICAL_HEIGHT, LOGICAL_WIDTH, TOP_SAFE_PX, type Rect } from '../core/theme';
import type { GameData } from '../data/schemas';
import {
  CATEGORY_LABELS,
  CATEGORY_ORDER,
  SETTINGS,
  countByCategory,
  defaults,
  labelFor,
  loadSettings,
  nextValue,
  optionsFor,
  saveSettings,
  specById,
  type Category,
  type SettingSpec,
  type SettingsValues,
} from '../game/settings';
import { clearSave, saveLocation } from '../game/save';
import { clearStory } from '../game/storySaves';
import { drawAtlasBackdrop } from '../ui/backdrop';
import { audio } from '../audio/engine';
import { easeOutCubic } from '../ui/ease';
import { rubberBand, stepScroll } from '../ui/scroll';
import { drawSoftCard, drawText, fillRoundRect, rectContains, strokeRoundRect, wrapText } from '../ui/draw';

export interface SettingsParams {
  onBack(): void;
  onChanged?(values: SettingsValues): void;
}

const GUTTER = 40;
const CARD_W = LOGICAL_WIDTH - GUTTER * 2;
const ROW_H = 128;

export class SettingsScene implements Scene {
  readonly name = 'SettingsScene';

  private data: GameData;
  private params: SettingsParams | null = null;
  private values: SettingsValues = defaults();
  private category: Category = 'audio';
  private scroll = 0;
  private velocity = 0;
  private maxScroll = 0;
  private dragFrom = 0;
  private dragStart = 0;
  private dragging = false;
  private pressed: string | null = null;
  /** Row id -> ms, for the warm edge that lingers after a tap. */
  private flashAt = new Map<string, number>();
  /** Category switch clock, so new rows slide in instead of snapping. */
  private tabChangedAt = -1000;
  private now = 0;
  private toast = '';
  private toastUntil = 0;
  private backRect: Rect = { x: 0, y: 0, w: 0, h: 0 };
  private tabRects: Array<{ category: Category; rect: Rect }> = [];
  private rows: Array<{ spec: SettingSpec; rect: Rect }> = [];
  private listTop = 0;
  private listBottom = 0;
  private lastLayoutFor = 0;
  private confirmClear = 0;

  constructor(_host: SceneHost, data: GameData) {
    this.data = data;
  }

  enter(params?: unknown): void {
    this.params = (params as SettingsParams) ?? null;
    this.values = loadSettings();
    this.category = 'audio';
    this.scroll = 0;
    this.velocity = 0;
    this.pressed = null;
    this.toast = '';
    this.confirmClear = 0;
    this.layout();
    if (typeof window !== 'undefined') window.addEventListener('wheel', this.onWheel, { passive: false });
  }

  exit(): void {
    if (typeof window !== 'undefined') window.removeEventListener('wheel', this.onWheel);
  }

  reflow(): void {
    this.layout();
  }

  private layout(): void {
    this.lastLayoutFor = LOGICAL_HEIGHT;
    const top = Math.round(Math.max(28, TOP_SAFE_PX * 0.36));
    this.backRect = { x: GUTTER, y: top, w: 96, h: 96 };
    const tabTop = top + 236;
    const gap = 10;
    const tabW = (CARD_W - gap * 2) / 3;
    this.tabRects = CATEGORY_ORDER.map((category, i) => ({
      category,
      rect: {
        x: GUTTER + (i % 3) * (tabW + gap),
        y: tabTop + Math.floor(i / 3) * 74,
        w: tabW,
        h: 64,
      },
    }));
    this.listTop = tabTop + 74 * 2 + 12;
    this.listBottom = LOGICAL_HEIGHT - 40;
    this.buildRows();
  }

  private buildRows(): void {
    const specs = optionsFor(this.category);
    this.rows = specs.map((spec, i) => ({
      spec,
      rect: { x: GUTTER, y: this.listTop + i * (ROW_H + 12) - this.scroll, w: CARD_W, h: ROW_H },
    }));
    const content = specs.length * (ROW_H + 12);
    this.maxScroll = Math.max(0, content - (this.listBottom - this.listTop) + 8);
    this.scroll = Math.max(0, Math.min(this.maxScroll, this.scroll));
  }

  private onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    this.scroll = Math.max(0, Math.min(this.maxScroll, this.scroll + e.deltaY * 1.3));
    this.buildRows();
  };

  update(dtMs: number): void {
    this.now += dtMs;
    if (this.lastLayoutFor !== LOGICAL_HEIGHT) this.layout();
    if (this.toast && this.now > this.toastUntil) this.toast = '';
    if (this.confirmClear && this.now > this.confirmClear) this.confirmClear = 0;
    if (!this.dragging) {
      const before = this.scroll;
      const next = stepScroll({ scroll: this.scroll, velocity: this.velocity }, this.maxScroll, dtMs);
      this.scroll = next.scroll;
      this.velocity = next.velocity;
      if (this.scroll !== before) this.buildRows();
    }
  }

  onBack(): boolean {
    this.params?.onBack();
    return true;
  }

  onPointer(ev: PointerEventLike): void {
    if (ev.type === 'down') {
      if (rectContains(this.backRect, ev.x, ev.y)) {
        this.pressed = 'back';
        return;
      }
      const tab = this.tabRects.find((t) => rectContains(t.rect, ev.x, ev.y));
      if (tab) {
        this.pressed = `tab:${tab.category}`;
        return;
      }
      const row = this.rows.find((r) => rectContains(r.rect, ev.x, ev.y));
      if (row) {
        this.pressed = `row:${row.spec.id}`;
        // Sliders track the finger straight away.
        if (row.spec.type === 'slider') this.setSlider(row.spec, ev.x, row.rect);
        return;
      }
      this.dragging = true;
      this.dragFrom = ev.y;
      this.dragStart = this.scroll;
      return;
    }
    if (ev.type === 'move') {
      if (this.dragging) {
        const dy = ev.y - this.dragFrom;
        const raw = this.dragStart - dy;
        this.scroll = rubberBand(raw, this.maxScroll);
        this.buildRows();
        return;
      }
      const row = this.rows.find((r) => rectContains(r.rect, ev.x, ev.y));
      if (row?.spec.type === 'slider' && this.pressed === `row:${row.spec.id}`) {
        this.setSlider(row.spec, ev.x, row.rect);
      }
      return;
    }
    if (ev.type !== 'up') {
      this.dragging = false;
      return;
    }
    this.dragging = false;
    const was = this.pressed;
    this.pressed = null;
    if (was === 'back' && rectContains(this.backRect, ev.x, ev.y)) {
      this.params?.onBack();
      return;
    }
    if (was?.startsWith('tab:')) {
      const category = was.slice(4) as Category;
      if (category !== this.category) {
        this.category = category;
        this.scroll = 0;
        this.velocity = 0;
        this.tabChangedAt = this.now;
        this.buildRows();
      }
      return;
    }
    if (!was?.startsWith('row:')) return;
    const row = this.rows.find((r) => `row:${r.spec.id}` === was);
    if (!row || !rectContains(row.rect, ev.x, ev.y)) return;
    this.activate(row.spec, row.rect);
  }

  private setSlider(spec: SettingSpec, x: number, rect: Rect): void {
    const trackX = rect.x + 300;
    const trackW = rect.w - 300 - 30;
    const frac = Math.max(0, Math.min(1, (x - trackX) / trackW));
    const min = spec.min ?? 0;
    const max = spec.max ?? 100;
    const step = spec.step ?? 5;
    const raw = min + frac * (max - min);
    this.values[spec.id] = Math.max(min, Math.min(max, Math.round(raw / step) * step));
    this.commit();
  }

  private activate(spec: SettingSpec, rect: Rect): void {
    if (spec.needs && this.values[spec.needs] === false && spec.type !== 'action') {
      this.flash(`${specById(spec.needs)?.label ?? 'That option'} is off`);
      return;
    }
    if (spec.type === 'action') {
      void this.runAction(spec, rect);
      return;
    }
    this.values[spec.id] = nextValue(spec, this.values[spec.id] ?? spec.default);
    this.flashAt.set(spec.id, this.now);
    this.commit();
  }

  private commit(): void {
    saveSettings(this.values);
    // Audible immediately: dragging Music volume changes the room you are in.
    audio.applySettings(this.values);
    this.params?.onChanged?.(this.values);
  }

  private async runAction(spec: SettingSpec, rect: Rect): Promise<void> {
    if (spec.id === 'resetSettings') {
      this.values = defaults();
      this.commit();
      this.flash('All forty options restored');
      return;
    }
    if (spec.id === 'saveLocation') {
      const location = await saveLocation();
      this.flash(location ? location.path : 'Saves live in this browser’s local storage');
      return;
    }
    if (spec.id === 'clearAll') {
      if (!this.confirmClear) {
        this.confirmClear = this.now + 4000;
        this.flash('Tap again within four seconds to delete every save');
        return;
      }
      this.confirmClear = 0;
      await clearSave('free');
      await clearSave('story');
      for (let slot = 0; slot <= 15; slot++) await clearStory(slot);
      this.flash('Every save slot is now empty');
      return;
    }
    void rect;
  }

  private flash(message: string): void {
    this.toast = message;
    this.toastUntil = this.now + 2600;
  }

  // ------------------------------------------------------------------ render

  render(ctx: CanvasRenderingContext2D): void {
    drawAtlasBackdrop(ctx, this.data.world, LOGICAL_WIDTH, LOGICAL_HEIGHT);
    const ground = ctx.createLinearGradient(0, 0, 0, LOGICAL_HEIGHT);
    ground.addColorStop(0, 'rgba(18,30,58,0.97)');
    ground.addColorStop(0.5, 'rgba(10,17,40,0.985)');
    ground.addColorStop(1, 'rgba(6,11,26,1)');
    ctx.fillStyle = ground;
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    this.drawHeader(ctx);
    this.drawTabs(ctx);

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, this.listTop - 6, LOGICAL_WIDTH, this.listBottom - this.listTop + 6);
    ctx.clip();
    for (const row of this.rows) {
      if (row.rect.y > this.listBottom + 10 || row.rect.y + row.rect.h < this.listTop - 40) continue;
      this.drawRow(ctx, row.spec, row.rect);
    }
    ctx.restore();

    if (this.toast) {
      const w = Math.min(LOGICAL_WIDTH - 80, Math.max(460, this.toast.length * 17));
      const r = { x: (LOGICAL_WIDTH - w) / 2, y: LOGICAL_HEIGHT - 196, w, h: 76 };
      fillRoundRect(ctx, r, 18, 'rgba(212,175,55,0.96)');
      drawText(ctx, this.toast, LOGICAL_WIDTH / 2, r.y + 47, {
        font: FONTS.body(18, 700),
        color: COLORS.ink,
        align: 'center',
        maxWidth: r.w - 28,
      });
    }
  }

  private drawHeader(ctx: CanvasRenderingContext2D): void {
    const r = this.backRect;
    const down = this.pressed === 'back';
    fillRoundRect(ctx, { ...r, y: r.y + (down ? 3 : 0) }, 48, 'rgba(18,30,58,0.72)');
    strokeRoundRect(ctx, { ...r, y: r.y + (down ? 3 : 0) }, 48, COLORS.glassEdge, 1.4);
    ctx.save();
    ctx.strokeStyle = COLORS.gold;
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const cx = r.x + r.w / 2;
    const cy = r.y + r.h / 2 + (down ? 3 : 0);
    ctx.beginPath();
    ctx.moveTo(cx + 10, cy - 18);
    ctx.lineTo(cx - 10, cy);
    ctx.lineTo(cx + 10, cy + 18);
    ctx.stroke();
    ctx.restore();

    drawText(ctx, 'THE LEDGER, ADJUSTED', GUTTER, r.y + 30, {
      font: FONTS.body(14, 700),
      color: COLORS.gold,
      letterSpacing: 2.4,
    });
    drawText(ctx, 'Settings', GUTTER, r.y + 84, {
      font: FONTS.display(50, 700),
      color: COLORS.parchment,
    });
    drawText(ctx, `${SETTINGS.length} options · saved on this device`, GUTTER, r.y + 132, {
      font: FONTS.body(19, 400),
      color: 'rgba(159,174,199,0.9)',
    });
  }

  private drawTabs(ctx: CanvasRenderingContext2D): void {
    const counts = countByCategory();
    for (const { category, rect } of this.tabRects) {
      const active = this.category === category;
      const down = this.pressed === `tab:${category}`;
      fillRoundRect(
        ctx,
        { ...rect, y: rect.y + (down ? 2 : 0) },
        16,
        active ? 'rgba(212,175,55,0.14)' : 'rgba(22,32,54,0.72)',
      );
      strokeRoundRect(
        ctx,
        { ...rect, y: rect.y + (down ? 2 : 0) },
        16,
        active ? 'rgba(212,175,55,0.75)' : 'rgba(120,138,170,0.18)',
        active ? 1.8 : 1,
      );
      drawText(ctx, CATEGORY_LABELS[category], rect.x + rect.w / 2, rect.y + 27, {
        font: FONTS.body(17, 700),
        color: active ? COLORS.goldBright : 'rgba(200,208,222,0.85)',
        align: 'center',
        maxWidth: rect.w - 16,
      });
      drawText(ctx, `${counts[category]} OPTIONS`, rect.x + rect.w / 2, rect.y + 49, {
        font: FONTS.body(11, 600),
        color: active ? 'rgba(232,226,212,0.8)' : 'rgba(143,160,190,0.5)',
        align: 'center',
        letterSpacing: 1,
      });
    }
  }

  private drawRow(ctx: CanvasRenderingContext2D, spec: SettingSpec, rect: Rect): void {
    const disabled = Boolean(spec.needs) && this.values[spec.needs!] === false;
    const held = this.pressed === `row:${spec.id}`;
    const flash = this.flashAt.get(spec.id);
    const glow = flash === undefined ? 0 : Math.max(0, 1 - (this.now - flash) / 620);
    // Rows belonging to a category that was just opened slide in by a few
    // pixels and fade up: the list assembles rather than teleporting.
    const since = Math.max(0, Math.min(1, (this.now - this.tabChangedAt) / 260));
    const ease = easeOutCubic(since);
    const r: Rect = { ...rect, y: rect.y + (1 - ease) * 16 + (held ? 2 : 0) };
    ctx.save();
    ctx.globalAlpha = disabled ? 0.8 : 0.35 + 0.65 * ease;
    drawSoftCard(ctx, r, { active: held || glow > 0.05, dim: disabled, emphasis: Math.max(glow, held ? 0.9 : 0) });

    drawText(ctx, spec.label, r.x + 24, r.y + 38, {
      font: FONTS.body(21, 700),
      color: disabled ? 'rgba(180,190,208,0.4)' : COLORS.parchment,
      maxWidth: r.w - 240,
    });
    const lines = wrapText(ctx, spec.help, r.w - 260, FONTS.body(16, 400)).slice(0, 2);
    lines.forEach((line, i) => {
      drawText(ctx, line, r.x + 24, r.y + 66 + i * 21, {
        font: FONTS.body(16, 400),
        color: disabled ? 'rgba(143,160,190,0.35)' : 'rgba(159,174,199,0.88)',
      });
    });

    const value = this.values[spec.id] ?? spec.default;
    if (spec.type === 'toggle') {
      this.drawSwitch(ctx, { x: r.x + r.w - 130, y: r.y + 40, w: 106, h: 52 }, value === true, disabled);
    } else if (spec.type === 'slider') {
      const track = { x: r.x + 300, y: r.y + 88, w: r.w - 330, h: 10 };
      fillRoundRect(ctx, track, 5, 'rgba(143,160,190,0.18)');
      const frac = ((value as number) - (spec.min ?? 0)) / ((spec.max ?? 100) - (spec.min ?? 0) || 1);
      fillRoundRect(ctx, { ...track, w: track.w * frac }, 5, COLORS.gold);
      const knobX = track.x + track.w * frac;
      ctx.beginPath();
      ctx.arc(knobX, track.y + 5, 13, 0, Math.PI * 2);
      ctx.fillStyle = disabled ? 'rgba(143,160,190,0.5)' : COLORS.goldBright;
      ctx.fill();
      drawText(ctx, labelFor(spec, value), track.x + track.w, r.y + 52, {
        font: FONTS.body(18, 700),
        color: disabled ? 'rgba(143,160,190,0.4)' : COLORS.goldBright,
        align: 'right',
      });
    } else if (spec.type === 'choice') {
      this.drawChip(ctx, { x: r.x + r.w - 260, y: r.y + 44, w: 236, h: 52 }, labelFor(spec, value), disabled);
    } else {
      this.drawChip(ctx, { x: r.x + r.w - 260, y: r.y + 44, w: 236, h: 52 }, labelFor(spec, value), false, true);
      if (spec.id === 'clearAll' && this.confirmClear) {
        drawText(ctx, 'TAP AGAIN TO CONFIRM', r.x + 24, r.y + 112, {
          font: FONTS.body(13, 700),
          color: '#D9A096',
          letterSpacing: 1.4,
        });
      }
    }
    ctx.restore();
  }

  private drawSwitch(ctx: CanvasRenderingContext2D, r: Rect, on: boolean, disabled: boolean): void {
    fillRoundRect(
      ctx,
      r,
      26,
      on ? (disabled ? 'rgba(212,175,55,0.28)' : 'rgba(212,175,55,0.85)') : 'rgba(12,20,38,0.9)',
    );
    strokeRoundRect(ctx, r, 26, on ? 'rgba(212,175,55,0.6)' : 'rgba(120,138,170,0.24)', 1.2);
    const knobX = on ? r.x + r.w - 27 : r.x + 27;
    ctx.beginPath();
    ctx.arc(knobX, r.y + r.h / 2, 19, 0, Math.PI * 2);
    ctx.fillStyle = on ? '#0A1128' : 'rgba(180,192,212,0.5)';
    ctx.fill();
  }

  private drawChip(
    ctx: CanvasRenderingContext2D,
    r: Rect,
    label: string,
    disabled: boolean,
    gold = false,
  ): void {
    const pressed = this.pressed === 'row' ? false : false;
    void pressed;
    fillRoundRect(ctx, r, 14, gold ? 'rgba(212,175,55,0.12)' : 'rgba(14,23,44,0.9)');
    strokeRoundRect(ctx, r, 14, gold ? 'rgba(212,175,55,0.45)' : 'rgba(120,138,170,0.22)', 1.2);
    drawText(ctx, label, r.x + r.w / 2, r.y + 34, {
      font: FONTS.body(17, 700),
      color: disabled ? 'rgba(143,160,190,0.4)' : gold ? COLORS.goldBright : 'rgba(232,226,212,0.92)',
      align: 'center',
      maxWidth: r.w - 20,
    });
  }

}
