/**
 * Battle report. Shows the outcome, both sides' losses, and a collapsible
 * "Show the math" panel that lists every factor used by the resolver.
 *
 * Deliberately a full screen: battles are the punctuation marks of a turn and
 * the player should be able to read them without a timer.
 */

import type { Scene, SceneHost } from '../core/router';
import { COLORS, FONTS, LOGICAL_HEIGHT, LOGICAL_WIDTH, TOP_SAFE_PX } from '../core/theme';
import { drawButton, drawText, fillRoundRect, rectContains, strokeRoundRect } from '../ui/draw';
import type { WarDetail, SideMath } from '../game/war';
import { audio } from '../audio/engine';

export interface BattleParams {
  detail: WarDetail;
  onContinue(): void;
  /** Optional: hand this fight over to the hex tactical screen. */
  onFight?(): void;
}

export class BattleScene implements Scene {
  readonly name = 'BattleScene';
  private params: BattleParams | null = null;
  private detailsOpen = false;
  private pressed: string | null = null;
  private detailRect = { x: 0, y: 0, w: 0, h: 0 };
  private continueRect = { x: 0, y: 0, w: 0, h: 0 };
  private fightRect = { x: 0, y: 0, w: 0, h: 0 };

  constructor(_host: SceneHost) {}

  enter(params?: unknown): void {
    this.params = (params as BattleParams) ?? null;
    this.detailsOpen = false;
    this.pressed = null;
    // Opening the report is the moment the blow lands.
    audio.sfx('hit');
  }

  exit(): void {}

  update(): void {}

  onPointer(ev: { type: string; x: number; y: number }): void {
    if (ev.type === 'down') {
      if (rectContains(this.detailRect, ev.x, ev.y)) this.pressed = 'details';
      else if (this.params?.onFight && rectContains(this.fightRect, ev.x, ev.y)) this.pressed = 'fight';
      else if (rectContains(this.continueRect, ev.x, ev.y)) this.pressed = 'continue';
      return;
    }
    if (ev.type !== 'up') return;
    const was = this.pressed;
    this.pressed = null;
    if (was === 'details' && rectContains(this.detailRect, ev.x, ev.y)) {
      this.detailsOpen = !this.detailsOpen;
    } else if (was === 'fight' && rectContains(this.fightRect, ev.x, ev.y)) {
      this.params?.onFight?.();
    } else if (was === 'continue' && rectContains(this.continueRect, ev.x, ev.y)) {
      this.params?.onContinue();
    }
  }

