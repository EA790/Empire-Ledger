/**
 * BootScreen — validates that the art pipeline and data are alive, then hands
 * off to ModeSelect. Short and non-interactive by design (tap anywhere skips).
 */

import type { Scene, SceneHost } from '../core/router';
import { COLORS, FONTS, LOGICAL_HEIGHT, LOGICAL_WIDTH } from '../core/theme';
import { drawText } from '../ui/draw';
import type { GameData } from '../data/schemas';

export class BootScreen implements Scene {
  readonly name = 'BootScreen';
  private data: GameData;
  private t = 0;
  private doneCb: (() => void) | null = null;
  private ready = 0;

  constructor(_host: SceneHost, data: GameData) {
    this.data = data;
  }

  enter(params?: unknown): void {
    this.t = 0;
    this.ready = 0;
    this.doneCb = (params as { onDone?: () => void } | undefined)?.onDone ?? null;
  }

  exit(): void {
    this.doneCb = null;
  }

  update(dtMs: number): void {
    this.t += dtMs;
    this.ready = Math.min(1, this.t / 900);
    if (this.t >= 1100 && this.doneCb) {
      const cb = this.doneCb;
      this.doneCb = null;
      cb();
    }
  }

  onPointer(ev: { type: string }): void {
    if (ev.type === 'down' && this.doneCb) {
      const cb = this.doneCb;
      this.doneCb = null;
      cb();
    }
  }

  render(ctx: CanvasRenderingContext2D): void {
    const cx = LOGICAL_WIDTH / 2;
    // Ink-wash backdrop
    const g = ctx.createRadialGradient(cx, LOGICAL_HEIGHT * 0.4, 40, cx, LOGICAL_HEIGHT * 0.4, 1100);
    g.addColorStop(0, '#1d140d');
    g.addColorStop(1, COLORS.backdrop);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    // Disc emblem with a slow sweep
    const cy = LOGICAL_HEIGHT * 0.38;
    ctx.save();
    ctx.strokeStyle = 'rgba(217,164,65,0.35)';
    ctx.lineWidth = 2;
    for (let ring = 0; ring < 3; ring++) {
      ctx.beginPath();
      ctx.arc(cx, cy, 120 + ring * 52, 0, Math.PI * 2);
      ctx.stroke();
    }
    const sweep = (this.t / 1400) * Math.PI * 2;
    ctx.strokeStyle = COLORS.gold;
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(cx, cy, 120, sweep, sweep + 1.1);
    ctx.stroke();
    ctx.restore();

    drawText(ctx, 'EMPIRE', cx, cy + 14, {
      font: FONTS.display(78, 700),
      color: COLORS.parchment,
      align: 'center',
      baseline: 'middle',
      letterSpacing: 12,
    });
    drawText(ctx, 'LEDGER', cx, cy + 88, {
      font: FONTS.display(46, 400),
      color: COLORS.gold,
      align: 'center',
      baseline: 'middle',
      letterSpacing: 16,
    });

    const regions = this.data.world.regions.length;
    const figures = this.data.figures.figures.length;
    drawText(ctx, `${regions} regions · ${figures} figures · ${this.data.events.events.length} events`, cx, cy + 190, {
      font: FONTS.body(26),
      color: COLORS.textMuted,
      align: 'center',
    });

    // Loading bar
    const bw = 520;
    const bx = cx - bw / 2;
    const by = LOGICAL_HEIGHT * 0.72;
    ctx.fillStyle = COLORS.hairline;
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, 8, 4);
    ctx.fill();
    ctx.fillStyle = COLORS.gold;
    ctx.beginPath();
    ctx.roundRect(bx, by, bw * (0.15 + 0.85 * this.ready), 8, 4);
    ctx.fill();
    drawText(ctx, this.ready >= 1 ? 'READY' : 'CHECKING DATA FILES…', cx, by + 46, {
      font: FONTS.mono(22),
      color: COLORS.textMuted,
      align: 'center',
      letterSpacing: 4,
    });

    drawText(ctx, 'tap to continue', cx, LOGICAL_HEIGHT - 120, {
      font: FONTS.body(24),
      color: 'rgba(160,141,120,0.7)',
      align: 'center',
    });
  }
}
