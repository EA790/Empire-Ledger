/**
 * Minimal immediate-mode-ish drawing helpers. No retained widgets; scenes
 * draw and hit-test from the same rect data. Everything is in logical px.
 */

import { COLORS, FONTS, TAP_TARGET_MIN, type Rect } from '../core/theme';

export function roundRect(
  ctx: CanvasRenderingContext2D,
  r: Rect,
  radius: number,
): void {
  const { x, y, w, h } = r;
  const rad = Math.min(radius, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

/** Grow a rect by `pad` on every side; the hit-target idiom for small controls. */
export function inflateRect(r: Rect, pad: number): Rect {
  return { x: r.x - pad, y: r.y - pad, w: r.w + pad * 2, h: r.h + pad * 2 };
}

export function fillRoundRect(
  ctx: CanvasRenderingContext2D,
  r: Rect,
  radius: number,
  fill: string | CanvasGradient,
): void {
  roundRect(ctx, r, radius);
  ctx.fillStyle = fill;
  ctx.fill();
}

export function strokeRoundRect(
  ctx: CanvasRenderingContext2D,
  r: Rect,
  radius: number,
  stroke: string,
  lineWidth = 2,
): void {
  roundRect(ctx, r, radius);
  ctx.strokeStyle = stroke;
  ctx.lineWidth = lineWidth;
  ctx.stroke();
}

export function insetRect(r: Rect, pad: number): Rect {
  return { x: r.x + pad, y: r.y + pad, w: r.w - pad * 2, h: r.h - pad * 2 };
}

export function rectContains(r: Rect, x: number, y: number): boolean {
  return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
}

export interface TextOptions {
  font?: string;
  color?: string;
  align?: CanvasTextAlign;
  baseline?: CanvasTextBaseline;
  maxWidth?: number;
  letterSpacing?: number;
}

export function drawText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  opts: TextOptions = {},
): void {
  ctx.save();
  ctx.font = opts.font ?? FONTS.body(32);
  ctx.fillStyle = opts.color ?? COLORS.text;
  ctx.textAlign = opts.align ?? 'left';
  ctx.textBaseline = opts.baseline ?? 'alphabetic';
  if (opts.letterSpacing) {
    // Canvas has no letterSpacing everywhere yet; emulate for short labels.
    const chars = [...text];
    const tracking = opts.letterSpacing;
    const widths = chars.map((c) => ctx.measureText(c).width);
    const total = widths.reduce((a, b) => a + b, 0) + tracking * (chars.length - 1);
    let cx = opts.align === 'center' ? x - total / 2 : opts.align === 'right' ? x - total : x;
    ctx.textAlign = 'left';
    chars.forEach((c, i) => {
      ctx.fillText(c, cx, y);
      cx += (widths[i] ?? 0) + tracking;
    });
  } else if (opts.maxWidth) {
    ctx.fillText(text, x, y, opts.maxWidth);
  } else {
    ctx.fillText(text, x, y);
  }
  ctx.restore();
}

/** Word-wrap to a pixel width; returns the lines drawn (for measuring). */
export function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  font: string,
): string[] {
  ctx.save();
  ctx.font = font;
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (ctx.measureText(candidate).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = candidate;
    }
  }
  if (line) lines.push(line);
  ctx.restore();
  return lines;
}

export function drawParagraph(
  ctx: CanvasRenderingContext2D,
  text: string,
  r: Rect,
  font: string,
  lineHeight: number,
  color: string,
): number {
  const lines = wrapText(ctx, text, r.w, font);
  ctx.save();
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  let y = r.y;
  for (const line of lines) {
    if (y + lineHeight > r.y + r.h) break;
    ctx.fillText(line, r.x, y);
    y += lineHeight;
  }
  ctx.restore();
  return y - r.y;
}

export interface ButtonState {
  pressed?: boolean;
  disabled?: boolean;
  primary?: boolean;
  hover?: boolean;
}

