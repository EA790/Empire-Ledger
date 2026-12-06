/** Debug HUD: current scene, FPS, logical resolution, safe-area insets. */

import { COLORS, FONTS, LOGICAL_HEIGHT, LOGICAL_WIDTH, type Rect } from '../core/theme';

export interface HudInfo {
  scene: string;
  fps: number;
  dpr: number;
  viewScale: number;
  fit: string;
  insets: { top: number; right: number; bottom: number; left: number };
}

export class DebugHud {
  visible = false;
  private history: number[] = [];
  /** Small corner handle; also the tap target that shows/hides the panel. */
  toggleRect: Rect = { x: LOGICAL_WIDTH - 116, y: 20, w: 96, h: 40 };
  offsetY = 0;

  toggleAt(x: number, y: number): boolean {
    const r = this.toggleRect;
    return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
  }

  /** Tiny corner handle, dimmed so it never competes with the art. */
  renderHandle(ctx: CanvasRenderingContext2D): void {
    const chip = this.toggleRect;
    ctx.save();
    ctx.globalAlpha = this.visible ? 0.75 : 0.28;
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.strokeStyle = COLORS.hairline;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(chip.x, chip.y, chip.w, chip.h, 9);
    ctx.fill();
    ctx.stroke();
    ctx.font = FONTS.mono(18, 600);
    ctx.fillStyle = COLORS.textMuted;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(this.visible ? 'HUD' : '···', chip.x + chip.w / 2, chip.y + chip.h / 2 + 1);
    ctx.restore();
  }

  render(ctx: CanvasRenderingContext2D, info: HudInfo): void {
    this.history.push(info.fps);
    if (this.history.length > 40) this.history.shift();
    const avg = this.history.reduce((a, b) => a + b, 0) / Math.max(1, this.history.length);
    if (!this.visible) return;

    const x = 24;
    let y = 92 + this.offsetY;
    const w = 372;
    const lineH = 30;
    const pad = 16;
    const rows: Array<[string, string]> = [
      ['scene', info.scene],
      ['fps', `${avg.toFixed(1)}`],
      ['logical', `${LOGICAL_WIDTH}×${LOGICAL_HEIGHT}`],
      ['dpr', info.dpr.toFixed(2)],
      ['fit', `${info.fit} @ ${(info.viewScale * 100).toFixed(0)}%`],
      ['inset t', px(info.insets.top)],
      ['inset b', px(info.insets.bottom)],
      ['inset l/r', `${px(info.insets.left)}/${px(info.insets.right)}`],
    ];
    // pin HUD below the top-safe strip
    y = Math.max(y, 84);

    ctx.save();
    ctx.globalAlpha = 0.82;
    ctx.fillStyle = 'rgba(12,9,14,0.78)';
    ctx.strokeStyle = COLORS.hairline;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(x, y, w, pad * 2 + rows.length * lineH, 12);
    ctx.fill();
    ctx.stroke();
    ctx.globalAlpha = 1;

    ctx.font = FONTS.mono(21);
    ctx.textBaseline = 'middle';
    rows.forEach(([label, value], i) => {
      const ry = y + pad + lineH * i + lineH / 2;
      ctx.textAlign = 'left';
      ctx.fillStyle = COLORS.textMuted;
      ctx.fillText(label, x + pad, ry);
      ctx.textAlign = 'right';
      ctx.fillStyle =
        label === 'fps' && avg < 50 ? COLORS.danger : label === 'fps' ? COLORS.positive : COLORS.text;
      ctx.fillText(value, x + w - pad, ry);
    });

    // FPS sparkline
    const sx = x + pad;
    const sy = y + pad * 2 + rows.length * lineH - 8;
    ctx.strokeStyle = 'rgba(123,191,138,0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    this.history.forEach((f, i) => {
      const px = sx + (i / 40) * (w - pad * 2);
      const py = sy - Math.min(1, f / 120) * 22;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.stroke();
    ctx.restore();

    this.drawSafeZones(ctx);
  }

  private drawSafeZones(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    ctx.fillStyle = 'rgba(166,41,58,0.10)';
    ctx.fillRect(0, 0, LOGICAL_WIDTH, Math.round(LOGICAL_HEIGHT * 0.15));
    ctx.fillStyle = 'rgba(63,125,107,0.08)';
    ctx.fillRect(0, Math.round(LOGICAL_HEIGHT * 0.6), LOGICAL_WIDTH, Math.round(LOGICAL_HEIGHT * 0.4));
    ctx.setLineDash([10, 10]);
    ctx.strokeStyle = 'rgba(166,41,58,0.5)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, LOGICAL_HEIGHT * 0.15);
    ctx.lineTo(LOGICAL_WIDTH, LOGICAL_HEIGHT * 0.15);
    ctx.moveTo(0, LOGICAL_HEIGHT * 0.6);
    ctx.lineTo(LOGICAL_WIDTH, LOGICAL_HEIGHT * 0.6);
    ctx.stroke();
    ctx.restore();
  }
}

function px(v: number): string {
  return `${Math.round(v)}px`;
}
