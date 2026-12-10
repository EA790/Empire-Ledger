/**
 * War screen: a real-time tactical battle on a hex grid.
 *
 * Design reference: the tactical layer of a historical war game (Archeon's
 * dark, low-contrast battlefield) — the ground is nearly black, the hex field is
 * suggested by thin borders that breathe at 20–30% opacity, and the only
 * saturated colours on screen are the two armies' banners and the gold of the
 * controls. Nothing else competes with the units.
 *
 * The strategic map keeps its real coastlines; this screen is where hexes earn
 * their place, because manoeuvre and adjacency are the whole game here.
 */

import type { Scene, SceneHost } from '../core/router';
import { COLORS, FONTS, LOGICAL_HEIGHT, LOGICAL_WIDTH, TOP_SAFE_PX } from '../core/theme';
import { drawText, fillRoundRect, rectContains, strokeRoundRect } from '../ui/draw';
import { Rng } from '../core/rng';
import {
  advanceBattle,
  deployBattle,
  living,
  reachable,
  sideStrength,
  UNIT_META,
  unitAt,
  type TacticalBattle,
  type TacticalUnit,
} from '../tactics/battle';
import {
  breath,
  hexKey,
  hexPath,
  hexToPixel,
  pixelToHex,
  type Hex,
  type HexLayout,
} from '../tactics/hex';

export interface WarParams {
  seed: string;
  regionName: string;
  playerName: string;
  enemyName: string;
  onExit(result: { winner: 'player' | 'enemy' } | null): void;
}

const FIELD = { cols: 9, rows: 9 };
const SPEEDS = [1, 2] as const;
type Speed = (typeof SPEEDS)[number];

export class WarScene implements Scene {
  readonly name = 'WarScene';
  private params: WarParams | null = null;
  private battle: TacticalBattle;
  private playing = true;
  private speed: Speed = 1;
  private selected: string | null = null;
  private layout: HexLayout = { size: 40, originX: 0, originY: 0 };
  private pressed: string | null = null;
  private controls = {
    pause: { x: 0, y: 0, w: 0, h: 0 },
    speed1: { x: 0, y: 0, w: 0, h: 0 },
    speed2: { x: 0, y: 0, w: 0, h: 0 },
    exit: { x: 0, y: 0, w: 0, h: 0 },
  };
  private time = 0;

  constructor(_host: SceneHost) {
    this.battle = deployBattle(new Rng('preview'), FIELD);
  }

  enter(params?: unknown): void {
    this.params = (params as WarParams) ?? null;
    this.battle = deployBattle(new Rng(this.params?.seed ?? 'war'), FIELD);
    this.playing = true;
    this.speed = 1;
    this.selected = null;
    this.time = 0;
    this.layoutField();
  }

  private layoutField(): void {
    const top = TOP_SAFE_PX + 250;
    const bottom = LOGICAL_HEIGHT - 300;
    const available = bottom - top;
    // Fit the field: width is sqrt(3)*size*cols, height 1.5*size*rows + size.
    const sizeW = (LOGICAL_WIDTH - 60) / (Math.sqrt(3) * (FIELD.cols + 0.5));
    const sizeH = available / (1.5 * (FIELD.rows - 1) + 2);
    const size = Math.min(sizeW, sizeH, 62);
    // Centre the field in its band. Axial q+r/2 runs 0..cols-1, so the origin
    // sits half a field-width left of centre; otherwise the enemy line falls
    // off the right edge.
    const fieldH = 1.5 * (FIELD.rows - 1) + 2;
    this.layout = {
      size,
      originX: LOGICAL_WIDTH / 2 - (size * Math.sqrt(3) * (FIELD.cols - 1)) / 2,
      originY: top + (available - size * fieldH) / 2 + size,
    };
  }

  reflow(): void {
    this.layoutField();
  }

  exit(): void {}

  update(dtMs: number): void {
    const dt = (dtMs / 1000) * this.speed;
    this.time += dtMs / 1000;
    if (!this.playing || this.battle.over) return;
    this.battle = advanceBattle(this.battle, Math.min(dt, 0.1));
  }

