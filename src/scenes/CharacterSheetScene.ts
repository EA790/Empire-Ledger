/**
 * Free Play character sheet: choose one talent and five traits.
 *
 * This is the only place a player builds a person. Story Mode runs from fixed
 * historical identities (game/profiles.ts), so nothing here leaks into it.
 *
 * Presentation follows the brief: a premium RPG sheet rather than a settings
 * form. Playfair for names, Inter for descriptions, gold borders on chosen
 * items, dark grey on the rest, a deep-navy ground with slow drifting motes,
 * and eased transitions when a choice is made. The layout is drawn on the same
 * Canvas 2D surface as the rest of the game.
 */

import type { PointerEventLike, Scene, SceneHost } from '../core/router';
import {
  COLORS,
  FONTS,
  LOGICAL_HEIGHT,
  LOGICAL_WIDTH,
  TOP_SAFE_PX,
  type Rect,
} from '../core/theme';
import {
  FREE_ENDINGS,
  STAT_KEYS,
  STAT_LABELS,
  TALENTS,
  TALENT_CHOICES,
  TRAITS,
  TRAIT_CHOICES,
  canReach,
  formatMod,
  modsOf,
  setTalent,
  sheetGap,
  statsFor,
  toggleTrait,
  emptySheet,
  type CharacterSheet,
  type ModKey,
  type Trait,
  type Talent,
} from '../game/talents';
import { drawAtlasBackdrop } from '../ui/backdrop';
import { drawText, fillRoundRect, rectContains, strokeRoundRect, wrapText } from '../ui/draw';
import type { GameData } from '../data/schemas';

export interface CharacterSheetParams {
  onBack: () => void;
  onBegin(sheet: CharacterSheet): void;
  /** Carry a sheet back in when returning from the map. */
  sheet?: CharacterSheet;
  /** Free Play founder's name, shown on the sheet so the person has an identity. */
  founder?: { first: string; middle: string; last: string };
}

type Tab = 'talent' | 'traits' | 'destiny';

interface CardHit {
  rect: Rect;
  kind: 'talent' | 'trait' | 'ending';
  id: string;
}

const GUTTER = 40;
const CARD_W = LOGICAL_WIDTH - GUTTER * 2;
/** Hit rects grow by this much so the sheet is comfortable to tap. */
const HIT_PAD = 6;

function easeOut(t: number): number {
  return 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 3);
}

export class CharacterSheetScene implements Scene {
  readonly name = 'CharacterSheetScene';

  private data: GameData;
  private params: CharacterSheetParams | null = null;
  private sheet: CharacterSheet = emptySheet();
  private tab: Tab = 'talent';
  private scroll = 0;
  private maxScroll = 0;
  private dragging = false;
  private moved = false;
  private dragFrom = 0;
  private dragStart = 0;
  private velocity = 0;
  private pressed: string | null = null;
  private now = 0;
  private lastLayoutFor = 0;
  private hits: CardHit[] = [];
  private backRect: Rect = { x: 0, y: 0, w: 0, h: 0 };
  private beginRect: Rect = { x: 0, y: 0, w: 0, h: 0 };
  private tabRects: Array<{ tab: Tab; rect: Rect }> = [];
  private listTop = 0;
  private listBottom = 0;
  /** Per-item animation clock, keyed by id, for the selection transition. */
  private anim = new Map<string, number>();
  private lastStats: ReturnType<typeof statsFor> | null = null;
  private founder: CharacterSheetParams['founder'] | null = null;

  constructor(_host: SceneHost, data: GameData) {
    this.data = data;
  }

