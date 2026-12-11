/**
 * ModeSelect — the fork: Free Mode (sandbox) and Story Mode (authored).
 * Free Mode opens a setup panel: year slider 8000 BCE–2026 CE and a win
 * condition, plus a "resume save" action when one exists.
 *
 * All interactive controls sit below the top 15% safe line, and the primary
 * actions live in the lower half so they stay under the thumb.
 */

import type { Scene, SceneHost } from '../core/router';
import {
  COLORS,
  FONTS,
  LOGICAL_HEIGHT,
  LOGICAL_WIDTH,
  TOP_SAFE_PX,
  type Rect,
} from '../core/theme';
import { drawParagraph, drawText, fillRoundRect, rectContains, roundRect, strokeRoundRect } from '../ui/draw';
import type { GameData } from '../data/schemas';
import type { WinCondition, WinKind } from '../game/state';
import { eraForYear } from '../game/rules';
import { hashSeed } from '../core/rng';
import { drawAtlasBackdrop } from '../ui/backdrop';

interface ModeCard {
  id: 'free' | 'story';
  title: string;
  kicker: string;
  copy: string;
  rect: Rect;
  accent: string;
}

export interface FreeSetup {
  year: number;
  win: WinCondition;
  playerCivId: string;
  /** True when the player starts a brand-new people with nothing. */
  founding: boolean;
  /** The historical people chosen, or null for a new realm. */
  civId: string | null;
}

export interface ModeSelectParams {
  /** New life: Free Play opens its setup, Story opens the figure list. */
  onFree(setup: FreeSetup): void;
  onStory(): void;
  /** Resume: the slot browser, already filtered to one mode. */
  onLoadFree(): void;
  onLoadStory(): void;
  /** Empty string means there is nothing to resume yet. */
  freeSaveLabel: string;
  storySaveLabel: string;
  /** Opens the forty-option settings sheet. */
  onSettings(): void;
  onLoadError(message: string): void;
  playerCivName: string;
}

/**
 * The slider spans the whole playable human story: 8000 BCE (first farming
 * towns and the rise of the Pharaohs) to 2026 CE. HistDate has no year zero,
 * so the step space skips it: 8000 BCE is step 0 and 1 CE is step 8000.
 */
export const SLIDER_MIN = -8000;
export const SLIDER_MAX = 2026;
export const BCE_STEPS = 8000;
/**
 * Last step: 1 CE is step 8000, so 2026 CE is step 8000 + 2025 = 10025.
 * The extra step the obvious formula gives would read 2027 CE.
 */
export const SLIDER_STEPS = BCE_STEPS + SLIDER_MAX - 1;

export function yearFromSliderStep(step: number): number {
  const i = Math.max(0, Math.min(SLIDER_STEPS, Math.round(step)));
  // 0..7999 -> -8000..-1 ; 8000.. -> 1..
  return i < BCE_STEPS ? i - BCE_STEPS : i - BCE_STEPS + 1;
}

export function sliderStepFromYear(year: number): number {
  const y = Math.max(SLIDER_MIN, Math.min(SLIDER_MAX, Math.round(year)));
  if (y === 0) return BCE_STEPS;
  return y < 0 ? y + BCE_STEPS : y + BCE_STEPS - 1;
}

const WIN_OPTIONS: Array<{ kind: WinKind; label: string; target: number; hint: string }> = [
  { kind: 'survive', label: 'Survive 50', target: 50, hint: 'Keep your realm alive' },
  { kind: 'regions', label: 'Hold 8 regions', target: 8, hint: 'Control eight regions' },
  { kind: 'population', label: '500 people', target: 500, hint: 'Grow your cities' },
];

export class ModeSelect implements Scene {
  readonly name = 'ModeSelect';
  private data: GameData;
  private cards: ModeCard[] = [];
  private pressed: string | null = null;
  private toast = '';
  private toastUntil = 0;
  private now = 0;
  private params: ModeSelectParams | null = null;
  private mode: 'select' | 'free' = 'select';

  // Free setup state
  private step = 0;
  private eraId = 'classical';
  private win: WinCondition = { kind: 'survive', target: 50 };
  private draggingSlider = false;
  /** Free Play is a two-step fork: choose a people, or found your own. */
  private freeStage: 'choice' | 'existing' | 'setup' = 'choice';
  private existingCivId: string | null = null;
  private choiceRects = { existing: { x: 0, y: 0, w: 0, h: 0 }, founding: { x: 0, y: 0, w: 0, h: 0 } };
  private civRects: Rect[] = [];
  private continueRect: Rect = { x: 0, y: 0, w: 0, h: 0 };

  // Cached rects
  private sliderTrack: Rect = { x: 0, y: 0, w: 0, h: 0 };
  private sliderKnob: Rect = { x: 0, y: 0, w: 0, h: 0 };
  private winRects: Rect[] = [];
  private startRect: Rect = { x: 0, y: 0, w: 0, h: 0 };
  private backRect: Rect = { x: 0, y: 0, w: 0, h: 0 };
  private settingsRect: Rect = { x: 0, y: 0, w: 0, h: 0 };
  private loadFreeRect: Rect = { x: 0, y: 0, w: 0, h: 0 };
  private loadStoryRect: Rect = { x: 0, y: 0, w: 0, h: 0 };

  constructor(_host: SceneHost, data: GameData) {
    this.data = data;
    this.step = sliderStepFromYear(-334);
    this.layout();
  }

  private laidOutFor = 0;

  reflow(): void {
    this.layout();
  }

