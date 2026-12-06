/**
 * Pause menu, opened from the map's top-left chip.
 *
 * This is the only modal that can stop the clock, so it always freezes the
 * sim while it is open and re-focuses the clock on close. Save writes the same
 * autosave slot the map already uses, so "Save" and "Continue" always agree.
 */

import { COLORS, FONTS, LOGICAL_HEIGHT, LOGICAL_WIDTH } from '../core/theme';
import { drawText, fillRoundRect, rectContains, strokeRoundRect } from '../ui/draw';
import type { Rect } from '../core/theme';
import type { GameState } from '../game/state';
import { format } from '../core/histDate';

export interface PauseMenuActions {
  onSave(): void;
  onQuit(): void;
  onClose(): void;
  onToggleSetting(key: 'labels' | 'hints', value: boolean): void;
}

export interface PauseMenuSettings {
  labels: boolean;
  hints: boolean;
}

interface MenuItem {
  id: 'save' | 'settings' | 'quit' | 'close';
  label: string;
  hint: string;
}

const ITEMS: MenuItem[] = [
  { id: 'save', label: 'SAVE GAME', hint: 'Write to the campaign slot' },
  { id: 'settings', label: 'SETTINGS', hint: 'Map labels and hints' },
  { id: 'quit', label: 'RETURN TO MAIN MENU', hint: 'Progress is kept if saved' },
  { id: 'close', label: 'RESUME', hint: 'Unpause and back to the map' },
];

export class PauseMenu {
  private open = false;
  private pressed: string | null = null;
  private showSettings = false;
  private actions: PauseMenuActions | null = null;
  private status = '';
  private statusTimer = 0;
  private settings: PauseMenuSettings = { labels: true, hints: true };
  private toggleRects: Record<'labels' | 'hints', Rect> = {
    labels: { x: 0, y: 0, w: 0, h: 0 },
    hints: { x: 0, y: 0, w: 0, h: 0 },
  };

  show(state: GameState, actions: PauseMenuActions, settings: PauseMenuSettings): void {
    this.open = true;
    this.showSettings = false;
    this.actions = actions;
    this.settings = settings;
    this.pressed = null;
    this.status = '';
    void state;
  }

  hide(): void {
    this.open = false;
  }

  get isOpen(): boolean {
    return this.open;
  }

  get currentSettings(): PauseMenuSettings {
    return this.settings;
  }

  flash(text: string): void {
    this.status = text;
    this.statusTimer = 1800;
  }

  update(dtMs: number): void {
    if (this.statusTimer > 0) {
      this.statusTimer -= dtMs;
      if (this.statusTimer <= 0) this.status = '';
    }
  }

  private panel(): Rect {
    const w = LOGICAL_WIDTH - 120;
    const h = 760;
    return { x: 60, y: (LOGICAL_HEIGHT - h) / 2, w, h };
  }

  private itemRect(i: number): Rect {
    const p = this.panel();
    return { x: p.x + 36, y: p.y + 186 + i * 118, w: p.w - 72, h: 100 };
  }

  /** Returns true when the pointer was consumed. */
  handlePointer(type: 'down' | 'up', x: number, y: number, state: GameState): boolean {
    if (!this.open) return false;
    if (type === 'down') {
      this.pressed = null;
      if (this.showSettings) {
        if (rectContains(this.toggleRects.labels, x, y)) this.pressed = 'set:labels';
        else if (rectContains(this.toggleRects.hints, x, y)) this.pressed = 'set:hints';
        else this.pressed = 'back';
      } else {
        ITEMS.forEach((item, i) => {
          if (rectContains(this.itemRect(i), x, y)) this.pressed = item.id;
        });
        if (!this.pressed) this.pressed = 'backdrop';
      }
      return true;
    }

    const pressed = this.pressed;
    this.pressed = null;
    if (this.showSettings) {
      if (pressed === 'set:labels') {
        this.settings = { ...this.settings, labels: !this.settings.labels };
        this.actions?.onToggleSetting('labels', this.settings.labels);
      } else if (pressed === 'set:hints') {
        this.settings = { ...this.settings, hints: !this.settings.hints };
        this.actions?.onToggleSetting('hints', this.settings.hints);
      } else if (pressed === 'back') {
        this.showSettings = false;
      }
      return true;
    }

    if (pressed === 'save') {
      this.actions?.onSave();
    } else if (pressed === 'settings') {
      this.showSettings = true;
    } else if (pressed === 'quit') {
      this.actions?.onQuit();
      this.open = false;
    } else if (pressed === 'close' || pressed === 'backdrop') {
      this.actions?.onClose();
      this.open = false;
    }
    void state;
    return true;
  }