  enter(params?: unknown): void {
    this.params = (params as CharacterSheetParams) ?? null;
    if (this.params?.sheet) this.sheet = this.params.sheet;
    this.founder = this.params?.founder ?? null;
    this.now = 0;
    this.scroll = 0;
    this.velocity = 0;
    this.pressed = null;
    this.tab = 'talent';
    this.hits = [];
    this.anim.clear();
    this.lastStats = statsFor(this.sheet);
    this.layout();
    if (typeof window !== 'undefined') {
      window.addEventListener('wheel', this.onWheel, { passive: false });
    }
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
    this.beginRect = { x: GUTTER, y: LOGICAL_HEIGHT - 132, w: CARD_W, h: 104 };
    this.listTop = top + 300;
    this.listBottom = this.beginRect.y - 22;

    const tabW = (CARD_W - 16) / 3;
    this.tabRects = [
      { tab: 'talent', rect: { x: GUTTER, y: top + 226, w: tabW, h: 62 } },
      { tab: 'traits', rect: { x: GUTTER + tabW + 8, y: top + 226, w: tabW, h: 62 } },
      { tab: 'destiny', rect: { x: GUTTER + (tabW + 8) * 2, y: top + 226, w: tabW, h: 62 } },
    ];
    this.buildHits();
  }

  private buildHits(): void {
    this.hits = [];
    const gap = 12;
    let y = this.listTop - this.scroll;

    if (this.tab === 'talent') {
      const w = (CARD_W - gap) / 2;
      TALENTS.forEach((talent, i) => {
        const col = i % 2;
        const row = Math.floor(i / 2);
        this.hits.push({
          kind: 'talent',
          id: talent.id,
          rect: { x: GUTTER + col * (w + gap), y: y + row * 182, w, h: 170 },
        });
      });
      y += Math.ceil(TALENTS.length / 2) * 182;
    } else if (this.tab === 'traits') {
      const w = (CARD_W - gap) / 2;
      TRAITS.forEach((trait, i) => {
        const col = i % 2;
        const row = Math.floor(i / 2);
        this.hits.push({
          kind: 'trait',
          id: trait.id,
          rect: { x: GUTTER + col * (w + gap), y: y + row * 158, w, h: 146 },
        });
      });
      y += Math.ceil(TRAITS.length / 2) * 158;
    } else {
      FREE_ENDINGS.forEach((ending, i) => {
        this.hits.push({
          kind: 'ending',
          id: ending.id,
          rect: { x: GUTTER, y: y + i * 132, w: CARD_W, h: 120 },
        });
      });
      y += FREE_ENDINGS.length * 132;
    }

    this.maxScroll = Math.max(0, y - (this.listBottom - this.listTop));
    this.scroll = Math.max(0, Math.min(this.maxScroll, this.scroll));
  }