  private layout(): void {
    this.laidOutFor = LOGICAL_HEIGHT;
    const gutter = 48;
    const panelTop = Math.round(LOGICAL_HEIGHT * 0.25);
    // The bottom row belongs to Load/Resume: New Game is the two big cards,
    // continuing is a smaller, separate pair of doors.
    const resumeH = 132;
    const resumeY = Math.round(LOGICAL_HEIGHT * 0.905) - resumeH;
    const panelBottom = resumeY - 30;
    const available = panelBottom - panelTop;
    const gap = 24;
    const cardH = Math.floor((available - gap) / 2);
    const stackTop = panelTop;
    const w = LOGICAL_WIDTH - gutter * 2;
    this.cards = [
      {
        id: 'free',
        kicker: 'FREE PLAY',
        title: 'Free Mode',
        copy: 'Pick any year from 8000 BCE to 2026 CE, choose a victory condition, and write your own history.',
        rect: { x: gutter, y: stackTop, w, h: cardH },
        accent: COLORS.gold,
      },
      {
        id: 'story',
        kicker: 'CAMPAIGN',
        title: 'Story Mode',
        copy: 'Live a real figure’s life from birth, season by season. At fate nodes, take the canon path or diverge.',
        rect: { x: gutter, y: stackTop + cardH + gap, w, h: cardH },
        accent: COLORS.gold,
      },
    ];

    // Setup geometry: everything from 44% down.
    const top = Math.round(LOGICAL_HEIGHT * 0.30);
    this.backRect = { x: 40, y: TOP_SAFE_PX + 18, w: 128, h: 68 };
    this.sliderTrack = { x: 72, y: top + 210, w: LOGICAL_WIDTH - 144, h: 12 };
    const knobX = this.sliderTrack.x + (this.step / SLIDER_STEPS) * this.sliderTrack.w;
    this.sliderKnob = { x: knobX - 34, y: this.sliderTrack.y - 28, w: 68, h: 68 };

    const chipGap = 16;
    const chipW = (LOGICAL_WIDTH - 96 - chipGap * (WIN_OPTIONS.length - 1)) / WIN_OPTIONS.length;
    this.winRects = WIN_OPTIONS.map((_, i) => ({
      x: 48 + i * (chipW + chipGap),
      y: top + 400,
      w: chipW,
      h: 108,
    }));

    this.startRect = { x: 48, y: LOGICAL_HEIGHT - 300, w: LOGICAL_WIDTH - 96, h: 118 };
    // Settings sits at the masthead's right on a tall phone. If the cards start
    // above that (a short window), lift it so it never covers a card.
    this.settingsRect = {
      x: LOGICAL_WIDTH - 48 - 176,
      y: Math.max(8, Math.min(272, stackTop - 94)),
      w: 176,
      h: 82,
    };
    const resumeW = (LOGICAL_WIDTH - 96 - 18) / 2;
    this.loadFreeRect = { x: 48, y: resumeY, w: resumeW, h: resumeH };
    this.loadStoryRect = { x: 48 + resumeW + 18, y: resumeY, w: resumeW, h: resumeH };

    // ---- Free Play fork: two tall cards, then a people grid.
    const forkTop = Math.round(LOGICAL_HEIGHT * 0.33);
    const forkH = 300;
    this.choiceRects = {
      existing: { x: 48, y: forkTop, w: LOGICAL_WIDTH - 96, h: forkH },
      founding: { x: 48, y: forkTop + forkH + 26, w: LOGICAL_WIDTH - 96, h: forkH },
    };
    const gridTop = Math.round(LOGICAL_HEIGHT * 0.315);
    const gw = (LOGICAL_WIDTH - 96 - 20) / 2;
    const gh = 186;
    this.civRects = this.data.civs.civs.map((_, i) => ({
      x: 48 + (i % 2) * (gw + 20),
      y: gridTop + Math.floor(i / 2) * (gh + 16),
      w: gw,
      h: gh,
    }));
    this.continueRect = { x: 48, y: LOGICAL_HEIGHT - 210, w: LOGICAL_WIDTH - 96, h: 112 };
  }

  enter(params?: unknown): void {
    this.pressed = null;
    this.toast = '';
    this.params = (params as ModeSelectParams) ?? null;
    this.mode = 'select';
    this.freeStage = 'choice';
    this.layout();
  }

  exit(): void {}

  update(dtMs: number): void {
    if (this.laidOutFor !== LOGICAL_HEIGHT) this.layout();
    this.now += dtMs;
    if (this.toast && this.now > this.toastUntil) this.toast = '';
  }

  private year(): number {
    return yearFromSliderStep(this.step);
  }

  private yearLabel(): string {
    const y = this.year();
    return y < 0 ? `${-y} BCE` : `${y} CE`;
  }

  private eraName(): string {
    return this.data.eras.eras.find((e) => e.id === this.eraId)?.name ?? this.eraId;
  }

  private setYearFromX(x: number): void {
    const t = Math.max(0, Math.min(1, (x - this.sliderTrack.x) / this.sliderTrack.w));
    this.step = Math.round(t * SLIDER_STEPS);
    this.eraId = eraForYear(this.data.eras, this.year());
    this.layout();
  }