  render(ctx: CanvasRenderingContext2D, state: GameState): void {
    if (!this.open) return;
    // Dim the map, including the HUD, so the menu owns the screen.
    ctx.fillStyle = 'rgba(4,4,6,0.78)';
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    const p = this.panel();
    fillRoundRect(ctx, p, 24, COLORS.panel);
    strokeRoundRect(ctx, p, 24, COLORS.hairline, 1.5);
    // Gold rule under the title.
    ctx.fillStyle = COLORS.gold;
    ctx.fillRect(p.x + 36, p.y + 132, 96, 4);

    drawText(ctx, 'PAUSED', p.x + 36, p.y + 92, {
      font: FONTS.display(56, 700),
      color: COLORS.parchment,
      letterSpacing: 3,
    });
    drawText(ctx, format(state.date), p.x + 36, p.y + 168, {
      font: FONTS.mono(24, 600),
      color: COLORS.gold,
      letterSpacing: 2,
    });
    drawText(
      ctx,
      `${state.player.name.toUpperCase()} · ${state.turn} SEASONS`,
      p.x + 36,
      p.y + 206,
      { font: FONTS.mono(17, 500), color: COLORS.textMuted, letterSpacing: 1.8 },
    );

    if (this.showSettings) {
      this.renderSettings(ctx, p);
      return;
    }

    ITEMS.forEach((item, i) => {
      const r = this.itemRect(i);
      const down = this.pressed === item.id;
      const primary = item.id === 'close';
      fillRoundRect(
        ctx,
        { ...r, y: r.y + (down ? 3 : 0) },
        16,
        primary ? (down ? COLORS.goldBright : COLORS.gold) : down ? COLORS.panelRaised : 'rgba(255,255,255,0.04)',
      );
      if (!primary) strokeRoundRect(ctx, r, 16, COLORS.hairline, 1);
      drawText(ctx, item.label, r.x + 28, r.y + 44, {
        font: FONTS.body(28, 700),
        color: primary ? COLORS.ink : COLORS.parchment,
        letterSpacing: 1,
      });
      drawText(ctx, item.hint, r.x + 28, r.y + 76, {
        font: FONTS.body(19, 500),
        color: primary ? 'rgba(35,26,18,0.7)' : COLORS.textMuted,
        maxWidth: r.w - 56,
      });
    });

    if (this.status) {
      drawText(ctx, this.status.toUpperCase(), p.x + p.w / 2, p.y + p.h - 42, {
        font: FONTS.mono(19, 700),
        color: COLORS.positive,
        align: 'center',
        letterSpacing: 2,
      });
    }
  }

  private renderSettings(ctx: CanvasRenderingContext2D, p: Rect): void {
    drawText(ctx, 'SETTINGS', p.x + 36, p.y + 266, {
      font: FONTS.body(26, 700),
      color: COLORS.parchment,
      letterSpacing: 2,
    });

    const rows: Array<{ key: 'labels' | 'hints'; label: string; hint: string }> = [
      { key: 'labels', label: 'Region labels', hint: 'Show region names on the map' },
      { key: 'hints', label: 'Touch hints', hint: 'Show the drag / pinch reminder' },
    ];
    rows.forEach((row, i) => {
      const y = p.y + 300 + i * 116;
      const r: Rect = { x: p.x + 36, y, w: p.w - 72, h: 96 };
      fillRoundRect(ctx, r, 14, 'rgba(255,255,255,0.04)');
      strokeRoundRect(ctx, r, 14, COLORS.hairline, 1);
      drawText(ctx, row.label, r.x + 24, r.y + 38, {
        font: FONTS.body(24, 600),
        color: COLORS.parchment,
      });
      drawText(ctx, row.hint, r.x + 24, r.y + 68, {
        font: FONTS.body(18, 500),
        color: COLORS.textMuted,
      });
      // Switch on the right.
      const on = this.settings[row.key];
      const sw: Rect = { x: r.x + r.w - 116, y: r.y + 26, w: 92, h: 46 };
      this.toggleRects[row.key] = sw;
      fillRoundRect(ctx, sw, 23, on ? COLORS.gold : 'rgba(255,255,255,0.12)');
      fillRoundRect(
        ctx,
        { x: on ? sw.x + sw.w - 42 : sw.x + 4, y: sw.y + 4, w: 38, h: 38 },
        19,
        on ? COLORS.ink : COLORS.textMuted,
      );
    });

    const back: Rect = { x: p.x + 36, y: p.y + 560, w: p.w - 72, h: 100 };
    const down = this.pressed === 'back';
    fillRoundRect(ctx, { ...back, y: back.y + (down ? 3 : 0) }, 16, COLORS.gold);
    drawText(ctx, 'BACK', back.x + back.w / 2, back.y + 52, {
      font: FONTS.body(28, 700),
      color: COLORS.ink,
      align: 'center',
      letterSpacing: 2,
    });
  }
}