  private onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    this.scroll = Math.max(0, Math.min(this.maxScroll, this.scroll + e.deltaY * 1.4));
    this.buildHits();
  };

  update(dtMs: number): void {
    this.now += dtMs;
    if (this.lastLayoutFor !== LOGICAL_HEIGHT) this.layout();

    for (const [id, t] of this.anim) {
      const next = t + dtMs;
      if (next > 320) this.anim.delete(id);
      else this.anim.set(id, next);
    }

    if (!this.dragging) {
      if (this.scroll < 0 || this.scroll > this.maxScroll) {
        const target = this.scroll < 0 ? 0 : this.maxScroll;
        this.scroll += (target - this.scroll) * Math.min(1, (dtMs / 16.667) * 0.18);
        this.velocity = 0;
      } else if (Math.abs(this.velocity) > 0.02) {
        this.scroll = Math.max(0, Math.min(this.maxScroll, this.scroll + this.velocity * (dtMs / 16.667)));
        this.velocity *= 0.92;
        this.buildHits();
      }
    }
  }

  onBack(): boolean {
    this.params?.onBack();
    return true;
  }

  onPointer(ev: PointerEventLike): void {
    if (ev.type === 'down') {
      this.dragging = true;
      this.moved = false;
      this.dragFrom = ev.y;
      this.dragStart = this.scroll;
      this.velocity = 0;
      if (rectContains(this.backRect, ev.x, ev.y)) {
        this.pressed = 'back';
        this.dragging = false;
        return;
      }
      if (rectContains(this.beginRect, ev.x, ev.y)) {
        this.pressed = 'begin';
        this.dragging = false;
        return;
      }
      const tab = this.tabRects.find((t) => rectContains(t.rect, ev.x, ev.y));
      if (tab) {
        this.pressed = `tab:${tab.tab}`;
        this.dragging = false;
        return;
      }
      const hit = this.hits.find((h) => rectContains(inflate(h.rect, HIT_PAD), ev.x, ev.y));
      this.pressed = hit ? `${hit.kind}:${hit.id}` : null;
      return;
    }

    if (ev.type === 'move') {
      if (!this.dragging) return;
      const dy = ev.y - this.dragFrom;
      if (Math.abs(dy) > 8) this.moved = true;
      const raw = this.dragStart - dy;
      // Rubber band past both ends.
      if (raw < 0) this.scroll = raw * 0.32;
      else if (raw > this.maxScroll) this.scroll = this.maxScroll + (raw - this.maxScroll) * 0.32;
      else this.scroll = raw;
      this.velocity = -dy / 8;
      this.buildHits();
      return;
    }

    if (ev.type !== 'up') {
      this.dragging = false;
      return;
    }
    this.dragging = false;
    const was = this.pressed;
    this.pressed = null;
    if (this.moved) return;

    if (was === 'back' && rectContains(this.backRect, ev.x, ev.y)) {
      this.params?.onBack();
      return;
    }
    if (was === 'begin' && rectContains(this.beginRect, ev.x, ev.y)) {
      if (sheetGap(this.sheet) === null) this.params?.onBegin(this.sheet);
      else this.flashMissing(ev.x, ev.y);
      return;
    }
    if (was?.startsWith('tab:')) {
      const tab = was.slice(4) as Tab;
      if (this.tab !== tab) {
        this.tab = tab;
        this.scroll = 0;
        this.velocity = 0;
        this.layout();
      }
      return;
    }

    const hit = was ? this.hits.find((h) => `${h.kind}:${h.id}` === was) : undefined;
    if (!hit || !rectContains(inflate(hit.rect, HIT_PAD), ev.x, ev.y)) return;

    if (hit.kind === 'talent') {
      const before = this.sheet.talent;
      this.sheet = setTalent(this.sheet, hit.id);
      if (before && before !== this.sheet.talent) this.anim.set(`talent:${before}`, 0);
      this.anim.set(`talent:${hit.id}`, 0);
    } else if (hit.kind === 'trait') {
      const before = this.sheet.traits.includes(hit.id);
      this.sheet = toggleTrait(this.sheet, hit.id);
      const after = this.sheet.traits.includes(hit.id);
      if (before !== after) this.anim.set(`trait:${hit.id}`, 0);
    } else {
      this.tab = 'talent';
      this.scroll = 0;
      this.layout();
    }
    this.lastStats = statsFor(this.sheet);
    this.buildHits();
  }

  private flashMissing(x: number, y: number): void {
    void x;
    void y;
    // The footer already states the gap; a shake would be noise on a phone.
  }

  // ------------------------------------------------------------------ render

  render(ctx: CanvasRenderingContext2D): void {
    drawAtlasBackdrop(ctx, this.data.world, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    // Deep navy ground, warmer at the crown so the sheet has a lit top.
    const ground = ctx.createLinearGradient(0, 0, 0, LOGICAL_HEIGHT);
    ground.addColorStop(0, 'rgba(18,30,58,0.97)');
    ground.addColorStop(0.42, 'rgba(10,17,40,0.98)');
    ground.addColorStop(1, 'rgba(6,11,26,1)');
    ctx.fillStyle = ground;
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    this.drawMotes(ctx);

    this.drawHeader(ctx);
    this.drawTabs(ctx);
    this.drawStatsBar(ctx);

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, this.listTop - 10, LOGICAL_WIDTH, this.listBottom - this.listTop + 10);
    ctx.clip();
    for (const hit of this.hits) {
      const y = hit.rect.y;
      if (y > this.listBottom + 20 || y + hit.rect.h < this.listTop - 40) continue;
      if (hit.kind === 'talent') {
        const talent = TALENTS.find((t) => t.id === hit.id);
        if (talent) this.drawTalentCard(ctx, talent, { ...hit.rect, y });
      } else if (hit.kind === 'trait') {
        const trait = TRAITS.find((t) => t.id === hit.id);
        if (trait) this.drawTraitCard(ctx, trait, { ...hit.rect, y });
      } else {
        const ending = FREE_ENDINGS.find((e) => e.id === hit.id);
        if (ending) this.drawEndingCard(ctx, { ...hit.rect, y }, ending, hit.id);
      }
    }
    ctx.restore();

    this.drawScrollHint(ctx);
    this.drawFooter(ctx);
  }

  private drawMotes(ctx: CanvasRenderingContext2D): void {
    const t = this.now / 1000;
    ctx.save();
    for (let i = 0; i < 54; i++) {
      const seed = (i * 2654435761) % 4294967296;
      const drift = Math.sin(t * 0.25 + i * 1.7) * 16;
      const px = (seed % 1080) + drift;
      const py = ((seed >> 11) % LOGICAL_HEIGHT) - ((t * (7 + (i % 4))) % 240) + 240;
      const a = 0.06 + 0.18 * (0.5 + 0.5 * Math.sin(t * 0.6 + i));
      ctx.fillStyle = `rgba(212,175,55,${a.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(px, (py + LOGICAL_HEIGHT) % LOGICAL_HEIGHT, i % 9 === 0 ? 2.4 : 1.3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawHeader(ctx: CanvasRenderingContext2D): void {
    const r = this.backRect;
    const down = this.pressed === 'back';
    fillRoundRect(ctx, { ...r, y: r.y + (down ? 3 : 0) }, 48, 'rgba(18,30,58,0.72)');
    strokeRoundRect(ctx, { ...r, y: r.y + (down ? 3 : 0) }, 48, 'rgba(124,155,201,0.22)', 1.2);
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

    drawText(ctx, 'YOUR CHARACTER', GUTTER, r.y + 40, {
      font: FONTS.body(16, 700),
      color: COLORS.gold,
      letterSpacing: 2.6,
    });
    const named = this.founder
      ? [this.founder.first, this.founder.middle, this.founder.last].filter(Boolean).join(' ')
      : '';
    drawText(ctx, named || 'The person you bring to history', GUTTER, r.y + 84, {
      font: FONTS.display(named ? 42 : 38, 700),
      color: COLORS.parchment,
      maxWidth: CARD_W - 130,
    });
  }

  private drawTabs(ctx: CanvasRenderingContext2D): void {
    for (const { tab, rect } of this.tabRects) {
      const active = this.tab === tab;
      const down = this.pressed === `tab:${tab}`;
      fillRoundRect(
        ctx,
        { ...rect, y: rect.y + (down ? 2 : 0) },
        18,
        active ? 'rgba(212,175,55,0.14)' : 'rgba(22,32,54,0.72)',
      );
      strokeRoundRect(
        ctx,
        { ...rect, y: rect.y + (down ? 2 : 0) },
        18,
        active ? 'rgba(212,175,55,0.75)' : 'rgba(120,138,170,0.2)',
        active ? 1.8 : 1,
      );
      const label =
        tab === 'talent' ? 'TALENT' : tab === 'traits' ? 'TRAITS' : 'DESTINY';
      const count =
        tab === 'talent'
          ? `${this.sheet.talent ? 1 : 0}/${TALENT_CHOICES}`
          : tab === 'traits'
            ? `${this.sheet.traits.length}/${TRAIT_CHOICES}`
            : '';
      drawText(ctx, label, rect.x + rect.w / 2, rect.y + 30, {
        font: FONTS.body(17, 700),
        color: active ? COLORS.goldBright : 'rgba(143,160,190,0.85)',
        align: 'center',
        letterSpacing: 1.8,
      });
      if (count) {
        drawText(ctx, count, rect.x + rect.w / 2, rect.y + 51, {
          font: FONTS.body(13, 600),
          color: active ? 'rgba(232,226,212,0.85)' : 'rgba(143,160,190,0.55)',
          align: 'center',
          letterSpacing: 0.8,
        });
      }
    }
  }

  private drawStatsBar(ctx: CanvasRenderingContext2D): void {
    const stats = statsFor(this.sheet);
    const previous = this.lastStats ?? stats;
    const y = this.tabRects[0]!.rect.y - 76;
    const gap = 8;
    const w = (CARD_W - gap * 4) / 5;
    STAT_KEYS.forEach((key, i) => {
      const x = GUTTER + i * (w + gap);
      const changed = stats[key] !== previous[key];
      const delta = stats[key] - (previous[key] ?? stats[key]);
      fillRoundRect(ctx, { x, y, w, h: 62 }, 14, changed ? 'rgba(212,175,55,0.14)' : 'rgba(16,27,52,0.78)');
      strokeRoundRect(
        ctx,
        { x, y, w, h: 62 },
        14,
        changed ? 'rgba(212,175,55,0.5)' : 'rgba(120,138,170,0.16)',
        1,
      );
      drawText(ctx, STAT_LABELS[key].toUpperCase(), x + 10, y + 22, {
        font: FONTS.body(11, 700),
        color: 'rgba(143,160,190,0.9)',
        letterSpacing: 0.8,
      });
      drawText(ctx, `${stats[key]}`, x + 10, y + 50, {
        font: FONTS.display(28, 700),
        color: COLORS.parchment,
      });
      if (changed && delta !== 0) {
        drawText(ctx, `${delta > 0 ? '+' : '−'}${Math.abs(delta)}`, x + w - 10, y + 22, {
          font: FONTS.body(13, 700),
          color: delta > 0 ? COLORS.positive : '#D9A096',
          align: 'right',
        });
      }
    });
  }

  private selectionGlow(id: string): number {
    const t = this.anim.get(id);
    return t === undefined ? 1 : 0.82 + 0.18 * easeOut(t / 320);
  }

  private drawTalentCard(ctx: CanvasRenderingContext2D, talent: Talent, r: Rect): void {
    const selected = this.sheet.talent === talent.id;
    const glow = selected ? this.selectionGlow(`talent:${talent.id}`) : 1;
    this.drawCardShell(ctx, r, selected, `talent:${talent.id}`, glow);

    drawText(ctx, talent.name, r.x + 20, r.y + 42, {
      font: FONTS.display(28, 700),
      color: selected ? COLORS.goldBright : 'rgba(226,219,204,0.92)',
      maxWidth: r.w - 40,
    });
    const blurb = wrapText(ctx, talent.blurb, r.w - 40, FONTS.body(18, 400)).slice(0, 3);
    blurb.forEach((line, i) => {
      drawText(ctx, line, r.x + 20, r.y + 70 + i * 23, {
        font: FONTS.body(18, 400),
        color: 'rgba(159,174,199,0.92)',
      });
    });
    this.drawModRow(ctx, modsOf(talent.mods), r.x + 20, r.y + r.h - 34, selected);
  }

  private drawTraitCard(ctx: CanvasRenderingContext2D, trait: Trait, r: Rect): void {
    const selected = this.sheet.traits.includes(trait.id);
    const full = !selected && this.sheet.traits.length >= TRAIT_CHOICES;
    const glow = selected ? this.selectionGlow(`trait:${trait.id}`) : 1;
    this.drawCardShell(ctx, r, selected, `trait:${trait.id}`, glow, full);

    drawText(ctx, trait.name, r.x + 18, r.y + 38, {
      font: FONTS.display(26, 700),
      color: selected ? COLORS.goldBright : full ? 'rgba(180,190,208,0.42)' : 'rgba(226,219,204,0.92)',
      maxWidth: r.w - 36,
    });
    const blurb = wrapText(ctx, trait.blurb, r.w - 36, FONTS.body(16, 400)).slice(0, 2);
    blurb.forEach((line, i) => {
      drawText(ctx, line, r.x + 18, r.y + 62 + i * 21, {
        font: FONTS.body(16, 400),
        color: full ? 'rgba(143,160,190,0.42)' : 'rgba(159,174,199,0.85)',
      });
    });
    this.drawModRow(ctx, modsOf(trait.mods), r.x + 18, r.y + r.h - 30, selected, full);
  }

  private drawEndingCard(
    ctx: CanvasRenderingContext2D,
    r: Rect,
    ending: (typeof FREE_ENDINGS)[number],
    id: string,
  ): void {
    const reachable = canReach(this.sheet, ending);
    fillRoundRect(ctx, r, 18, reachable ? 'rgba(24,36,64,0.9)' : 'rgba(18,26,44,0.72)');
    strokeRoundRect(
      ctx,
      r,
      18,
      reachable ? 'rgba(212,175,55,0.45)' : 'rgba(110,126,154,0.18)',
      reachable ? 1.5 : 1,
    );
    drawText(ctx, reachable ? 'WITHIN REACH' : 'LOCKED', r.x + 22, r.y + 28, {
      font: FONTS.body(12, 700),
      color: reachable ? COLORS.gold : 'rgba(143,160,190,0.6)',
      letterSpacing: 1.8,
    });
    drawText(ctx, ending.title, r.x + 22, r.y + 62, {
      font: FONTS.display(28, 700),
      color: reachable ? COLORS.parchment : 'rgba(200,206,220,0.5)',
    });
    drawText(ctx, ending.hint, r.x + r.w - 22, r.y + 62, {
      font: FONTS.body(15, 600),
      color: reachable ? 'rgba(212,175,55,0.9)' : 'rgba(143,160,190,0.5)',
      align: 'right',
      maxWidth: r.w * 0.46,
    });
    drawText(
      ctx,
      reachable ? 'This ending is open to your sheet.' : 'Choose the talent and traits named here to unlock it.',
      r.x + 22,
      r.y + 94,
      {
        font: FONTS.body(15, 500),
        color: 'rgba(143,160,190,0.8)',
        maxWidth: r.w - 44,
      },
    );
    void id;
  }

  private drawCardShell(
    ctx: CanvasRenderingContext2D,
    r: Rect,
    selected: boolean,
    animId: string,
    glow: number,
    dimmed = false,
  ): void {
    const down = this.pressed === animId;
    const y = r.y + (down ? 2 : 0);
    fillRoundRect(
      ctx,
      { ...r, y },
      18,
      selected
        ? `rgba(52,44,26,${(0.62 * glow).toFixed(3)})`
        : dimmed
          ? 'rgba(16,23,40,0.7)'
          : 'rgba(25,34,56,0.78)',
    );
    // A gold hairline inside the card, not a hard frame.
    strokeRoundRect(
      ctx,
      { ...r, y },
      18,
      selected ? `rgba(212,175,55,${(0.85 * glow).toFixed(3)})` : 'rgba(120,138,170,0.16)',
      selected ? 2 : 1,
    );
    if (selected) {
      ctx.save();
      ctx.shadowColor = 'rgba(212,175,55,0.35)';
      ctx.shadowBlur = 22 * glow;
      strokeRoundRect(ctx, { ...r, y }, 18, 'rgba(212,175,55,0.35)', 2);
      ctx.restore();
      // Selected tick.
      const cx = r.x + r.w - 26;
      const cy = r.y + 24;
      ctx.save();
      ctx.strokeStyle = COLORS.goldBright;
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - 7, cy);
      ctx.lineTo(cx - 1, cy + 6);
      ctx.lineTo(cx + 8, cy - 7);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawModRow(
    ctx: CanvasRenderingContext2D,
    mods: Array<{ key: ModKey; amount: number }>,
    x: number,
    y: number,
    selected: boolean,
    dimmed = false,
  ): void {
    let cx = x;
    for (const mod of mods.slice(0, 3)) {
      const label = formatMod(mod.key, mod.amount);
      const positive = mod.amount > 0;
      const w = label.length * 8.2 + 16;
      fillRoundRect(
        ctx,
        { x: cx, y, w, h: 24 },
        12,
        positive ? 'rgba(123,191,138,0.13)' : 'rgba(194,90,74,0.15)',
      );
      drawText(ctx, label, cx + w / 2, y + 17, {
        font: FONTS.body(12, 700),
        color: dimmed
          ? 'rgba(143,160,190,0.45)'
          : positive
            ? selected
              ? '#BFE3C6'
              : '#A9D3B2'
            : '#D9A096',
        align: 'center',
      });
      cx += w + 6;
    }
  }

  private drawScrollHint(ctx: CanvasRenderingContext2D): void {
    if (this.maxScroll <= 0) return;
    const trackH = this.listBottom - this.listTop - 20;
    const thumbH = Math.max(70, trackH * ((this.listBottom - this.listTop) / (this.maxScroll + this.listBottom - this.listTop)));
    const t = this.scroll / this.maxScroll;
    const y = this.listTop + 10 + t * (trackH - thumbH);
    fillRoundRect(ctx, { x: LOGICAL_WIDTH - 10, y, w: 3, h: thumbH }, 2, 'rgba(212,175,55,0.26)');
  }

  private drawFooter(ctx: CanvasRenderingContext2D): void {
    const gap = sheetGap(this.sheet);
    const r = this.beginRect;
    const down = this.pressed === 'begin';
    const ready = gap === null;
    fillRoundRect(
      ctx,
      { ...r, y: r.y + (down ? 3 : 0) },
      24,
      ready ? COLORS.gold : 'rgba(36,45,66,0.85)',
    );
    if (ready) {
      ctx.save();
      ctx.shadowColor = 'rgba(212,175,55,0.35)';
      ctx.shadowBlur = 26;
      strokeRoundRect(ctx, { ...r, y: r.y + (down ? 3 : 0) }, 24, 'rgba(212,175,55,0.35)', 1.5);
      ctx.restore();
    }
    drawText(
      ctx,
      gap ? gap.toUpperCase() : 'BEGIN THIS LIFE',
      r.x + r.w / 2,
      r.y + 44 + (down ? 3 : 0),
      {
        font: FONTS.body(21, 700),
        color: ready ? COLORS.ink : 'rgba(232,226,212,0.55)',
        align: 'center',
        letterSpacing: 2,
      },
    );
    drawText(
      ctx,
      `${this.sheet.talent ? TALENTS.find((t) => t.id === this.sheet.talent)?.name : 'No talent'} · ${this.sheet.traits.length} of ${TRAIT_CHOICES} traits`,
      r.x + r.w / 2,
      r.y + 76 + (down ? 3 : 0),
      {
        font: FONTS.body(15, 500),
        color: ready ? 'rgba(10,17,40,0.72)' : 'rgba(143,160,190,0.6)',
        align: 'center',
      },
    );
  }
}

function inflate(r: Rect, pad: number): Rect {
  return { x: r.x - pad, y: r.y - pad, w: r.w + pad * 2, h: r.h + pad * 2 };
}

export { easeOut };
