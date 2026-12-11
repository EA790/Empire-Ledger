/**
 * Name your founder — the only naming step in the game.
 *
 * Free Play asks for a person: given name, an optional middle name, and a house
 * name. Story Mode skips this screen entirely, because Alexander and Napoleon
 * already have names.
 *
 * Typing uses one transparent DOM input laid over the active field: the canvas
 * keeps drawing the letters, while the platform supplies its own keyboard,
 * autocorrect and accessibility. A purely canvas keyboard would have to
 * reimplement all of that badly on Android.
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
  NAME_MAX,
  emptyName,
  formatName,
  isNameComplete,
  sanitizeNamePart,
  titleNamePart,
  type FounderName,
} from '../game/names';
import { drawAtlasBackdrop } from '../ui/backdrop';
import { drawSoftCard, drawText, fillRoundRect, rectContains } from '../ui/draw';
import type { GameData } from '../data/schemas';

export interface NameSceneParams {
  onBack: () => void;
  onContinue(name: FounderName): void;
  /** Pre-fill when returning to this step. */
  name?: FounderName;
}

type Field = 'first' | 'middle' | 'last';

const GUTTER = 40;
const CARD_W = LOGICAL_WIDTH - GUTTER * 2;

const FIELDS: Array<{ key: Field; label: string; hint: string; max: number }> = [
  { key: 'first', label: 'GIVEN NAME', hint: 'Required', max: NAME_MAX.first },
  { key: 'middle', label: 'MIDDLE NAME', hint: 'Optional', max: NAME_MAX.middle },
  { key: 'last', label: 'HOUSE NAME', hint: 'Required', max: NAME_MAX.last },
];

export class NameScene implements Scene {
  readonly name = 'NameScene';

  private data: GameData;
  private params: NameSceneParams | null = null;
  private value: FounderName = emptyName();
  private editing: Field | null = null;
  private pressed: string | null = null;
  private now = 0;
  private backRect: Rect = { x: 0, y: 0, w: 0, h: 0 };
  private continueRect: Rect = { x: 0, y: 0, w: 0, h: 0 };
  private fieldRects: Array<{ key: Field; rect: Rect }> = [];
  private input: HTMLInputElement | null = null;

  constructor(_host: SceneHost, data: GameData) {
    this.data = data;
  }

  enter(params?: unknown): void {
    this.params = (params as NameSceneParams) ?? null;
    this.value = this.params?.name ? { ...this.params.name } : emptyName();
    this.editing = null;
    this.pressed = null;
    this.now = 0;
    this.layout();
  }

  exit(): void {
    this.closeInput();
  }

  reflow(): void {
    this.layout();
    if (this.editing) this.positionInput();
  }

  private layout(): void {
    const top = Math.round(Math.max(28, TOP_SAFE_PX * 0.36));
    this.backRect = { x: GUTTER, y: top, w: 96, h: 96 };

    // Three fields centred in the body, with room for labels and a preview.
    const fieldH = 118;
    const gap = 26;
    const start = Math.round(LOGICAL_HEIGHT * 0.3);
    this.fieldRects = FIELDS.map((f, i) => ({
      key: f.key,
      rect: { x: GUTTER, y: start + i * (fieldH + gap), w: CARD_W, h: fieldH },
    }));

    this.continueRect = { x: GUTTER, y: LOGICAL_HEIGHT - 132, w: CARD_W, h: 104 };
  }

  // ------------------------------------------------------------------ input

  /** One reusable DOM input. Created lazily, removed when the scene exits. */
  private ensureInput(): HTMLInputElement | null {
    if (this.input) return this.input;
    if (typeof document === 'undefined') return null;
    const input = document.createElement('input');
    input.type = 'text';
    input.autocomplete = 'off';
    input.spellcheck = false;
    input.setAttribute('autocapitalize', 'words');
    input.setAttribute('autocorrect', 'off');
    input.setAttribute('aria-label', 'Founder name');
    Object.assign(input.style, {
      position: 'fixed',
      background: 'transparent',
      border: '0',
      outline: 'none',
      // The canvas draws the glyphs; the input only owns the keyboard.
      color: 'transparent',
      caretColor: 'transparent',
      fontSize: '16px',
      padding: '0',
      margin: '0',
      opacity: '0.01',
      zIndex: '30',
      pointerEvents: 'none',
    });
    input.addEventListener('input', this.onInput);
    input.addEventListener('keydown', this.onKeyDown);
    input.addEventListener('blur', this.onBlur);
    document.body.appendChild(input);
    this.input = input;
    return input;
  }

  private closeInput(): void {
    const input = this.input;
    if (!input) return;
    input.removeEventListener('input', this.onInput);
    input.removeEventListener('keydown', this.onKeyDown);
    input.removeEventListener('blur', this.onBlur);
    input.remove();
    this.input = null;
  }