  private hexCenter(h: Hex) {
    return hexToPixel(h, this.layout);
  }

  onPointer(ev: { type: string; x: number; y: number }): void {
    if (ev.type === 'down') {
      for (const [k, r] of Object.entries(this.controls)) {
        if (rectContains(r, ev.x, ev.y)) {
          this.pressed = k;
          return;
        }
      }
      if (this.battle.over) {
        if (rectContains(this.controls.exit, ev.x, ev.y)) this.pressed = 'exit';
        return;
      }
      // Board tap: select one of your units, or order the selected one.
      const h = pixelToHex({ x: ev.x, y: ev.y }, this.layout);
      const unit = unitAt(this.battle, h);
      this.pressed = null;
      if (unit && unit.side === 'player') {
        this.selected = unit.id;
        return;
      }
      if (this.selected && !unit) {
        const chosen = this.battle.units.find((u) => u.id === this.selected);
        if (chosen && chosen.hp > 0) {
          const allowed = reachable(this.battle, chosen);
          if (allowed.some((a) => hexKey(a) === hexKey(h))) {
            this.battle = {
              ...this.battle,
              units: this.battle.units.map((u) =>
                u.id === chosen.id ? { ...u, hex: h, cooldown: 0.5 } : u,
              ),
            };
            this.selected = null;
          }
        }
      }
      return;
    }
    if (ev.type !== 'up') return;
    const was = this.pressed;
    this.pressed = null;
    if (!was) return;
    const r = this.controls[was as keyof typeof this.controls];
    if (!r || !rectContains(r, ev.x, ev.y)) return;
    if (was === 'pause') this.playing = !this.playing;
    else if (was === 'speed1') {
      this.speed = 1;
      this.playing = true;
    } else if (was === 'speed2') {
      this.speed = 2;
      this.playing = true;
    } else if (was === 'exit') {
      this.params?.onExit(this.battle.over ? { winner: this.battle.winner ?? 'enemy' } : null);
    }
  }

  render(ctx: CanvasRenderingContext2D): void {
    // ---- Ground: near-black with a cold wash, so the hex glow reads.
    const g = ctx.createLinearGradient(0, 0, 0, LOGICAL_HEIGHT);
    g.addColorStop(0, '#0a0d12');
    g.addColorStop(0.5, '#0c1116');
    g.addColorStop(1, '#07090c');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    this.renderFrontLines(ctx);

    // ---- Hex field: borders breathe at 20–30% opacity, growing and shrinking.
    for (let r = 0; r < FIELD.rows; r++) {
      for (let c = 0; c < FIELD.cols; c++) {
        const h = { q: c - Math.floor(r / 2), r };
        const center = this.hexCenter(h);
        const pulse = breath(this.time * 0.7, (c + r) * 0.5);
        hexPath(ctx, center, this.layout.size * 0.96);
        // A faint fill makes the cells legible without turning into a board game.
        ctx.fillStyle = `rgba(24,32,40,${(0.12 + pulse * 0.06).toFixed(3)})`;
        ctx.fill();
        const alpha = 0.20 + pulse * 0.10;
        ctx.strokeStyle = `rgba(216,177,92,${alpha.toFixed(3)})`;
        ctx.lineWidth = 1 + pulse * 1.1;
        ctx.stroke();
      }
    }

    // Selected unit's reachable cells.
    if (this.selected) {
      const u = this.battle.units.find((x) => x.id === this.selected);
      if (u && u.hp > 0) {
        for (const h of reachable(this.battle, u)) {
          hexPath(ctx, this.hexCenter(h), this.layout.size * 0.9);
          ctx.fillStyle = 'rgba(216,177,92,0.10)';
          ctx.fill();
          ctx.strokeStyle = 'rgba(216,177,92,0.42)';
          ctx.lineWidth = 1.6;
          ctx.stroke();
        }
      }
    }

    // ---- Units.
    for (const u of this.battle.units) this.renderUnit(ctx, u);

    this.renderHud(ctx);
  }