  onPointer(ev: { type: string; x: number; y: number }): void {
    if (this.mode === 'free') {
      this.pointerFree(ev);
      return;
    }

    if (ev.type === 'down') {
      const hit = this.cards.find((c) => rectContains(c.rect, ev.x, ev.y));
      this.pressed = hit?.id ?? null;
      if (rectContains(this.loadFreeRect, ev.x, ev.y)) this.pressed = 'load:free';
      else if (rectContains(this.loadStoryRect, ev.x, ev.y)) this.pressed = 'load:story';
      else if (rectContains(this.settingsRect, ev.x, ev.y)) this.pressed = 'settings';
      return;
    }
    if (ev.type !== 'up') return;
    const hit = this.cards.find((c) => rectContains(c.rect, ev.x, ev.y));
    const was = this.pressed;
    this.pressed = null;
    if (was === 'settings' && rectContains(this.settingsRect, ev.x, ev.y)) {
      this.params?.onSettings();
      return;
    }
    if (was === 'load:free' && rectContains(this.loadFreeRect, ev.x, ev.y)) {
      if (this.params?.freeSaveLabel) this.params.onLoadFree();
      else this.flash('No saved realm yet — start a new game');
      return;
    }
    if (was === 'load:story' && rectContains(this.loadStoryRect, ev.x, ev.y)) {
      if (this.params?.storySaveLabel) this.params.onLoadStory();
      else this.flash('No saved life yet — choose a campaign');
      return;
    }
    if (!hit || hit.id !== was) return;

    if (hit.id === 'free') {
      this.mode = 'free';
      this.freeStage = 'choice';
      this.step = sliderStepFromYear(-334);
      this.eraId = eraForYear(this.data.eras, this.year());
      this.layout();
    } else {
      this.params?.onStory();
    }
  }

  /** Step 1: existing people, or found your own? */
  private pointerChoice(ev: { type: string; x: number; y: number }): void {
    if (ev.type === 'down') {
      if (rectContains(this.backRect, ev.x, ev.y)) this.pressed = 'back';
      else if (rectContains(this.choiceRects.existing, ev.x, ev.y)) this.pressed = 'choose:existing';
      else if (rectContains(this.choiceRects.founding, ev.x, ev.y)) this.pressed = 'choose:founding';
      return;
    }
    if (ev.type !== 'up') return;
    const was = this.pressed;
    this.pressed = null;
    if (was === 'back' && rectContains(this.backRect, ev.x, ev.y)) {
      this.mode = 'select';
      this.layout();
      return;
    }
    if (was === 'choose:existing' && rectContains(this.choiceRects.existing, ev.x, ev.y)) {
      this.freeStage = 'existing';
      this.layout();
      return;
    }
    if (was === 'choose:founding' && rectContains(this.choiceRects.founding, ev.x, ev.y)) {
      this.existingCivId = null;
      this.freeStage = 'setup';
      this.layout();
    }
  }

  /** Step 2: pick the people you will lead. */
  private pointerExisting(ev: { type: string; x: number; y: number }): void {
    if (ev.type === 'down') {
      if (rectContains(this.backRect, ev.x, ev.y)) this.pressed = 'back';
      else if (rectContains(this.continueRect, ev.x, ev.y)) this.pressed = 'continue';
      else {
        const i = this.civRects.findIndex((r) => rectContains(r, ev.x, ev.y));
        this.pressed = i >= 0 ? `civ:${i}` : null;
      }
      return;
    }
    if (ev.type !== 'up') return;
    const was = this.pressed;
    this.pressed = null;
    if (was === 'back' && rectContains(this.backRect, ev.x, ev.y)) {
      this.freeStage = 'choice';
      this.layout();
      return;
    }
    if (was?.startsWith('civ:')) {
      const i = Number(was.slice(4));
      const r = this.civRects[i];
      if (r && rectContains(r, ev.x, ev.y)) {
        const civ = this.data.civs.civs[i];
        if (civ) this.existingCivId = civ.id;
      }
      return;
    }
    if (was === 'continue' && this.existingCivId && rectContains(this.continueRect, ev.x, ev.y)) {
      this.freeStage = 'setup';
      this.layout();
    }
  }

  private pointerFree(ev: { type: string; x: number; y: number }): void {
    if (this.freeStage === 'choice') {
      this.pointerChoice(ev);
      return;
    }
    if (this.freeStage === 'existing') {
      this.pointerExisting(ev);
      return;
    }
    const trackHit = { x: this.sliderTrack.x - 20, y: this.sliderTrack.y - 44, w: this.sliderTrack.w + 40, h: 96 };
    if (ev.type === 'down') {
      if (rectContains(this.backRect, ev.x, ev.y)) {
        this.pressed = 'back';
        return;
      }
      if (rectContains(this.startRect, ev.x, ev.y)) {
        this.pressed = 'start';
        return;
      }
      if (rectContains(trackHit, ev.x, ev.y)) {
        this.draggingSlider = true;
        this.setYearFromX(ev.x);
        return;
      }
      const chip = this.winRects.findIndex((r) => rectContains(r, ev.x, ev.y));
      if (chip >= 0) {
        const opt = WIN_OPTIONS[chip]!;
        this.win = { kind: opt.kind, target: opt.target };
        this.pressed = `win:${opt.kind}`;
      }
      return;
    }
    if (ev.type === 'move') {
      if (this.draggingSlider) this.setYearFromX(ev.x);
      return;
    }
    // up
    const was = this.pressed;
    this.pressed = null;
    this.draggingSlider = false;
    if (was === 'back' && rectContains(this.backRect, ev.x, ev.y)) {
      this.freeStage = this.existingCivId ? 'existing' : 'choice';
      this.layout();
      return;
    }
    if (was === 'start' && rectContains(this.startRect, ev.x, ev.y)) {
      const seed = `free-${Math.floor(this.now).toString(36)}-${hashSeed(String(this.year())).toString(36)}`;
      const civ = this.existingCivId
        ? this.data.civs.civs.find((c) => c.id === this.existingCivId) ?? null
        : null;
      this.params?.onFree({
        year: this.year(),
        win: this.win,
        // An existing people keeps its own id so the historical seed gives it
        // its real capital and starting regions. A new people is a player civ.
        playerCivId: civ ? civ.id : `player-${seed.slice(-6)}`,
        founding: civ === null,
        civId: civ ? civ.id : null,
      });
      return;
    }
  }