  private onInput = (): void => {
    const field = this.editing;
    const input = this.input;
    if (!field || !input) return;
    const spec = FIELDS.find((f) => f.key === field)!;
    this.value[field] = sanitizeNamePart(input.value, spec.max);
    // Neutralise stray characters without moving the caret: only rewrite the
    // DOM value when sanitising actually changed it.
    if (input.value !== this.value[field]) {
      const at = input.selectionStart ?? input.value.length;
      input.value = this.value[field];
      input.setSelectionRange(at, at);
    }
  };

  private onKeyDown = (ev: KeyboardEvent): void => {
    if (ev.key !== 'Enter') return;
    ev.preventDefault();
    const order: Field[] = ['first', 'middle', 'last'];
    const at = this.editing ? order.indexOf(this.editing) : -1;
    const next = order.slice(at + 1).find((k) => k !== 'middle') ?? null;
    if (next && !this.value[next].trim()) {
      this.focus(next);
      return;
    }
    this.commitAndContinue();
  };

  private onBlur = (): void => {
    this.editing = null;
  };

  /** Focus a field and place the invisible input over it. */
  private focus(field: Field): void {
    const input = this.ensureInput();
    if (!input) return;
    this.editing = field;
    input.value = this.value[field];
    this.positionInput();
    // Focus inside the tap gesture so the platform keyboard is allowed to open.
    input.focus({ preventScroll: true });
    const end = input.value.length;
    input.setSelectionRange(end, end);
  }

  private positionInput(): void {
    const input = this.input;
    const field = this.editing;
    if (!input || !field) return;
    const rect = this.fieldRects.find((f) => f.key === field)?.rect;
    const canvas = typeof document === 'undefined' ? null : document.querySelector('canvas');
    if (!rect || !canvas) return;
    const box = canvas.getBoundingClientRect();
    const scale = box.width / LOGICAL_WIDTH;
    Object.assign(input.style, {
      left: `${box.left + rect.x * scale}px`,
      top: `${box.top + rect.y * scale}px`,
      width: `${rect.w * scale}px`,
      height: `${rect.h * scale}px`,
    });
  }

  private commitAndContinue(): void {
    const name = {
      first: titleNamePart(this.value.first.trim()),
      middle: titleNamePart(this.value.middle.trim()),
      last: titleNamePart(this.value.last.trim()),
    };
    this.value = name;
    this.editing = null;
    this.input?.blur();
    if (!isNameComplete(name) || !this.params) return;
    this.params.onContinue(name);
  }

  // ---------------------------------------------------------------- pointer

  onPointer(ev: PointerEventLike): void {
    if (ev.type === 'down') {
      const hit = this.hitTest(ev.x, ev.y);
      this.pressed = hit;
      if (hit && hit.startsWith('field:')) this.focus(hit.slice(6) as Field);
      return;
    }
    if (ev.type === 'cancel') {
      this.pressed = null;
      return;
    }
    if (ev.type !== 'up') return;
    const hit = this.hitTest(ev.x, ev.y);
    const was = this.pressed;
    this.pressed = null;
    if (!hit || hit !== was) return;
    if (hit === 'back') {
      this.editing = null;
      this.input?.blur();
      this.params?.onBack();
    } else if (hit === 'continue') {
      this.commitAndContinue();
    } else if (hit.startsWith('field:')) {
      this.focus(hit.slice(6) as Field);
    }
  }

  private hitTest(x: number, y: number): string | null {
    if (rectContains(this.backRect, x, y)) return 'back';
    for (const field of this.fieldRects) {
      if (rectContains(field.rect, x, y)) return `field:${field.key}`;
    }
    if (rectContains(this.continueRect, x, y)) return 'continue';
    return null;
  }

  // ------------------------------------------------------------------ draw

  update(dtMs: number): void {
    this.now += dtMs;
  }