  /** Two soft vertical washes marking each army's side of the field. */
  private renderFrontLines(ctx: CanvasRenderingContext2D): void {
    const top = this.layout.originY - this.layout.size;
    const h = LOGICAL_HEIGHT - 300 - top;
    const left = ctx.createLinearGradient(0, 0, LOGICAL_WIDTH * 0.42, 0);
    left.addColorStop(0, 'rgba(216,177,92,0.10)');
    left.addColorStop(1, 'rgba(216,177,92,0)');
    ctx.fillStyle = left;
    ctx.fillRect(0, top, LOGICAL_WIDTH * 0.42, h);
    const right = ctx.createLinearGradient(LOGICAL_WIDTH, 0, LOGICAL_WIDTH * 0.58, 0);
    right.addColorStop(0, 'rgba(150,52,52,0.12)');
    right.addColorStop(1, 'rgba(150,52,52,0)');
    ctx.fillStyle = right;
    ctx.fillRect(LOGICAL_WIDTH * 0.58, top, LOGICAL_WIDTH * 0.42, h);
  }

  private renderUnit(ctx: CanvasRenderingContext2D, u: TacticalUnit): void {
    const center = this.hexCenter(u.hex);
    const size = this.layout.size;
    if (u.hp <= 0) {
      ctx.strokeStyle = 'rgba(120,110,100,0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(center.x - size * 0.24, center.y - size * 0.24);
      ctx.lineTo(center.x + size * 0.24, center.y + size * 0.24);
      ctx.moveTo(center.x + size * 0.24, center.y - size * 0.24);
      ctx.lineTo(center.x - size * 0.24, center.y + size * 0.24);
      ctx.stroke();
      return;
    }
    const mine = u.side === 'player';
    const base = mine ? COLORS.gold : '#b05050';
    const glow = mine ? 'rgba(216,177,92,0.5)' : 'rgba(176,80,80,0.5)';
    const selected = this.selected === u.id;

    if (selected) {
      hexPath(ctx, center, size * 0.92);
      ctx.strokeStyle = COLORS.goldBright;
      ctx.lineWidth = 3;
      ctx.stroke();
    }

    // Colour halo.
    const halo = ctx.createRadialGradient(center.x, center.y, 2, center.x, center.y, size * 0.8);
    halo.addColorStop(0, glow);
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(center.x - size, center.y - size, size * 2, size * 2);

    // Token: a rounded shield, slightly lifted when striking.
    const lift = u.strike * size * 0.07;
    const w = size * 0.78;
    const h = size * 0.9;
    const x = center.x - w / 2;
    const y = center.y - h / 2 - lift;
    ctx.beginPath();
    ctx.moveTo(x, y + 6);
    ctx.quadraticCurveTo(x, y, x + 6, y);
    ctx.lineTo(x + w - 6, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + 6);
    ctx.lineTo(x + w, y + h * 0.62);
    ctx.quadraticCurveTo(x + w, y + h, center.x, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h * 0.62);
    ctx.closePath();
    ctx.fillStyle = mine ? 'rgba(44,36,22,0.98)' : 'rgba(40,24,24,0.98)';
    ctx.fill();
    ctx.strokeStyle = base;
    ctx.lineWidth = 2.4;
    ctx.stroke();

    drawText(ctx, UNIT_META[u.kind].glyph, center.x, center.y + 2, {
      font: FONTS.display(size * 0.44, 700),
      color: base,
      align: 'center',
      baseline: 'middle',
    });

    // Health bar under the token.
    const barW = w * 0.86;
    const barX = center.x - barW / 2;
    const barY = y + h + 5;
    fillRoundRect(ctx, { x: barX, y: barY, w: barW, h: 4 }, 2, 'rgba(0,0,0,0.6)');
    fillRoundRect(
      ctx,
      { x: barX, y: barY, w: (barW * u.hp) / u.maxHp, h: 4 },
      2,
      mine ? COLORS.gold : '#c06060',
    );

    // Strike flash.
    if (u.strike > 0.15) {
      ctx.strokeStyle = `rgba(255,240,200,${(u.strike * 0.5).toFixed(3)})`;
      ctx.lineWidth = 3;
      hexPath(ctx, center, size * 0.88);
      ctx.stroke();
    }
  }