/** Draws a button and returns its (enlarged) hit rect. */
export function drawButton(
  ctx: CanvasRenderingContext2D,
  r: Rect,
  label: string,
  state: ButtonState = {},
): Rect {
  const disabled = state.disabled ?? false;
  const primary = state.primary ?? false;
  const pressed = state.pressed ?? false;
  const dy = pressed ? 3 : 0;

  const base = primary ? COLORS.gold : COLORS.panelRaised;
  const border = primary ? COLORS.goldBright : COLORS.hairline;
  const textColor = primary ? COLORS.ink : COLORS.text;

  ctx.save();
  ctx.globalAlpha = disabled ? 0.42 : 1;

  // Shadow / depth plinth
  if (!pressed && !disabled) {
    fillRoundRect(ctx, { x: r.x, y: r.y + 4, w: r.w, h: r.h }, 14, 'rgba(0,0,0,0.45)');
  }
  fillRoundRect(ctx, { ...r, y: r.y + dy }, 14, state.hover && !disabled ? lighten(base) : base);
  strokeRoundRect(ctx, { ...r, y: r.y + dy }, 14, border, 2);
  drawText(ctx, label, r.x + r.w / 2, r.y + r.h / 2 + dy, {
    font: FONTS.body(36, 600),
    color: textColor,
    align: 'center',
    baseline: 'middle',
  });
  ctx.restore();

  // Enforce minimum tap target while keeping the visual size.
  return expandToMinTap(r);
}

export function expandToMinTap(r: Rect): Rect {
  const h = Math.max(r.h, TAP_TARGET_MIN);
  const w = Math.max(r.w, TAP_TARGET_MIN);
  return {
    x: r.x - (w - r.w) / 2,
    y: r.y - (h - r.h) / 2,
    w,
    h: Math.max(h, r.h),
  };
}

function lighten(hex: string): string {
  const n = Number.parseInt(hex.slice(1), 16);
  const r = Math.min(255, ((n >> 16) & 255) + 18);
  const g = Math.min(255, ((n >> 8) & 255) + 18);
  const b = Math.min(255, (n & 255) + 18);
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
}

/**
 * A card with a warm top edge and a gold-tinted hairline, instead of the hard
 * one-pixel outline a widget library would draw. Used by settings, saves and
 * the character sheet so every new panel shares one soft material.
 */
export function drawSoftCard(
  ctx: CanvasRenderingContext2D,
  r: Rect,
  opts: {
    radius?: number;
    active?: boolean;
    dim?: boolean;
    /** 0..1, multiplies the gold edge for a press or hover. */
    emphasis?: number;
  } = {},
): void {
  const radius = opts.radius ?? 18;
  const emphasis = Math.max(0, Math.min(1, opts.emphasis ?? 0));
  const grad = ctx.createLinearGradient(r.x, r.y, r.x, r.y + r.h);
  if (opts.active) {
    grad.addColorStop(0, 'rgba(62,52,32,0.94)');
    grad.addColorStop(1, 'rgba(38,33,24,0.94)');
  } else if (opts.dim) {
    grad.addColorStop(0, 'rgba(20,28,48,0.72)');
    grad.addColorStop(1, 'rgba(13,20,36,0.72)');
  } else {
    grad.addColorStop(0, 'rgba(30,41,68,0.9)');
    grad.addColorStop(1, 'rgba(22,31,54,0.9)');
  }
  fillRoundRect(ctx, r, radius, grad);

  // Top sheen: warm light falling on the upper edge of the card.
  const sheen = ctx.createLinearGradient(r.x, r.y, r.x, r.y + Math.min(46, r.h * 0.5));
  sheen.addColorStop(0, opts.active ? 'rgba(240,211,107,0.16)' : 'rgba(242,232,212,0.06)');
  sheen.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.save();
  roundRect(ctx, r, radius);
  ctx.clip();
  ctx.fillStyle = sheen;
  ctx.fillRect(r.x, r.y, r.w, Math.min(46, r.h));
  ctx.restore();

  const edge = opts.active
    ? `rgba(212,175,55,${(0.62 + 0.28 * emphasis).toFixed(3)})`
    : `rgba(212,175,55,${(0.1 + 0.22 * emphasis).toFixed(3)})`;
  strokeRoundRect(ctx, r, radius, edge, opts.active ? 1.8 : 1.1 + emphasis);
}