  render(ctx: CanvasRenderingContext2D): void {
    const cx = LOGICAL_WIDTH / 2;
    // Faded ancient atlas under a navy wash. Real coastlines, buried deep
    // enough that they texture the glass rather than compete with it.
    drawAtlasBackdrop(ctx, this.data.world, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    // Slow gold dust. A pure function of the clock and the particle index, so
    // it drifts without state and never depends on Math.random.
    const t = this.now / 1000;
    for (let i = 0; i < 70; i++) {
      const seed = (i * 2654435761) % 4294967296;
      const px = (seed % 1080) + Math.sin(t * 0.16 + i) * 14;
      const py = ((seed >> 11) % LOGICAL_HEIGHT) + ((t * (6 + (i % 5))) % 260);
      const a = 0.05 + 0.16 * (0.5 + 0.5 * Math.sin(t * 0.5 + i * 1.7));
      ctx.fillStyle = `rgba(212,175,55,${a.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(px, py % LOGICAL_HEIGHT, i % 7 === 0 ? 2.2 : 1.3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Logo: royal gold, serif, wide-tracked. A hairline flourish above and a
    // small steel-blue strapline below keep it from reading as a plain title.
    // The masthead is authored for a tall phone (roughly 1,400 logical px and
    // up). On a short window it would sit under the first card, so the whole
    // block scales with the height and keeps its own clear band above the cards.
    const hs = Math.min(1, LOGICAL_HEIGHT / 1400);
    const ruleY = 96 * hs;
    ctx.save();
    ctx.strokeStyle = 'rgba(212,175,55,0.55)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cx - 210, ruleY);
    ctx.lineTo(cx - 34, ruleY);
    ctx.moveTo(cx + 34, ruleY);
    ctx.lineTo(cx + 210, ruleY);
    ctx.stroke();
    ctx.fillStyle = COLORS.gold;
    ctx.beginPath();
    ctx.moveTo(cx, ruleY - 8);
    ctx.lineTo(cx + 9, ruleY);
    ctx.lineTo(cx, ruleY + 8);
    ctx.lineTo(cx - 9, ruleY);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    drawText(ctx, 'STORIES OF EMPIRES', cx, 176 * hs, {
      font: FONTS.display(Math.max(30, 58 * hs), 700),
      color: COLORS.gold,
      align: 'center',
      letterSpacing: Math.max(2, 6 * hs),
      maxWidth: LOGICAL_WIDTH - 90,
    });
    drawText(ctx, 'ONE WORLD · THREE LAYERS · EVERY CENTURY', cx, 230 * hs, {
      font: FONTS.body(Math.max(12, 20 * hs), 500),
      color: COLORS.steelBright,
      align: 'center',
      letterSpacing: Math.max(1.4, 3.4 * hs),
      maxWidth: LOGICAL_WIDTH - 90,
    });

    if (this.mode === 'free') this.renderFree(ctx);
    else {
      for (const card of this.cards) this.drawCard(ctx, card);
      this.drawResumeRow(ctx);
      this.drawSettingsButton(ctx);
    }

    const footY = LOGICAL_HEIGHT * 0.955;
    const regions = this.data.world.regions.length;
    const figures = this.data.figures.figures.length;
    drawText(ctx, `${figures} FIGURES · ${regions} REGIONS · NO NETWORK`, cx, footY, {
      font: FONTS.mono(19),
      color: 'rgba(160,141,120,0.66)',
      align: 'center',
      letterSpacing: 2,
    });

    if (this.toast) this.drawToast(ctx);
  }

  /**
   * Resume, not Continue: each mode has its own fifteen slots plus an
   * autosave, so continuing is a choice of mode and then of slot.
   */
  private drawResumeRow(ctx: CanvasRenderingContext2D): void {
    const row: Array<[Rect, string, string, string]> = [
      [this.loadFreeRect, 'load:free', 'RESUME FREE PLAY', this.params?.freeSaveLabel ?? ''],
      [this.loadStoryRect, 'load:story', 'RESUME STORY', this.params?.storySaveLabel ?? ''],
    ];
    for (const [r, id, label, detail] of row) {
      const empty = detail.length === 0;
      const down = this.pressed === id;
      fillRoundRect(
        ctx,
        { ...r, y: r.y + (down ? 2 : 0) },
        18,
        empty ? 'rgba(14,22,42,0.6)' : 'rgba(24,36,64,0.85)',
      );
      strokeRoundRect(
        ctx,
        { ...r, y: r.y + (down ? 2 : 0) },
        18,
        empty ? 'rgba(120,138,170,0.16)' : 'rgba(212,175,55,0.5)',
        empty ? 1 : 1.4,
      );
      drawText(ctx, label, r.x + 20, r.y + 34 + (down ? 2 : 0), {
        font: FONTS.body(15, 700),
        color: empty ? 'rgba(163,176,198,0.7)' : COLORS.gold,
        letterSpacing: 1.6,
        maxWidth: r.w - 40,
      });
      drawText(ctx, empty ? 'Nothing saved yet' : detail, r.x + 20, r.y + 72 + (down ? 2 : 0), {
        font: FONTS.body(19, 500),
        color: empty ? 'rgba(163,176,198,0.78)' : 'rgba(226,219,204,0.92)',
        maxWidth: r.w - 40,
      });
      drawText(ctx, empty ? 'NEW GAME ABOVE' : '15 SLOTS + AUTOSAVE', r.x + 20, r.y + 104 + (down ? 2 : 0), {
        font: FONTS.body(12, 600),
        color: 'rgba(143,160,190,0.55)',
        letterSpacing: 1.2,
      });
    }
  }

  /** Top-right gear: settings are global, not tied to either mode. */
  private drawSettingsButton(ctx: CanvasRenderingContext2D): void {
    const r = this.settingsRect;
    const down = this.pressed === 'settings';
    fillRoundRect(ctx, { ...r, y: r.y + (down ? 2 : 0) }, 22, 'rgba(18,30,58,0.72)');
    strokeRoundRect(ctx, { ...r, y: r.y + (down ? 2 : 0) }, 22, 'rgba(120,138,170,0.22)', 1.2);
    // A labelled control, not a bare cog: the icon sits on the left and the
    // word beside it, so the target is unambiguous and never lands on art.
    const cx = r.x + 42;
    const cy = r.y + r.h / 2 + (down ? 2 : 0);
    ctx.save();
    ctx.strokeStyle = COLORS.gold;
    ctx.lineWidth = 2.2;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 10, cy + Math.sin(a) * 10);
      ctx.lineTo(cx + Math.cos(a) * 16, cy + Math.sin(a) * 16);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(cx, cy, 9, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, 3, 0, Math.PI * 2);
    ctx.fillStyle = COLORS.gold;
    ctx.fill();
    ctx.restore();
    drawText(ctx, 'Settings', r.x + 74, cy + 9, {
      font: FONTS.body(24, 600),
      color: COLORS.parchment,
    });
    drawText(ctx, '40 OPTIONS', r.x + r.w - 18, cy + 7, {
      font: FONTS.body(12, 700),
      color: 'rgba(159,174,199,0.6)',
      align: 'right',
      letterSpacing: 1.2,
    });
  }

  private flash(message: string): void {
    this.toast = message;
    this.toastUntil = this.now + 2400;
  }

  private renderFree(ctx: CanvasRenderingContext2D): void {
    if (this.freeStage === 'choice') this.renderFreeChoice(ctx);
    else if (this.freeStage === 'existing') this.renderCivList(ctx);
    else this.renderFreeSetup(ctx);
  }

  private drawBack(ctx: CanvasRenderingContext2D, label = '‹ BACK'): void {
    fillRoundRect(ctx, this.backRect, 14, this.pressed === 'back' ? COLORS.panelRaised : 'rgba(14,24,46,0.82)');
    strokeRoundRect(ctx, this.backRect, 14, 'rgba(212,175,55,0.3)', 1.5);
    drawText(ctx, label, this.backRect.x + 26, this.backRect.y + 42, {
      font: FONTS.body(22, 600),
      color: COLORS.text,
    });
  }

  /** Step 1: two doors — inherit a real people, or start from nothing. */
  private renderFreeChoice(ctx: CanvasRenderingContext2D): void {
    this.drawBack(ctx, '‹ MAIN MENU');
    const cx = LOGICAL_WIDTH / 2;
    // Anchor the heading to the cards rather than to a fixed y: the back button
    // is positioned from the safe area, and on a tall phone a fixed heading
    // landed on top of it.
    const headBase = this.choiceRects.existing.y;
    drawText(ctx, 'FREE PLAY', cx, headBase - 132, {
      font: FONTS.display(64, 700),
      color: COLORS.parchment,
      align: 'center',
      letterSpacing: 6,
    });
    drawText(ctx, 'TAKE UP AN EMPIRE THAT ALREADY EXISTS — OR FOUND ONE FROM NOTHING', cx, headBase - 86, {
      font: FONTS.body(19, 500),
      color: COLORS.textMuted,
      align: 'center',
      letterSpacing: 2,
      maxWidth: LOGICAL_WIDTH - 90,
    });

    const cards: Array<{ id: 'existing' | 'founding'; kicker: string; title: string; body: string; accent: string; pressed: string }> = [
      {
        id: 'existing',
        kicker: 'INHERIT',
        title: 'Choose an Existing Country',
        body: 'Lead Macedon, Rome, Egypt or another real power. You start with that people\u2019s era strength: people, treasury and lands already in place.',
        accent: COLORS.gold,
        pressed: 'choose:existing',
      },
      {
        id: 'founding',
        kicker: 'FOUND',
        title: 'Create a New Country',
        body: 'No people, no coin, no food. Send your band to neighbouring cities, spend seasons on the road and live off your supplies until they join you.',
        accent: COLORS.gold,
        pressed: 'choose:founding',
      },
    ];

    for (const c of cards) {
      const r = this.choiceRects[c.id];
      const down = this.pressed === c.pressed;
      fillRoundRect(ctx, { ...r, y: r.y + (down ? 3 : 0) }, 22, down ? 'rgba(34,27,20,0.98)' : 'rgba(20,16,12,0.96)');
      strokeRoundRect(ctx, r, 22, 'rgba(212,175,55,0.3)', 1.5);
      ctx.fillStyle = c.accent;
      ctx.fillRect(r.x, r.y, 7, r.h);
      drawText(ctx, c.kicker, r.x + 34, r.y + 46, {
        font: FONTS.mono(18, 700),
        color: c.accent,
        letterSpacing: 4,
      });
      drawText(ctx, c.title, r.x + 34, r.y + 106, {
        font: FONTS.display(40, 700),
        color: COLORS.parchment,
        maxWidth: r.w - 68,
      });
      drawParagraph(
        ctx,
        c.body,
        { x: r.x + 34, y: r.y + 150, w: r.w - 68, h: 96 },
        FONTS.body(21, 400),
        30,
        COLORS.textMuted,
      );
      drawText(ctx, 'SELECT  ›', r.x + 34, r.y + r.h - 26, {
        font: FONTS.mono(18, 700),
        color: c.accent,
        letterSpacing: 3,
      });
    }
  }

  /** Step 2: the peoples of the era, with their real opening strength. */
  private renderCivList(ctx: CanvasRenderingContext2D): void {
    this.drawBack(ctx);
    const cx = LOGICAL_WIDTH / 2;
    drawText(ctx, 'CHOOSE YOUR PEOPLE', cx, 300, {
      font: FONTS.display(54, 700),
      color: COLORS.parchment,
      align: 'center',
      letterSpacing: 4,
    });
    drawText(ctx, 'ERA STRENGTH — PEOPLE · TREASURY · LANDS', cx, 344, {
      font: FONTS.mono(17, 600),
      color: COLORS.textMuted,
      align: 'center',
      letterSpacing: 2,
    });

    this.data.civs.civs.forEach((civ, i) => {
      const r = this.civRects[i];
      if (!r) return;
      const selected = this.existingCivId === civ.id;
      const down = this.pressed === `civ:${i}`;
      fillRoundRect(ctx, { ...r, y: r.y + (down ? 2 : 0) }, 18, selected ? 'rgba(212,175,55,0.14)' : 'rgba(18,29,52,0.82)');
      strokeRoundRect(ctx, r, 18, selected ? COLORS.gold : 'rgba(212,175,55,0.26)', selected ? 2.5 : 1.2);
      // Civ colour tab, so the roster reads like a legend on a map.
      ctx.fillStyle = civ.color;
      ctx.fillRect(r.x, r.y, r.w, 5);
      drawText(ctx, civ.name.toUpperCase(), r.x + 18, r.y + 48, {
        font: FONTS.display(25, 700),
        color: selected ? COLORS.goldBright : COLORS.parchment,
        maxWidth: r.w - 36,
      });
      drawText(ctx, `POP ${civ.start.population}  ·  COIN ${civ.start.coin}`, r.x + 18, r.y + 88, {
        font: FONTS.mono(17, 600),
        color: COLORS.textMuted,
        letterSpacing: 1,
      });
      drawText(ctx, `FOOD ${civ.start.food}  ·  MEN ${civ.start.manpower}  ·  ${civ.start.regions} REG`, r.x + 18, r.y + 116, {
        font: FONTS.mono(15, 500),
        color: 'rgba(160,141,120,0.9)',
        letterSpacing: 0.5,
      });
      drawParagraph(
        ctx,
        civ.start.note,
        { x: r.x + 18, y: r.y + 142, w: r.w - 36, h: 40 },
        FONTS.body(16, 400),
        20,
        'rgba(190,172,150,0.85)',
      );
    });

    const ready = this.existingCivId !== null;
    const r = this.continueRect;
    fillRoundRect(ctx, r, 16, ready ? (this.pressed === 'continue' ? COLORS.goldBright : COLORS.gold) : 'rgba(255,255,255,0.04)');
    strokeRoundRect(ctx, r, 16, ready ? COLORS.gold : 'rgba(212,175,55,0.3)', 1.5);
    drawText(ctx, ready ? 'CONTINUE' : 'PICK A PEOPLE', r.x + r.w / 2, r.y + r.h / 2 + 2, {
      font: FONTS.display(30, 700),
      color: ready ? COLORS.ink : COLORS.textMuted,
      align: 'center',
      baseline: 'middle',
      letterSpacing: 3,
    });
  }

  private renderFreeSetup(ctx: CanvasRenderingContext2D): void {
    const top = Math.round(LOGICAL_HEIGHT * 0.30);
    const cx = LOGICAL_WIDTH / 2;

    // Back
    fillRoundRect(ctx, this.backRect, 14, this.pressed === 'back' ? COLORS.panelRaised : 'rgba(14,24,46,0.82)');
    strokeRoundRect(ctx, this.backRect, 14, 'rgba(212,175,55,0.3)', 1.5);
    drawText(ctx, '‹ BACK', this.backRect.x + 26, this.backRect.y + 42, {
      font: FONTS.body(22, 600),
      color: COLORS.text,
    });

    drawText(ctx, 'FREE MODE SETUP', 48, top - 40, {
      font: FONTS.mono(20, 600),
      color: COLORS.gold,
      letterSpacing: 4,
    });

    // ---- Year
    drawText(ctx, 'START YEAR', 48, top + 42, {
      font: FONTS.mono(19, 600),
      color: COLORS.textMuted,
      letterSpacing: 3,
    });
    drawText(ctx, this.yearLabel(), cx, top + 130, {
      font: FONTS.display(76, 700),
      color: COLORS.parchment,
      align: 'center',
    });
    drawText(ctx, this.eraName().toUpperCase(), cx, top + 172, {
      font: FONTS.mono(20, 600),
      color: COLORS.gold,
      align: 'center',
      letterSpacing: 3,
    });

    // Slider: a thin gold rule, not a chunky track. Spent length is bright
    // gold, the remainder is the same gold at low alpha, and the thumb is a
    // solid gold disc with a soft halo.
    const t = this.sliderTrack;
    const midY = t.y + t.h / 2;
    fillRoundRect(ctx, { x: t.x, y: midY - 2, w: t.w, h: 4 }, 2, 'rgba(212,175,55,0.20)');
    fillRoundRect(ctx, { x: t.x, y: midY - 2, w: (t.w * this.step) / SLIDER_STEPS, h: 4 }, 2, COLORS.gold);
    for (const era of this.data.eras.eras) {
      const step = sliderStepFromYear(era.startYear);
      const x = t.x + (step / SLIDER_STEPS) * t.w;
      ctx.strokeStyle = 'rgba(212,175,55,0.35)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x, midY - 14);
      ctx.lineTo(x, midY + 14);
      ctx.stroke();
    }
    const knob = this.sliderKnob;
    const kx = knob.x + knob.w / 2;
    const ky = knob.y + knob.h / 2;
    ctx.save();
    ctx.shadowColor = 'rgba(212,175,55,0.6)';
    ctx.shadowBlur = 22;
    ctx.beginPath();
    ctx.arc(kx, ky, 27, 0, Math.PI * 2);
    ctx.fillStyle = COLORS.gold;
    ctx.fill();
    ctx.restore();
    ctx.beginPath();
    ctx.arc(kx, ky, 27, 0, Math.PI * 2);
    ctx.fillStyle = COLORS.gold;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(kx, ky, 10, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(10,17,40,0.55)';
    ctx.fill();
    drawText(ctx, '8000 BCE', t.x, t.y + 62, { font: FONTS.mono(17), color: COLORS.textMuted });
    drawText(ctx, '2026 CE', t.x + t.w, t.y + 62, {
      font: FONTS.mono(17),
      color: COLORS.textMuted,
      align: 'right',
    });

    // ---- Win condition
    drawText(ctx, 'VICTORY CONDITION', 48, top + 358, {
      font: FONTS.mono(19, 600),
      color: COLORS.textMuted,
      letterSpacing: 3,
    });
    WIN_OPTIONS.forEach((opt, i) => {
      const r = this.winRects[i]!;
      const active = this.win.kind === opt.kind;
      const radius = r.h / 2;
      // Pill tabs. The selected one is solid gold with navy type; the rest are
      // glass with a gold hairline so the row still belongs to the palette.
      if (active) {
        ctx.save();
        ctx.shadowColor = 'rgba(212,175,55,0.35)';
        ctx.shadowBlur = 16;
        fillRoundRect(ctx, r, radius, COLORS.gold);
        ctx.restore();
        fillRoundRect(ctx, r, radius, COLORS.gold);
      } else {
        fillRoundRect(ctx, r, radius, 'rgba(22,35,61,0.72)');
        strokeRoundRect(ctx, r, radius, 'rgba(212,175,55,0.28)', 1.5);
      }
      drawText(ctx, opt.label, r.x + r.w / 2, r.y + 46, {
        font: FONTS.body(21, 700),
        color: active ? COLORS.backdrop : COLORS.text,
        align: 'center',
        maxWidth: r.w - 22,
      });
      drawText(ctx, opt.hint, r.x + r.w / 2, r.y + 80, {
        font: FONTS.body(16),
        color: active ? 'rgba(10,17,40,0.68)' : COLORS.textMuted,
        align: 'center',
        maxWidth: r.w - 18,
      });
    });

    drawParagraph(
      ctx,
      'Eight rival peoples already hold capitals. Unclaimed land is free to take; their cities are not.',
      { x: 48, y: top + 540, w: LOGICAL_WIDTH - 96, h: 100 },
      FONTS.body(23),
      32,
      COLORS.textMuted,
    );

    // Start: one large gold pill, per the brief.
    const sr = this.startRect;
    const y = sr.y + (this.pressed === 'start' ? 3 : 0);
    const radius = sr.h / 2;
    ctx.save();
    ctx.shadowColor = 'rgba(212,175,55,0.42)';
    ctx.shadowBlur = 26;
    ctx.shadowOffsetY = 8;
    fillRoundRect(ctx, { x: sr.x, y, w: sr.w, h: sr.h }, radius, this.pressed === 'start' ? COLORS.goldBright : COLORS.gold);
    ctx.restore();
    fillRoundRect(ctx, { x: sr.x, y, w: sr.w, h: sr.h }, radius, this.pressed === 'start' ? COLORS.goldBright : COLORS.gold);
    drawText(ctx, 'BEGIN', cx, y + 52, {
      font: FONTS.display(42, 700),
      color: COLORS.backdrop,
      align: 'center',
      letterSpacing: 10,
    });
    drawText(ctx, `${this.yearLabel()} · ${this.eraName()} · ${this.win.kind === 'sandbox' ? 'No win condition' : 'Victory enabled'}`, cx, y + 88, {
      font: FONTS.body(19, 600),
      color: 'rgba(35,26,18,0.72)',
      align: 'center',
    });
  }

  private drawCard(ctx: CanvasRenderingContext2D, card: ModeCard): void {
    // Idle breath: a two-pixel float and a warm top sheen. Enough to feel
    // alive without turning the menu into a carousel.
    const breathe = Math.sin(this.now / 1400 + (card.id === 'story' ? 1.6 : 0)) * 1.5;
    const isPressed = this.pressed === card.id;
    const r = card.rect;
    const y = r.y + (isPressed ? 4 : 0) + breathe;

    fillRoundRect(ctx, { x: r.x + 6, y: r.y + 14, w: r.w, h: r.h }, 28, 'rgba(0,0,0,0.45)');

    // Glassmorphism: navy at ~65% over the atlas, a warm top sheen, and a
    // gold hairline edge. No blur filter: on canvas it is simulated by layer
    // translucency, which is cheaper and keeps the coastlines legible.
    ctx.save();
    roundRect(ctx, { x: r.x, y, w: r.w, h: r.h }, 28);
    const grad = ctx.createLinearGradient(r.x, y, r.x, y + r.h);
    grad.addColorStop(0, 'rgba(30,45,80,0.74)');
    grad.addColorStop(1, 'rgba(13,22,44,0.68)');
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.clip();
    const sheen = ctx.createLinearGradient(0, y, 0, y + 110);
    sheen.addColorStop(0, 'rgba(255,255,255,0.07)');
    sheen.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(r.x, y, r.w, 110);
    ctx.restore();
    strokeRoundRect(
      ctx,
      { x: r.x, y, w: r.w, h: r.h },
      28,
      isPressed ? COLORS.goldBright : 'rgba(212,175,55,0.34)',
      isPressed ? 2 : 1.5,
    );

    ctx.save();
    roundRect(ctx, { x: r.x, y, w: r.w, h: r.h }, 28);
    ctx.clip();
    // The gold left border the brief asks for, with just enough glow to lift
    // the card off the map behind it.
    ctx.shadowColor = 'rgba(212,175,55,0.5)';
    ctx.shadowBlur = 18;
    ctx.fillStyle = COLORS.gold;
    ctx.fillRect(r.x, y, 7, r.h);
    ctx.shadowBlur = 0;

    ctx.translate(r.x + r.w - 150, y + r.h / 2);
    ctx.strokeStyle = card.accent;
    ctx.globalAlpha = 0.16;
    ctx.lineWidth = 3;
    if (card.id === 'free') {
      for (let ring = 1; ring <= 3; ring++) {
        ctx.beginPath();
        ctx.arc(0, 0, ring * 44, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(0, -120);
      ctx.lineTo(0, 120);
      ctx.moveTo(-120, 0);
      ctx.lineTo(120, 0);
      ctx.stroke();
    } else {
      const pts = 5;
      ctx.beginPath();
      for (let i = 0; i < pts * 2; i++) {
        const rad = i % 2 === 0 ? 104 : 44;
        const a = (i / (pts * 2)) * Math.PI * 2 - Math.PI / 2;
        const px = Math.cos(a) * rad;
        const py = Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
    }
    ctx.restore();

    const textX = r.x + 52;
    const textW = r.w - 260;

    // A short window (a desktop browser in this portrait app) leaves each card
    // barely 100px tall. The tall-card layout would paint the title past the
    // card and over its neighbour, so below 300px the body copy is dropped and
    // every element is placed as a fraction of the card's own height.
    if (r.h < 300) {
      const kickerSize = Math.max(13, Math.min(20, Math.round(r.h * 0.11)));
      const titleSize = Math.max(22, Math.min(44, Math.round(r.h * 0.3)));
      drawText(ctx, card.kicker, textX, y + r.h * 0.28, {
        font: FONTS.mono(kickerSize, 600),
        color: card.id === 'story' ? COLORS.steelBright : COLORS.gold,
        letterSpacing: 4,
        maxWidth: textW,
      });
      drawText(ctx, card.title, textX, y + r.h * 0.62, {
        font: FONTS.display(titleSize, 700),
        color: COLORS.parchment,
        maxWidth: textW,
      });
      drawText(ctx, card.id === 'free' ? 'BUILD A REALM ›' : 'ENTER CAMPAIGN ›', textX, y + r.h * 0.9, {
        font: FONTS.body(Math.max(12, Math.min(18, Math.round(r.h * 0.1))), 700),
        color: card.accent,
        letterSpacing: 2,
        maxWidth: textW,
      });
      return;
    }

    drawText(ctx, card.kicker, textX, y + 78, {
      font: FONTS.mono(21, 600),
      color: card.id === 'story' ? COLORS.steelBright : COLORS.gold,
      letterSpacing: 5,
    });
    drawText(ctx, card.title, textX, y + 152, {
      font: FONTS.display(56, 700),
      color: COLORS.parchment,
    });
    drawParagraph(
      ctx,
      card.copy,
      { x: textX, y: y + 192, w: textW, h: r.h - 250 },
      FONTS.body(28),
      36,
      COLORS.textMuted,
    );

    const ctaY = y + r.h - 54;
    drawText(ctx, card.id === 'free' ? 'BUILD A REALM' : 'ENTER CAMPAIGN', textX, ctaY, {
      font: FONTS.body(24, 700),
      color: card.accent,
      letterSpacing: 2,
    });
    drawText(ctx, '›', textX + (card.id === 'free' ? 300 : 300), ctaY, {
      font: FONTS.display(36, 400),
      color: card.accent,
    });
  }

  private drawToast(ctx: CanvasRenderingContext2D): void {
    const w = LOGICAL_WIDTH - 140;
    const r = { x: 70, y: LOGICAL_HEIGHT * 0.86, w, h: 96 };
    fillRoundRect(ctx, r, 16, 'rgba(166,41,58,0.94)');
    drawText(ctx, this.toast.slice(0, 78), r.x + 28, r.y + 36, {
      font: FONTS.body(25, 500),
      color: '#fff',
      maxWidth: w - 56,
    });
    drawText(ctx, 'Milestone 5 unlocks the campaign engine.', r.x + 28, r.y + 70, {
      font: FONTS.body(20),
      color: 'rgba(255,255,255,0.75)',
      maxWidth: w - 56,
    });
  }
}