  render(ctx: CanvasRenderingContext2D): void {
    drawAtlasBackdrop(ctx, this.data.world, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    const ground = ctx.createLinearGradient(0, 0, 0, LOGICAL_HEIGHT);
    ground.addColorStop(0, 'rgba(18,30,58,0.95)');
    ground.addColorStop(0.45, 'rgba(10,17,40,0.97)');
    ground.addColorStop(1, 'rgba(6,11,26,0.99)');
    ctx.fillStyle = ground;
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    this.drawMotes(ctx);
    this.drawBack(ctx);

    const top = this.fieldRects[0]?.rect.y ?? 0;
    drawText(ctx, 'FREE PLAY · FOUNDER', GUTTER, top - 132, {
      font: FONTS.body(16, 700),
      color: COLORS.gold,
      letterSpacing: 2.6,
    });
    drawText(ctx, 'Name your founder', GUTTER, top - 76, {
      font: FONTS.display(50, 700),
      color: COLORS.parchment,
    });
    drawText(ctx, 'The chronicle will remember this name.', GUTTER, top - 34, {
      font: FONTS.body(21, 400),
      color: 'rgba(143,160,190,0.95)',
    });

    for (const field of this.fieldRects) {
      const spec = FIELDS.find((f) => f.key === field.key)!;
      this.drawField(ctx, field.key, spec.label, spec.hint, field.rect);
    }

    this.drawPreview(ctx);
    this.drawContinue(ctx);
  }

  private drawMotes(ctx: CanvasRenderingContext2D): void {
    const t = this.now / 1000;
    ctx.save();
    for (let i = 0; i < 40; i++) {
      const seed = (i * 2654435761) % 4294967296;
      const drift = Math.sin(t * 0.22 + i * 1.7) * 14;
      const px = (seed % 1080) + drift;
      const py = ((seed >> 11) % LOGICAL_HEIGHT) - ((t * (6 + (i % 4))) % 220) + 220;
      const a = 0.05 + 0.16 * (0.5 + 0.5 * Math.sin(t * 0.55 + i));
      ctx.fillStyle = `rgba(212,175,55,${a.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(px, (py + LOGICAL_HEIGHT) % LOGICAL_HEIGHT, i % 9 === 0 ? 2.2 : 1.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawBack(ctx: CanvasRenderingContext2D): void {
    const r = this.backRect;
    const down = this.pressed === 'back';
    drawSoftCard(ctx, { ...r, y: r.y + (down ? 3 : 0) }, { radius: 48, emphasis: down ? 0.8 : 0 });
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
  }

  private drawField(
    ctx: CanvasRenderingContext2D,
    key: Field,
    label: string,
    hint: string,
    rect: Rect,
  ): void {
    const active = this.editing === key;
    const down = this.pressed === `field:${key}`;
    const r = { ...rect, y: rect.y + (down ? 2 : 0) };
    drawSoftCard(ctx, r, { active, emphasis: active ? 0.9 : 0 });

    drawText(ctx, label, r.x + 28, r.y + 34, {
      font: FONTS.body(14, 700),
      color: active ? COLORS.goldBright : 'rgba(143,160,190,0.85)',
      letterSpacing: 2,
    });
    drawText(ctx, hint, r.x + r.w - 28, r.y + 34, {
      font: FONTS.body(14, 500),
      color: 'rgba(143,160,190,0.55)',
      align: 'right',
    });

    const value = this.value[key];
    if (value) {
      drawText(ctx, value, r.x + 28, r.y + 84, {
        font: FONTS.display(38, 600),
        color: COLORS.parchment,
      });
    } else {
      drawText(ctx, key === 'middle' ? '—' : 'Tap to type', r.x + 28, r.y + 84, {
        font: FONTS.body(26, 400),
        color: 'rgba(143,160,190,0.45)',
      });
    }

    // A breathing gold caret while this field owns the keyboard.
    if (active) {
      ctx.font = FONTS.display(38, 600);
      const textW = value ? ctx.measureText(value).width : 0;
      const blink = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(this.now / 260));
      ctx.fillStyle = `rgba(212,175,55,${blink.toFixed(2)})`;
      ctx.fillRect(r.x + 30 + Math.min(textW, r.w - 70), r.y + 50, 3, 40);
    }
  }

  private drawPreview(ctx: CanvasRenderingContext2D): void {
    const last = this.fieldRects[this.fieldRects.length - 1]?.rect;
    if (!last) return;
    const y = last.y + last.h + 70;
    const full = formatName(this.value);
    drawText(ctx, 'THE CHRONICLE WILL OPEN', GUTTER, y, {
      font: FONTS.body(13, 700),
      color: 'rgba(143,160,190,0.7)',
      letterSpacing: 2.2,
    });
    drawText(ctx, full || '…', GUTTER, y + 48, {
      font: FONTS.display(40, 700),
      color: full ? COLORS.goldBright : 'rgba(143,160,190,0.4)',
    });
  }

  private drawContinue(ctx: CanvasRenderingContext2D): void {
    const ready = isNameComplete(this.value);
    const down = this.pressed === 'continue';
    const r = { ...this.continueRect, y: this.continueRect.y + (down && ready ? 3 : 0) };
    if (ready) {
      const glow = 0.5 + 0.5 * Math.sin(this.now / 900);
      ctx.save();
      ctx.shadowColor = `rgba(212,175,55,${(0.18 + 0.12 * glow).toFixed(2)})`;
      ctx.shadowBlur = 26;
      drawSoftCard(ctx, r, { radius: 22, active: true, emphasis: down ? 0.9 : 0.4 });
      ctx.restore();
      fillRoundRect(ctx, r, 22, COLORS.gold);
      drawText(ctx, 'CONTINUE', r.x + r.w / 2, r.y + r.h / 2 + 9, {
        font: FONTS.body(28, 700),
        color: COLORS.ink,
        align: 'center',
        letterSpacing: 2.4,
      });
    } else {
      drawSoftCard(ctx, r, { radius: 22, dim: true });
      drawText(ctx, 'GIVEN NAME AND HOUSE NAME REQUIRED', r.x + r.w / 2, r.y + r.h / 2 + 6, {
        font: FONTS.body(17, 700),
        color: 'rgba(143,160,190,0.7)',
        align: 'center',
        letterSpacing: 1.4,
      });
    }
  }
}
