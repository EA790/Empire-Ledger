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

  /** Height of the top bar: title, region, controls and strength bars. */
  private headerHeight(): number {
    return TOP_SAFE_PX + 330;
  }

  private layoutField(): void {
    const top = this.headerHeight() + 40;
    const bottom = LOGICAL_HEIGHT - 240;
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
      // Once the battle is decided, the overlay owns the screen: only its own
      // exit button responds, so a tap where PAUSE used to be does nothing.
      if (this.battle.over) {
        if (rectContains(this.controls.exit, ev.x, ev.y)) this.pressed = 'exit';
        return;
      }
      for (const [k, r] of Object.entries(this.controls)) {
        if (rectContains(r, ev.x, ev.y)) {
          this.pressed = k;
          return;
        }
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
    // ---- Ground: the deep-navy page colour, so the field belongs to the app.
    const g = ctx.createLinearGradient(0, 0, 0, LOGICAL_HEIGHT);
    g.addColorStop(0, '#0C1634');
    g.addColorStop(0.5, COLORS.backdrop);
    g.addColorStop(1, '#080E20');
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
        ctx.fillStyle = `rgba(150,160,180,${(0.035 + pulse * 0.025).toFixed(3)})`;
        ctx.fill();
        // Muted grey grid. The only colour on the field comes from the armies.
        const alpha = 0.16 + pulse * 0.08;
        ctx.strokeStyle = `rgba(163,174,193,${alpha.toFixed(3)})`;
        ctx.lineWidth = 1 + pulse * 0.8;
        ctx.stroke();
      }
    }

    // Selected unit's reachable cells.
    if (this.selected) {
      const u = this.battle.units.find((x) => x.id === this.selected);
      if (u && u.hp > 0) {
        for (const h of reachable(this.battle, u)) {
          hexPath(ctx, this.hexCenter(h), this.layout.size * 0.9);
          ctx.fillStyle = 'rgba(74,111,165,0.14)';
          ctx.fill();
          ctx.strokeStyle = 'rgba(124,155,201,0.55)';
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
    left.addColorStop(0, 'rgba(74,111,165,0.16)');
    left.addColorStop(1, 'rgba(74,111,165,0)');
    ctx.fillStyle = left;
    ctx.fillRect(0, top, LOGICAL_WIDTH * 0.42, h);
    const right = ctx.createLinearGradient(LOGICAL_WIDTH, 0, LOGICAL_WIDTH * 0.58, 0);
    right.addColorStop(0, 'rgba(150,52,52,0.18)');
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
    // Small circular tokens: blue for your army, red for theirs. The glow sits
    // at ~20–30% of the army colour, so sides stay readable without shouting.
    const army = mine ? '#3D6DB5' : '#B04A4A';
    const armyBright = mine ? '#7C9BC9' : '#D98A8A';
    const armyDeep = mine ? '#1B3560' : '#5A2222';
    const glow = mine ? 'rgba(61,109,181,0.28)' : 'rgba(176,74,74,0.28)';
    const selected = this.selected === u.id;
    const lift = u.strike * size * 0.06;
    const cx = center.x;
    const cy = center.y - lift;
    const radius = size * 0.34;

    if (selected) {
      hexPath(ctx, center, size * 0.92);
      ctx.strokeStyle = armyBright;
      ctx.lineWidth = 3;
      ctx.stroke();
    }

    // Border glow: a soft disc of the army colour under the token.
    const halo = ctx.createRadialGradient(cx, cy, radius * 0.6, cx, cy, size * 0.82);
    halo.addColorStop(0, glow);
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(cx - size, cy - size, size * 2, size * 2);

    // Token.
    ctx.save();
    ctx.shadowColor = mine ? 'rgba(0,0,0,0.45)' : 'rgba(0,0,0,0.45)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 4;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    const fill = ctx.createLinearGradient(cx, cy - radius, cx, cy + radius);
    fill.addColorStop(0, army);
    fill.addColorStop(1, armyDeep);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.restore();

    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.strokeStyle = armyBright;
    ctx.lineWidth = 2.2;
    ctx.stroke();

    drawText(ctx, UNIT_META[u.kind].glyph, cx, cy + 1, {
      font: FONTS.display(radius * 1.05, 700),
      color: 'rgba(244,240,230,0.92)',
      align: 'center',
      baseline: 'middle',
    });

    // Health bar under the token.
    const barW = radius * 1.9;
    const barX = cx - barW / 2;
    const barY = cy + radius + 7;
    fillRoundRect(ctx, { x: barX, y: barY, w: barW, h: 5 }, 2.5, 'rgba(0,0,0,0.55)');
    fillRoundRect(ctx, { x: barX, y: barY, w: (barW * u.hp) / u.maxHp, h: 5 }, 2.5, armyBright);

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
    const headerH = this.headerHeight();

    // ---- Top bar: semi-transparent navy with a gold hairline underneath.
    const bar = ctx.createLinearGradient(0, 0, 0, headerH);
    bar.addColorStop(0, 'rgba(9,15,34,0.97)');
    bar.addColorStop(0.85, 'rgba(10,17,40,0.9)');
    bar.addColorStop(1, 'rgba(10,17,40,0.62)');
    ctx.fillStyle = bar;
    ctx.fillRect(0, 0, LOGICAL_WIDTH, headerH);
    ctx.fillStyle = 'rgba(212,175,55,0.24)';
    ctx.fillRect(0, headerH - 2, LOGICAL_WIDTH, 2);

    drawText(ctx, 'FIELD OF BATTLE', LOGICAL_WIDTH / 2, TOP_SAFE_PX + 30, {
      font: FONTS.mono(19, 600),
      color: COLORS.textMuted,
      align: 'center',
      letterSpacing: 6,
    });
    drawText(ctx, (params?.regionName ?? 'THE FIELD').toUpperCase(), LOGICAL_WIDTH / 2, TOP_SAFE_PX + 90, {
      font: FONTS.display(50, 700),
      color: COLORS.gold,
      align: 'center',
      maxWidth: LOGICAL_WIDTH - 80,
      letterSpacing: 2,
    });

    // Strength bars, one per army.
    const barY = TOP_SAFE_PX + 122;
    const barW = (LOGICAL_WIDTH - 120) / 2;
    const p = sideStrength(this.battle, 'player');
    const e = sideStrength(this.battle, 'enemy');
    this.strengthBar(ctx, 40, barY, barW, params?.playerName ?? 'YOUR ARMY', p, '#7C9BC9', 'left');
    this.strengthBar(ctx, LOGICAL_WIDTH - 40 - barW, barY, barW, params?.enemyName ?? 'THE ENEMY', e, '#D98A8A', 'right');

    // ---- Controls, all in the top bar: withdraw left; pause and speeds right.
    const cy = TOP_SAFE_PX + 196;
    const h = 120;
    this.controls.exit = { x: 32, y: cy, w: 210, h };
    this.controls.pause = { x: LOGICAL_WIDTH - 32 - 132 - 12 - 132 - 12 - 200, y: cy, w: 200, h };
    this.controls.speed1 = { x: LOGICAL_WIDTH - 32 - 132 - 12 - 132, y: cy, w: 132, h };
    this.controls.speed2 = { x: LOGICAL_WIDTH - 32 - 132, y: cy, w: 132, h };

    const ex = this.controls.exit;
    fillRoundRect(ctx, ex, 14, this.pressed === 'exit' ? COLORS.panelRaised : 'rgba(255,255,255,0.04)');
    strokeRoundRect(ctx, ex, 14, 'rgba(212,175,55,0.22)', 1.2);
    drawText(ctx, this.battle.over ? 'LEAVE FIELD' : 'WITHDRAW', ex.x + ex.w / 2, ex.y + ex.h / 2 + 2, {
      font: FONTS.mono(20, 700),
      color: COLORS.textMuted,
      align: 'center',
      baseline: 'middle',
      letterSpacing: 2,
    });

    const pb = this.controls.pause;
    if (this.playing) {
      fillRoundRect(ctx, pb, 14, 'rgba(255,255,255,0.05)');
      strokeRoundRect(ctx, pb, 14, 'rgba(212,175,55,0.28)', 1.2);
    } else {
      ctx.save();
      ctx.shadowColor = 'rgba(212,175,55,0.4)';
      ctx.shadowBlur = 16;
      fillRoundRect(ctx, pb, 14, COLORS.gold);
      ctx.restore();
      fillRoundRect(ctx, pb, 14, COLORS.gold);
    }
    drawText(ctx, this.playing ? '❚❚  PAUSE' : '▶  PLAY', pb.x + pb.w / 2, pb.y + pb.h / 2 + 2, {
      font: FONTS.mono(22, 700),
      color: this.playing ? COLORS.text : COLORS.backdrop,
      align: 'center',
      baseline: 'middle',
      letterSpacing: 2,
    });

    for (const s of [
      { r: this.controls.speed1, label: '1×', value: 1 as Speed },
      { r: this.controls.speed2, label: '2×', value: 2 as Speed },
    ]) {
      const active = this.speed === s.value && this.playing;
      if (active) {
        fillRoundRect(ctx, s.r, 14, COLORS.gold);
      } else {
        fillRoundRect(ctx, s.r, 14, 'rgba(255,255,255,0.04)');
        strokeRoundRect(ctx, s.r, 14, 'rgba(212,175,55,0.2)', 1);
      }
      drawText(ctx, s.label, s.r.x + s.r.w / 2, s.r.y + s.r.h / 2 + 2, {
        font: FONTS.display(30, 700),
        color: active ? COLORS.backdrop : COLORS.textMuted,
        align: 'center',
        baseline: 'middle',
      });
    }

    // ---- Bottom strip: newest event, the timer, and living counts.
    const stripH = 108;
    const stripY = LOGICAL_HEIGHT - stripH;
    const strip = ctx.createLinearGradient(0, stripY - 20, 0, LOGICAL_HEIGHT);
    strip.addColorStop(0, 'rgba(8,13,30,0)');
    strip.addColorStop(0.35, 'rgba(8,13,30,0.92)');
    strip.addColorStop(1, 'rgba(7,12,28,1)');
    ctx.fillStyle = strip;
    ctx.fillRect(0, stripY - 20, LOGICAL_WIDTH, stripH + 20);
    ctx.fillStyle = 'rgba(212,175,55,0.18)';
    ctx.fillRect(0, stripY, LOGICAL_WIDTH, 1.5);

    if (this.battle.log[0]) {
      drawText(ctx, this.battle.log[0], 32, stripY + 40, {
        font: FONTS.body(20, 500),
        color: COLORS.textMuted,
        maxWidth: LOGICAL_WIDTH - 320,
      });
    }
    const alive = `${living(this.battle, 'player').length} vs ${living(this.battle, 'enemy').length}`;
    drawText(ctx, alive, LOGICAL_WIDTH - 32, stripY + 40, {
      font: FONTS.mono(20, 600),
      color: COLORS.textMuted,
      align: 'right',
      letterSpacing: 1.5,
    });
    drawText(ctx, `${Math.round(this.battle.elapsed)}s`, LOGICAL_WIDTH - 32, stripY + 76, {
      font: FONTS.mono(16, 600),
      color: 'rgba(143,160,190,0.6)',
      align: 'right',
      letterSpacing: 1.5,
    });

    // ---- Result overlay. Drawn over the field and the normal controls, with
    // its own exit button on top so the only way out is visible.
    if (this.battle.over) {
      ctx.fillStyle = 'rgba(6,11,26,0.9)';
      ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
      const win = this.battle.winner === 'player';
      drawText(ctx, win ? 'THE FIELD IS YOURS' : 'THE LINE BREAKS', LOGICAL_WIDTH / 2, LOGICAL_HEIGHT * 0.4, {
        font: FONTS.display(58, 700),
        color: win ? COLORS.goldBright : '#D98A8A',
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
      fillRoundRect(ctx, back, 59, this.pressed === 'exit' ? COLORS.goldBright : COLORS.gold);
      drawText(ctx, 'RETURN TO REPORT', back.x + back.w / 2, back.y + back.h / 2 + 2, {
        font: FONTS.display(28, 700),
        color: COLORS.backdrop,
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