  render(ctx: CanvasRenderingContext2D): void {
    const d = this.params?.detail;
    ctx.fillStyle = COLORS.backdrop;
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
    if (!d) return;

    const win = d.attackerWon;
    const accent = win ? COLORS.positive : COLORS.danger;

    // Header band
    const grad = ctx.createLinearGradient(0, 0, 0, 620);
    grad.addColorStop(0, win ? 'rgba(40,80,54,0.85)' : 'rgba(96,28,32,0.85)');
    grad.addColorStop(1, 'rgba(8,7,10,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, LOGICAL_WIDTH, 620);

    drawText(ctx, 'BATTLE OF', LOGICAL_WIDTH / 2, TOP_SAFE_PX + 60, {
      font: FONTS.mono(24, 600),
      color: COLORS.textMuted,
      align: 'center',
      letterSpacing: 8,
    });
    drawText(ctx, d.regionName.toUpperCase(), LOGICAL_WIDTH / 2, TOP_SAFE_PX + 150, {
      font: FONTS.display(72, 700),
      color: COLORS.parchment,
      align: 'center',
      maxWidth: LOGICAL_WIDTH - 100,
    });
    drawText(ctx, win ? 'VICTORY' : 'DEFEAT', LOGICAL_WIDTH / 2, TOP_SAFE_PX + 236, {
      font: FONTS.display(60, 700),
      color: accent,
      align: 'center',
      letterSpacing: 8,
    });
    drawText(ctx, d.summary, LOGICAL_WIDTH / 2, TOP_SAFE_PX + 300, {
      font: FONTS.body(26),
      color: COLORS.text,
      align: 'center',
      maxWidth: LOGICAL_WIDTH - 120,
    });

    // Side panels
    const panelY = TOP_SAFE_PX + 350;
    this.drawSide(ctx, d.attacker, 36, panelY, win);
    this.drawSide(ctx, d.defender, LOGICAL_WIDTH / 2 + 10, panelY, !win);

    // Roll strip
    const rollY = panelY + 322;
    fillRoundRect(ctx, { x: 36, y: rollY, w: LOGICAL_WIDTH - 72, h: 88 }, 14, COLORS.panelRaised);
    drawText(ctx, 'SEEDED ROLL', 56, rollY + 34, {
      font: FONTS.mono(17, 600),
      color: COLORS.textMuted,
      letterSpacing: 2,
    });
    drawText(ctx, `${d.roll.toFixed(1)} / 100`, 56, rollY + 68, {
      font: FONTS.display(32, 700),
      color: COLORS.gold,
    });
    drawText(
      ctx,
      `odds ${(d.attackShare * 100).toFixed(1)}% · luck ${(d.luck * 100).toFixed(1)}%`,
      LOGICAL_WIDTH - 56,
      rollY + 52,
      { font: FONTS.body(21), color: COLORS.textMuted, align: 'right' },
    );

    // Collapsible math
    this.detailRect = { x: 36, y: rollY + 110, w: LOGICAL_WIDTH - 72, h: 80 };
    fillRoundRect(ctx, this.detailRect, 14, COLORS.panelRaised);
    strokeRoundRect(ctx, this.detailRect, 14, COLORS.hairline, 1);
    drawText(ctx, this.detailsOpen ? '▾  HIDE THE MATH' : '▸  SHOW THE MATH', this.detailRect.x + 28, this.detailRect.y + 48, {
      font: FONTS.body(24, 700),
      color: COLORS.goldBright,
      letterSpacing: 1,
    });

    if (this.detailsOpen) {
      this.drawMath(ctx, d, this.detailRect.y + 96);
    }

    // Take command: opens the hex tactical screen.
    if (this.params?.onFight) {
      this.fightRect = { x: 36, y: LOGICAL_HEIGHT - 288, w: LOGICAL_WIDTH - 72, h: 104 };
      fillRoundRect(ctx, this.fightRect, 16, this.pressed === 'fight' ? 'rgba(216,177,92,0.24)' : COLORS.panelRaised);
      strokeRoundRect(ctx, this.fightRect, 16, COLORS.gold, 1.6);
      drawText(ctx, 'TAKE COMMAND', this.fightRect.x + 30, this.fightRect.y + 44, {
        font: FONTS.display(30, 700),
        color: COLORS.goldBright,
        letterSpacing: 2,
      });
      drawText(ctx, 'Fight it on the hex field instead of trusting the roll', this.fightRect.x + 30, this.fightRect.y + 76, {
        font: FONTS.body(18),
        color: COLORS.textMuted,
        maxWidth: this.fightRect.w - 60,
      });
    }

    // Continue
    this.continueRect = { x: 36, y: LOGICAL_HEIGHT - 156, w: LOGICAL_WIDTH - 72, h: 104 };
    drawButton(ctx, this.continueRect, win ? 'Continue' : 'Regroup', {
      primary: win,
      pressed: this.pressed === 'continue',
    });
  }

  private drawSide(ctx: CanvasRenderingContext2D, side: SideMath, x: number, y: number, won: boolean): void {
    const w = (LOGICAL_WIDTH - 92) / 2;
    fillRoundRect(ctx, { x, y, w, h: 300 }, 18, won ? 'rgba(123,191,138,0.10)' : 'rgba(217,86,63,0.10)');
    strokeRoundRect(ctx, { x, y, w, h: 300 }, 18, won ? COLORS.positive : COLORS.danger, 1.5);
    drawText(ctx, won ? 'WINNER' : 'LOSER', x + 22, y + 34, {
      font: FONTS.mono(16, 700),
      color: won ? COLORS.positive : COLORS.danger,
      letterSpacing: 2,
    });
    drawText(ctx, side.label, x + 22, y + 76, {
      font: FONTS.display(30, 700),
      color: COLORS.parchment,
      maxWidth: w - 44,
    });
    drawText(ctx, `STRENGTH ${side.total.toFixed(0)}`, x + 22, y + 118, {
      font: FONTS.mono(20, 700),
      color: COLORS.gold,
      letterSpacing: 1,
    });
    let ly = y + 152;
    for (const line of side.units.slice(0, 5)) {
      drawText(ctx, `${line.count}× ${line.name}`, x + 22, ly, {
        font: FONTS.body(20),
        color: COLORS.text,
        maxWidth: w - 44,
      });
      drawText(ctx, `${line.effectiveStrength.toFixed(0)}`, x + w - 22, ly, {
        font: FONTS.mono(18, 600),
        color: COLORS.textMuted,
        align: 'right',
      });
      ly += 28;
    }
  }

  private drawMath(ctx: CanvasRenderingContext2D, d: WarDetail, y: number): void {
    const x = 56;
    drawText(ctx, 'HOW STRENGTH WAS COMPUTED', x, y + 26, {
      font: FONTS.mono(18, 700),
      color: COLORS.gold,
      letterSpacing: 2,
    });
    const leftX = x;
    const rightX = LOGICAL_WIDTH / 2 + 10;
    drawText(ctx, 'ATTACKER', leftX, y + 60, { font: FONTS.mono(16, 600), color: COLORS.textMuted });
    drawText(ctx, 'DEFENDER', rightX, y + 60, { font: FONTS.mono(16, 600), color: COLORS.textMuted });
    this.mathColumn(ctx, d.attacker, leftX, y + 92);
    this.mathColumn(ctx, d.defender, rightX, y + 92);

    drawText(ctx, `Result: ${d.attackerWon ? 'attacker' : 'defender'} holds the field · losses ${(d.attackerLoss * 100).toFixed(0)}% vs ${(d.defenderLoss * 100).toFixed(0)}%`, x, y + 316, {
      font: FONTS.body(19),
      color: COLORS.textMuted,
      maxWidth: LOGICAL_WIDTH - 112,
    });
  }

  private mathColumn(ctx: CanvasRenderingContext2D, side: SideMath, x: number, y: number): void {
    const rows: Array<[string, string]> = [
      ['Raw unit strength', side.raw.toFixed(1)],
      [`Morale ${side.morale}`, `× ${side.moraleFactor.toFixed(2)}`],
      [side.terrainLabel, `× ${side.terrainBonus.toFixed(2)}`],
      [`Research: ${side.researchLabel}`, `× ${side.researchBonus.toFixed(2)}`],
      [side.generalLabel, `× ${side.generalBonus.toFixed(2)}`],
      ['TOTAL', side.total.toFixed(1)],
    ];
    let ly = y;
    for (const [label, value] of rows) {
      const bold = label === 'TOTAL';
      drawText(ctx, label, x, ly, {
        font: bold ? FONTS.mono(17, 700) : FONTS.body(18),
        color: bold ? COLORS.gold : COLORS.textMuted,
        maxWidth: 400,
      });
      drawText(ctx, value, x + 430, ly, {
        font: bold ? FONTS.mono(19, 700) : FONTS.mono(17, 500),
        color: bold ? COLORS.goldBright : COLORS.text,
        align: 'right',
      });
      ly += bold ? 32 : 28;
    }
  }
}
