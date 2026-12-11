/**
 * Procedural terrain textures + building sprite atlas, generated once at load
 * into offscreen canvases. No image files, no network.
 *
 * Terrain tiles are 96x48 diamonds (2:1) drawn with layered noise so tiling
 * seams don't read as a grid. Buildings are hand-authored SVG strings,
 * rasterised through an Image + blob-less data URL-free path: we render each
 * SVG with the canvas' own path commands instead of an <img>, so nothing is
 * fetched and the APK stays offline.
 */

import { COLORS } from '../core/theme';

export const TILE_W = 96;
export const TILE_H = 48;

export type TextureName = 'grass' | 'sand' | 'stone' | 'water' | 'road';

function noise(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function shade(hex: string, amount: number): string {
  const n = Number.parseInt(hex.slice(1), 16);
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  const r = clamp(((n >> 16) & 255) + amount);
  const g = clamp(((n >> 8) & 255) + amount);
  const b = clamp((n & 255) + amount);
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
}

/** Diamond path for a tile canvas of TILE_W x TILE_H. */
function diamondPath(ctx: CanvasRenderingContext2D, inset = 0): void {
  const w = TILE_W;
  const h = TILE_H;
  ctx.beginPath();
  ctx.moveTo(w / 2, inset);
  ctx.lineTo(w - inset, h / 2);
  ctx.lineTo(w / 2, h - inset);
  ctx.lineTo(inset, h / 2);
  ctx.closePath();
}

function paintTerrain(name: TextureName): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = TILE_W;
  canvas.height = TILE_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const base =
    name === 'grass' ? '#4e6b3a' : name === 'sand' ? '#b39a63' : name === 'stone' ? '#7a7469' : name === 'road' ? '#8b7a5e' : '#2f5d6b';

  // Base fill, clipped to the diamond.
  ctx.save();
  diamondPath(ctx, 0.5);
  ctx.clip();
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, TILE_W, TILE_H);

  // Grain: many tiny translucent rectangles; deterministic per texture.
  const rnd = noise(name.length * 7919 + name.charCodeAt(0) * 131);
  const grainCount = name === 'water' ? 26 : 90;
  for (let i = 0; i < grainCount; i++) {
    const x = rnd() * TILE_W;
    const y = rnd() * TILE_H;
    const size = 1 + rnd() * 3;
    ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.055)' : 'rgba(0,0,0,0.075)';
    ctx.fillRect(x, y, size, size * 0.7);
  }

  if (name === 'water') {
    // Horizontal ripple bands, blurred by low alpha.
    for (let i = 0; i < 5; i++) {
      const y = 6 + i * 8 + rnd() * 3;
      ctx.strokeStyle = `rgba(160,210,225,${0.06 + rnd() * 0.08})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(rnd() * 20, y);
      ctx.bezierCurveTo(30, y - 2, 60, y + 2, TILE_W - rnd() * 20, y);
      ctx.stroke();
    }
  }

  if (name === 'road') {
    // Worn wheel tracks along both diamond axes, plus edge kerbs.
    ctx.fillStyle = 'rgba(52,40,28,0.32)';
    ctx.fillRect(0, TILE_H / 2 - 7, TILE_W, 3);
    ctx.fillRect(0, TILE_H / 2 + 4, TILE_W, 3);
    ctx.strokeStyle = 'rgba(255,250,235,0.16)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, TILE_H / 2);
    ctx.lineTo(TILE_W, TILE_H / 2);
    ctx.stroke();
  }

  if (name === 'grass') {
    // A few darker tufts.
    for (let i = 0; i < 12; i++) {
      const x = 8 + rnd() * (TILE_W - 16);
      const y = 8 + rnd() * (TILE_H - 16);
      ctx.strokeStyle = 'rgba(28,44,22,0.5)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 1.5, y - 4);
      ctx.stroke();
    }
  }

  if (name === 'sand') {
    // Faint dune striations.
    for (let i = 0; i < 6; i++) {
      const y = 6 + i * 6;
      ctx.strokeStyle = 'rgba(120,98,58,0.22)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(12, y);
      ctx.quadraticCurveTo(TILE_W / 2, y - 3, TILE_W - 12, y + 1);
      ctx.stroke();
    }
  }

  if (name === 'stone') {
    // Cracks.
    for (let i = 0; i < 4; i++) {
      const x = 12 + rnd() * (TILE_W - 24);
      const y = 8 + rnd() * (TILE_H - 16);
      ctx.strokeStyle = 'rgba(30,26,22,0.4)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + rnd() * 10 - 5, y + 4 + rnd() * 5);
      ctx.stroke();
    }
  }

  // Vignette to separate diamonds subtly.
  const grad = ctx.createRadialGradient(TILE_W / 2, TILE_H / 2, 4, TILE_W / 2, TILE_H / 2, TILE_W / 2);
  grad.addColorStop(0, 'rgba(255,255,255,0.05)');
  grad.addColorStop(1, 'rgba(0,0,0,0.18)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, TILE_W, TILE_H);
  ctx.restore();

  // Crisp diamond edge.
  diamondPath(ctx, 0.5);
  ctx.strokeStyle = 'rgba(0,0,0,0.22)';
  ctx.lineWidth = 1;
  ctx.stroke();

  void shade;
  return canvas;
}

const textureCache = new Map<TextureName, HTMLCanvasElement>();

export function getTexture(name: TextureName): HTMLCanvasElement {
  let tex = textureCache.get(name);
  if (!tex) {
    tex = paintTerrain(name);
    textureCache.set(name, tex);
  }
  return tex;
}

export function warmTextures(): void {
  for (const n of ['grass', 'sand', 'stone', 'water', 'road'] as TextureName[]) getTexture(n);
}

/** Selected-tile / validity overlay drawn straight onto the main canvas. */
export function drawDiamondOverlay(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  color: string,
  alpha = 0.45,
  inset = 1,
): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  diamondPath(ctx, inset);
  ctx.translate(x - TILE_W / 2, y - TILE_H / 2);
  ctx.fill();
  ctx.restore();
}

export const SPRITE_IDS = [
  'house',
  'farm',
  'workshop',
  'market',
  'barracks',
  'academy',
  'monument',
  'temple',
  'wall',
] as const;
export type SpriteId = (typeof SPRITE_IDS)[number];

export interface Sprite {
  canvas: HTMLCanvasElement;
  /** Where to draw relative to the tile's top vertex. */
  anchorX: number;
  anchorY: number;
}

/**
 * Hand-authored SVG shapes, rasterised by replaying path data through the
 * canvas API. Kept as simple rects/polygons so no SVG parser is needed.
 */
const SPRITE_ART: Record<SpriteId, { w: number; h: number; parts: Array<{ fill: string; pts: number[][] }> }> = {
  house: {
    w: 44,
    h: 54,
    parts: [
      { fill: '#8d7c63', pts: [[6, 34], [22, 20], [38, 34]] },
      { fill: '#c9b489', pts: [[9, 34], [35, 34], [35, 52], [9, 52]] },
      { fill: '#4a3a28', pts: [[18, 40], [26, 40], [26, 52], [18, 52]] },
      { fill: '#2f261c', pts: [[9, 34], [35, 34], [35, 37], [9, 37]] },
    ],
  },
  farm: {
    w: 60,
    h: 40,
    parts: [
      { fill: '#6f7a3a', pts: [[2, 30], [30, 12], [58, 30], [30, 38]] },
      { fill: '#d9c06a', pts: [[10, 27], [22, 20], [30, 26], [18, 33]] },
      { fill: '#c8a94e', pts: [[30, 26], [42, 19], [52, 26], [40, 33]] },
      { fill: '#8a6a35', pts: [[2, 30], [10, 27], [18, 33], [10, 36]] },
    ],
  },
  workshop: {
    w: 56,
    h: 46,
    parts: [
      // Slate roof over a squat stone workshop, with a squat chimney.
      { fill: '#5d5a52', pts: [[4, 22], [28, 8], [52, 22], [28, 33]] },
      { fill: '#8a7d68', pts: [[8, 24], [48, 24], [48, 42], [8, 42]] },
      { fill: '#3a332a', pts: [[22, 30], [34, 30], [34, 42], [22, 42]] },
      { fill: '#6f6656', pts: [[38, 2], [46, 2], [46, 22], [38, 22]] },
      { fill: '#c98a4a', pts: [[40, 6], [44, 6], [44, 12], [40, 12]] },
    ],
  },
  market: {
    w: 62,
    h: 50,
    parts: [
      { fill: '#a8452f', pts: [[4, 22], [31, 8], [58, 22], [31, 34]] },
      { fill: '#e2c88a', pts: [[10, 22], [31, 12], [52, 22], [31, 31]] },
      { fill: '#6d5a43', pts: [[12, 30], [50, 30], [50, 46], [12, 46]] },
      { fill: '#3b2f22', pts: [[12, 34], [50, 34], [50, 37], [12, 37]] },
    ],
  },
  barracks: {
    w: 64,
    h: 48,
    parts: [
      { fill: '#6b6154', pts: [[4, 34], [32, 16], [60, 34], [32, 44]] },
      { fill: '#8f8374', pts: [[8, 36], [56, 36], [56, 46], [8, 46]] },
      { fill: '#3d3125', pts: [[26, 26], [38, 26], [38, 46], [26, 46]] },
      { fill: '#b04a3a', pts: [[48, 4], [54, 4], [54, 20], [48, 20]] },
    ],
  },
  academy: {
    w: 58,
    h: 56,
    parts: [
      { fill: '#cfc2a6', pts: [[6, 30], [29, 12], [52, 30], [29, 42]] },
      { fill: '#e6dcc6', pts: [[12, 32], [46, 32], [46, 50], [12, 50]] },
      { fill: '#8c7f68', pts: [[18, 36], [22, 36], [22, 50], [18, 50]] },
      { fill: '#8c7f68', pts: [[26, 36], [30, 36], [30, 50], [26, 50]] },
      { fill: '#8c7f68', pts: [[34, 36], [38, 36], [38, 50], [34, 50]] },
    ],
  },
  monument: {
    w: 46,
    h: 72,
    parts: [
      { fill: '#d8cdb4', pts: [[18, 8], [28, 8], [32, 60], [14, 60]] },
      { fill: '#bfb297', pts: [[10, 60], [36, 60], [38, 68], [8, 68]] },
      { fill: '#efe6d0', pts: [[18, 8], [23, 3], [28, 8]] },
    ],
  },
  temple: {
    w: 60,
    h: 56,
    parts: [
      { fill: '#ddd0b4', pts: [[4, 26], [30, 8], [56, 26], [30, 40]] },
      { fill: '#f1e7d0', pts: [[10, 28], [50, 28], [50, 46], [10, 46]] },
      { fill: '#b9a98c', pts: [[16, 32], [20, 32], [20, 46], [16, 46]] },
      { fill: '#b9a98c', pts: [[28, 32], [32, 32], [32, 46], [28, 46]] },
      { fill: '#b9a98c', pts: [[40, 32], [44, 32], [44, 46], [40, 46]] },
    ],
  },
  wall: {
    w: 54,
    h: 40,
    parts: [
      { fill: '#8d8778', pts: [[2, 26], [27, 12], [52, 26], [27, 36]] },
      { fill: '#a29b8a', pts: [[2, 26], [27, 12], [27, 18], [2, 30]] },
      { fill: '#6f6a5d', pts: [[2, 30], [27, 18], [27, 36], [2, 30]] },
    ],
  },
};

function paintSprite(id: SpriteId): Sprite {
  const art = SPRITE_ART[id];
  const canvas = document.createElement('canvas');
  // 2x supersample for crisper edges when zoomed.
  const scale = 2;
  canvas.width = art.w * scale;
  canvas.height = art.h * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) return { canvas, anchorX: art.w / 2, anchorY: art.h };
  ctx.scale(scale, scale);
  for (const part of art.parts) {
    ctx.beginPath();
    part.pts.forEach((pt, i) => {
      const px = pt[0] ?? 0;
      const py = pt[1] ?? 0;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.closePath();
    ctx.fillStyle = part.fill;
    ctx.fill();
    ctx.strokeStyle = 'rgba(24,18,12,0.35)';
    ctx.lineWidth = 0.8;
    ctx.stroke();
  }
  // Contact shadow ellipse under the base.
  ctx.beginPath();
  ctx.ellipse(art.w / 2, art.h - 2, art.w * 0.42, 4, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.fill();
  return { canvas, anchorX: art.w / 2, anchorY: art.h };
}

/**
 * Projected drop shadow for a sprite.
 *
 * The atlas art carries a faint contact shadow, but on an isometric field the
 * brief asks for strong shadows that sell the height of a building. We bake a
 * soft black silhouette once per sprite: the art is flattened to a single
 * colour, then stamped a few times at sub-pixel offsets to feather the edge.
 * Cheap to draw and identical on every frame.
 */
const shadowCache = new Map<SpriteId, { canvas: HTMLCanvasElement; dx: number; dy: number }>();

export function getShadow(id: string): { canvas: HTMLCanvasElement; dx: number; dy: number } | null {
  if (!(SPRITE_IDS as readonly string[]).includes(id)) return null;
  const key = id as SpriteId;
  const hit = shadowCache.get(key);
  if (hit) return hit;
  const sprite = getSprite(key);
  if (!sprite) return null;
  const art = SPRITE_ART[key];
  const pad = 10;
  const canvas = document.createElement('canvas');
  canvas.width = sprite.canvas.width + pad * 2;
  canvas.height = sprite.canvas.height + pad * 2;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Silhouette pass: draw the art, then keep only its alpha as near-black.
  const flat = document.createElement('canvas');
  flat.width = sprite.canvas.width;
  flat.height = sprite.canvas.height;
  const fctx = flat.getContext('2d');
  if (!fctx) return null;
  fctx.drawImage(sprite.canvas, 0, 0);
  fctx.globalCompositeOperation = 'source-in';
  fctx.fillStyle = '#04070F';
  fctx.fillRect(0, 0, flat.width, flat.height);

  // Feather: 8 stamps around the centre at low alpha.
  ctx.globalAlpha = 0.13;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    ctx.drawImage(flat, pad + Math.cos(a) * 3, pad + 3 + Math.sin(a) * 2.2);
  }
  ctx.globalAlpha = 0.55;
  ctx.drawImage(flat, pad, pad + 2);
  const out = { canvas, dx: -art.w * 0.10, dy: -art.h * 0.06 };
  shadowCache.set(key, out);
  return out;
}

const spriteCache = new Map<SpriteId, Sprite>();

export function getSprite(id: string): Sprite | null {
  if (!(SPRITE_IDS as readonly string[]).includes(id)) return null;
  const key = id as SpriteId;
  let sprite = spriteCache.get(key);
  if (!sprite) {
    sprite = paintSprite(key);
    spriteCache.set(key, sprite);
  }
  return sprite;
}

export function warmSprites(): void {
  for (const id of SPRITE_IDS) {
    getSprite(id);
    getShadow(id);
  }
}

/** Small icon version for tray buttons (same art, scaled down). */
export function drawSpriteIcon(
  ctx: CanvasRenderingContext2D,
  id: string,
  cx: number,
  cy: number,
  size: number,
): void {
  const sprite = getSprite(id);
  if (!sprite) return;
  const w = sprite.canvas.width;
  const h = sprite.canvas.height;
  const scale = Math.min(size / w, size / h);
  const drawW = w * scale;
  const drawH = h * scale;
  const shadow = getShadow(id);
  if (shadow) {
    ctx.save();
    ctx.globalAlpha = 0.5;
    ctx.drawImage(
      shadow.canvas,
      cx - drawW / 2 + drawW * 0.07,
      cy - drawH / 2 + drawH * 0.10,
      drawW * 1.06,
      drawH * 1.06,
    );
    ctx.restore();
  }
  ctx.drawImage(sprite.canvas, cx - drawW / 2, cy - drawH / 2, drawW, drawH);
}

void COLORS;