  private renderHud(ctx: CanvasRenderingContext2D): void {
    const params = this.params;
    // ---- Header band.
    ctx.fillStyle = 'rgba(6,8,11,0.92)';
    ctx.fillRect(0, 0, LOGICAL_WIDTH, TOP_SAFE_PX + 236);
    drawText(ctx, 'FIELD OF BATTLE', LOGICAL_WIDTH / 2, TOP_SAFE_PX + 40, {
      font: FONTS.mono(19, 600),
      color: COLORS.textMuted,
      align: 'center',
      letterSpacing: 6,
    });
    drawText(ctx, (params?.regionName ?? 'THE FIELD').toUpperCase(), LOGICAL_WIDTH / 2, TOP_SAFE_PX + 106, {
      font: FONTS.display(50, 700),
      color: COLORS.parchment,
      align: 'center',
      maxWidth: LOGICAL_WIDTH - 80,
      letterSpacing: 2,
    });

    // Strength bars, one per army.
    const barY = TOP_SAFE_PX + 148;
    const barW = (LOGICAL_WIDTH - 120) / 2;
    const p = sideStrength(this.battle, 'player');
    const e = sideStrength(this.battle, 'enemy');
    this.strengthBar(ctx, 40, barY, barW, params?.playerName ?? 'YOUR ARMY', p, COLORS.gold, 'left');
    this.strengthBar(ctx, LOGICAL_WIDTH - 40 - barW, barY, barW, params?.enemyName ?? 'THE ENEMY', e, '#c06060', 'right');

    // ---- Bottom controls: pause / 1x / 2x, plus exit.
    const cy = LOGICAL_HEIGHT - 190;
    const h = 132;
    this.controls.exit = { x: 32, y: cy, w: 210, h };
    this.controls.pause = { x: LOGICAL_WIDTH - 32 - 132 - 12 - 132 - 12 - 200, y: cy, w: 200, h };
    this.controls.speed1 = { x: LOGICAL_WIDTH - 32 - 132 - 12 - 132, y: cy, w: 132, h };
    this.controls.speed2 = { x: LOGICAL_WIDTH - 32 - 132, y: cy, w: 132, h };

    const ex = this.controls.exit;
    fillRoundRect(ctx, ex, 14, this.pressed === 'exit' ? COLORS.panelRaised : 'rgba(255,255,255,0.05)');
    strokeRoundRect(ctx, ex, 14, COLORS.hairline, 1.2);
    drawText(ctx, this.battle.over ? 'LEAVE FIELD' : 'WITHDRAW', ex.x + ex.w / 2, ex.y + ex.h / 2 + 2, {
      font: FONTS.mono(21, 700),
      color: COLORS.textMuted,
      align: 'center',
      baseline: 'middle',
      letterSpacing: 2,
    });

    const pb = this.controls.pause;
    fillRoundRect(ctx, pb, 14, this.playing ? 'rgba(255,255,255,0.06)' : COLORS.gold);
    strokeRoundRect(ctx, pb, 14, COLORS.gold, 1.6);
    drawText(ctx, this.playing ? '❚❚  PAUSE' : '▶  PLAY', pb.x + pb.w / 2, pb.y + pb.h / 2 + 2, {
      font: FONTS.mono(23, 700),
      color: this.playing ? COLORS.parchment : COLORS.ink,
      align: 'center',
      baseline: 'middle',
      letterSpacing: 2,
    });

    for (const s of [
      { r: this.controls.speed1, label: '1×', value: 1 as Speed },
      { r: this.controls.speed2, label: '2×', value: 2 as Speed },
    ]) {
      const active = this.speed === s.value && this.playing;
      fillRoundRect(ctx, s.r, 14, active ? 'rgba(216,177,92,0.24)' : 'rgba(255,255,255,0.05)');
      strokeRoundRect(ctx, s.r, 14, active ? COLORS.gold : COLORS.hairline, active ? 2 : 1);
      drawText(ctx, s.label, s.r.x + s.r.w / 2, s.r.y + s.r.h / 2 + 2, {
        font: FONTS.display(30, 700),
        color: active ? COLORS.goldBright : COLORS.textMuted,
        align: 'center',
        baseline: 'middle',
      });
    }

    // Ticker: newest event, then the battle timer.
    if (this.battle.log[0]) {
      drawText(ctx, this.battle.log[0], 32, cy - 30, {
        font: FONTS.body(20, 500),
        color: COLORS.textMuted,
        maxWidth: LOGICAL_WIDTH - 300,
      });
    }
    const alive = `${living(this.battle, 'player').length} vs ${living(this.battle, 'enemy').length}`;
    drawText(ctx, alive, LOGICAL_WIDTH - 32, cy - 30, {
      font: FONTS.mono(20, 600),
      color: COLORS.textMuted,
      align: 'right',
      letterSpacing: 1.5,
    });

    // ---- Result overlay. Drawn over the field and the normal controls, with
    // its own exit button on top so the only way out is visible.
    if (this.battle.over) {
      ctx.fillStyle = 'rgba(5,7,10,0.88)';
      ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
      const win = this.battle.winner === 'player';
      drawText(ctx, win ? 'THE FIELD IS YOURS' : 'THE LINE BREAKS', LOGICAL_WIDTH / 2, LOGICAL_HEIGHT * 0.4, {
        font: FONTS.display(58, 700),
        color: win ? COLORS.goldBright : '#c06060',
        align: 'center',
        maxWidth: LOGICAL_WIDTH - 80,
        letterSpacing: 3,
      });
      drawText(ctx, `${Math.round(this.battle.elapsed)} seconds of fighting`, LOGICAL_WIDTH / 2, LOGICAL_HEIGHT * 0.44, {
        font: FONTS.mono(22, 500),
        color: COLORS.textMuted,
        align: 'center',
      });
      drawText(
        ctx,
        `${living(this.battle, 'player').length} OF YOUR UNITS STAND`,
        LOGICAL_WIDTH / 2,
        LOGICAL_HEIGHT * 0.475,
        {
          font: FONTS.mono(19, 600),
          color: COLORS.textMuted,
          align: 'center',
          letterSpacing: 1.5,
        },
      );

      const back = { x: 140, y: LOGICAL_HEIGHT * 0.54, w: LOGICAL_WIDTH - 280, h: 118 };
      this.controls.exit = back;
      fillRoundRect(ctx, back, 16, this.pressed === 'exit' ? COLORS.goldBright : COLORS.gold);
      drawText(ctx, 'RETURN TO REPORT', back.x + back.w / 2, back.y + back.h / 2 + 2, {
        font: FONTS.display(26, 700),
        color: COLORS.ink,
        align: 'center',
        baseline: 'middle',
        letterSpacing: 2,
      });
    }
  }

  private strengthBar(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    label: string,
    s: { hp: number; max: number },
    color: string,
    align: 'left' | 'right',
  ): void {
    drawText(ctx, label.toUpperCase(), align === 'left' ? x : x + w, y, {
      font: FONTS.mono(17, 600),
      color: COLORS.textMuted,
      align,
      letterSpacing: 1.5,
      maxWidth: w,
    });
    fillRoundRect(ctx, { x, y: y + 14, w, h: 10 }, 5, 'rgba(255,255,255,0.07)');
    const frac = s.max > 0 ? s.hp / s.max : 0;
    fillRoundRect(ctx, { x, y: y + 14, w: Math.max(0, w * frac), h: 10 }, 5, color);
  }
}
