/**
 * Isometric city renderer. Painter's algorithm: tiles sorted by (x + y), ties
 * broken by x. Sprite pass runs after terrain so tall sprites overlap
 * correctly, with a second pass for the row in front.
 *
 * Only visible tiles are touched (camera.visibleRange), which is what keeps
 * 200+ built tiles smooth on a phone.
 */

import { CITY_SIZE, type CityMap, type Tile } from '../game/cityMap';
import type { Zone } from '../game/cityMap';

const ZONE_TINTS: Record<Zone, { tint: string; outline: string }> = {
  residential: { tint: 'rgba(84, 132, 206, 0.20)', outline: 'rgba(126, 176, 240, 0.5)' },
  commercial: { tint: 'rgba(224, 178, 74, 0.20)', outline: 'rgba(244, 206, 120, 0.55)' },
  industrial: { tint: 'rgba(178, 92, 70, 0.20)', outline: 'rgba(214, 128, 104, 0.55)' },
};
import type { CityCamera } from './camera';
import { TILE_H, TILE_W, getShadow, getSprite, getTexture } from './textures';

export interface CityViewOptions {
  hoverTile?: { x: number; y: number } | null;
  ghostBuildingId?: string | null;
  ghostValid?: boolean;
  selectedTile?: { x: number; y: number } | null;
  roadDragPreview?: number[] | null;
  showGrid?: boolean;
  /** 0..100 per tile, from game/landValue. Enables the heat overlay. */
  landValue?: Uint8Array | null;
  showLandValue?: boolean;
  /** Fading upgrade/spawn badges: tile index -> level + age (0..1 remaining). */
  badges?: Map<number, { level: number; kind: 'spawn' | 'upgrade'; remaining: number }> | null;
}

export interface TileRect {
  sx: number;
  sy: number;
  w: number;
  h: number;
}

export function drawCity(
  ctx: CanvasRenderingContext2D,
  map: CityMap,
  camera: CityCamera,
  opts: CityViewOptions = {},
): number {
  const range = camera.visibleRange();
  const grass = getTexture('grass');
  const sand = getTexture('sand');
  const stone = getTexture('stone');
  const water = getTexture('water');
  const roadTex = getTexture('road');

  // Ground backdrop: deep navy so the warm land diamonds and gold HUD sit on
  // the same page colour as every other screen.
  const sky = ctx.createLinearGradient(0, 0, 0, camera.viewHeight);
  sky.addColorStop(0, '#0C1634');
  sky.addColorStop(1, '#080E20');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, camera.viewWidth, camera.viewHeight);

  const tw = TILE_W * camera.zoom;
  const th = TILE_H * camera.zoom;

  let drawn = 0;
  const maxDiag = range.y1 + range.x1;
  const minDiag = range.y0 + range.x0;

  // Terrain pass: strict painter order along the diagonal.
  for (let diag = minDiag; diag <= maxDiag; diag++) {
    for (let x = range.x0; x <= range.x1; x++) {
      const y = diag - x;
      if (y < range.y0 || y > range.y1) continue;
      const tile = map.tiles[y * CITY_SIZE + x];
      if (!tile) continue;
      const p = camera.toScreen(x, y);
      const drawX = p.x - tw / 2;
      const drawY = p.y;
      const tex = tile.terrain === 'water' ? water : tile.terrain === 'sand' ? sand : tile.terrain === 'stone' ? stone : grass;

      // Zone tint sits on top of the ground texture but under roads/sprites.
      if (tile.zone) {
        const meta = ZONE_TINTS[tile.zone];
        fillDiamond(ctx, p.x, p.y, tw, th, meta.tint);
        // A thin outline so zones read as districts, not washes of colour.
        ctx.save();
        ctx.strokeStyle = meta.outline;
        ctx.lineWidth = Math.max(1, camera.zoom);
        diamondPath(ctx, p.x, p.y, tw, th);
        ctx.stroke();
        ctx.restore();
      }

      if (opts.showLandValue && opts.landValue) {
        const v = opts.landValue[tile.i] ?? 50;
        fillDiamond(ctx, p.x, p.y, tw, th, landColour(v));
      }

      if (tile.road) {
        ctx.drawImage(roadTex, drawX, drawY, tw, th);
        // Road needs the underlying terrain at the edges for a natural blend.
        drawn++;
      } else {
        ctx.drawImage(tex, drawX, drawY, tw, th);
      }
      drawn++;

      // Selection and hover halos go under sprites.
      if (opts.selectedTile && opts.selectedTile.x === x && opts.selectedTile.y === y) {
        fillDiamond(ctx, p.x, p.y, tw, th, 'rgba(243,199,102,0.42)');
      }
      if (opts.hoverTile && opts.hoverTile.x === x && opts.hoverTile.y === y && !opts.ghostBuildingId) {
        fillDiamond(ctx, p.x, p.y, tw, th, 'rgba(255,255,255,0.12)');
      }
    }
  }

  // Sprite pass: iterate tiles that have buildings, sorted by depth.
  const built: Tile[] = [];
  for (let y = range.y0; y <= range.y1; y++) {
    for (let x = range.x0; x <= range.x1; x++) {
      const t = map.tiles[y * CITY_SIZE + x];
      if (t?.buildingId) built.push(t);
    }
  }
  built.sort((a, b) => {
    const ax = a.i % CITY_SIZE;
    const ay = Math.floor(a.i / CITY_SIZE);
    const bx = b.i % CITY_SIZE;
    const by = Math.floor(b.i / CITY_SIZE);
    return ax + ay - (bx + by) || ax - bx;
  });

  for (const t of built) {
    const x = t.i % CITY_SIZE;
    const y = Math.floor(t.i / CITY_SIZE);
    const p = camera.toScreen(x, y);
    const sprite = getSprite(t.buildingId!);
    if (!sprite) continue;
    const scale = camera.zoom;
    const baseY = p.y + th * 0.5;
    // Levels 2 and 3 stand a little taller, so growth is visible at a glance.
    const lift = 0.55 * (1 + (Math.max(1, t.level) - 1) * 0.09);
    const w = sprite.canvas.width * scale * lift;
    const h = sprite.canvas.height * scale * lift;
    // Strong projected shadow first, offset down-right as if the sun were
    // high and to the left. This is most of what makes a flat sprite read as
    // a standing building.
    const shadow = getShadow(t.buildingId!);
    if (shadow) {
      ctx.save();
      ctx.globalAlpha = 0.62;
      const sw = w * 1.22;
      const sh = h * 1.22;
      ctx.drawImage(
        shadow.canvas,
        p.x - sw / 2 + w * 0.22,
        baseY - sh + h * 0.02,
        sw,
        sh,
      );
      ctx.restore();
    }
    ctx.drawImage(sprite.canvas, p.x - w / 2, baseY - h, w, h);

    // Progress toward the next level: a thin gold bar at the base.
    if (t.anchor !== false && t.level < 3 && (t.growth ?? 0) > 0.02 && camera.zoom > 0.7) {
      const barW = tw * 0.56;
      const barH = Math.max(3, 4 * camera.zoom);
      const bx = p.x - barW / 2;
      const by = baseY + 2;
      fillRoundRectLocal(ctx, bx, by, barW, barH, 'rgba(0,0,0,0.45)');
      fillRoundRectLocal(
        ctx,
        bx,
        by,
        Math.max(1, barW * Math.min(1, t.growth ?? 0)),
        barH,
        t.level >= 2 ? '#f3c766' : '#7bbf8a',
      );
    }
  }

  // Level badges: a small coin with the numeral, fading out after an upgrade.
  if (opts.badges && opts.badges.size > 0) {
    for (const [index, badge] of [...opts.badges.entries()]) {
      const x = index % CITY_SIZE;
      const y = Math.floor(index / CITY_SIZE);
      const p = camera.toScreen(x, y);
      drawLevelBadge(ctx, p.x, p.y + th * 0.42, camera.zoom, badge.level, badge.kind, badge.remaining);
    }
  }

  // Ghost placement preview
  if (opts.ghostBuildingId && opts.hoverTile) {
    const { x, y } = opts.hoverTile;
    const p = camera.toScreen(x, y);
    fillDiamond(
      ctx,
      p.x,
      p.y,
      tw,
      th,
      opts.ghostValid ? 'rgba(110,200,130,0.42)' : 'rgba(210,80,70,0.42)',
    );
    const sprite = getSprite(opts.ghostBuildingId);
    if (sprite) {
      const w = sprite.canvas.width * camera.zoom * 0.55;
      const h = sprite.canvas.height * camera.zoom * 0.55;
      const baseY = p.y + th * 0.5;
      const shadow = getShadow(opts.ghostBuildingId);
      if (shadow) {
        ctx.save();
        ctx.globalAlpha = 0.4;
        ctx.drawImage(shadow.canvas, p.x - w * 0.56 + w * 0.22, baseY - h * 1.22, w * 1.22, h * 1.22);
        ctx.restore();
      }
      ctx.save();
      ctx.globalAlpha = 0.7;
      ctx.drawImage(sprite.canvas, p.x - w / 2, baseY - h, w, h);
      // Ghost tint over the sprite keeps the valid/invalid colour legible.
      ctx.globalCompositeOperation = 'source-atop';
      ctx.globalAlpha = 0.22;
      ctx.fillStyle = opts.ghostValid ? '#6EC882' : '#D25046';
      ctx.fillRect(p.x - w / 2, baseY - h, w, h);
      ctx.restore();
    }
  }

  // Road drag preview
  if (opts.roadDragPreview?.length) {
    for (const i of opts.roadDragPreview) {
      const x = i % CITY_SIZE;
      const y = Math.floor(i / CITY_SIZE);
      const p = camera.toScreen(x, y);
      fillDiamond(ctx, p.x, p.y, tw, th, 'rgba(230,200,140,0.4)');
    }
  }

  // Optional grid lines when zoomed in.
  if (opts.showGrid && camera.zoom > 0.9) drawGrid(ctx, camera, range);

  return drawn;
}

/** Land-value heat colours: cheap ground is blue-grey, dear ground is gold. */
function landColour(v: number): string {
  if (v >= 80) return 'rgba(240,196,96,0.34)';
  if (v >= 65) return 'rgba(213,183,98,0.26)';
  if (v >= 50) return 'rgba(120,150,120,0.18)';
  if (v >= 35) return 'rgba(96,108,130,0.20)';
  return 'rgba(72,74,96,0.28)';
}

function fillRoundRectLocal(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string,
): void {
  const r = Math.min(h / 2, 4);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

function drawLevelBadge(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  zoom: number,
  level: number,
  kind: 'spawn' | 'upgrade',
  remaining: number,
): void {
  const alpha = Math.max(0, Math.min(1, remaining));
  const lift = (1 - alpha) * 18 * zoom;
  const r = 15 * Math.max(0.75, zoom);
  const px = cx;
  const py = cy - lift;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.beginPath();
  ctx.arc(px, py, r, 0, Math.PI * 2);
  ctx.fillStyle = kind === 'upgrade' ? '#f3c766' : '#7bbf8a';
  ctx.fill();
  ctx.lineWidth = Math.max(1, 1.6 * zoom);
  ctx.strokeStyle = 'rgba(24,18,12,0.7)';
  ctx.stroke();
  ctx.fillStyle = '#231a12';
  ctx.font = `700 ${Math.round(19 * Math.max(0.75, zoom))}px ui-monospace, Menlo, monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(kind === 'upgrade' ? String(level) : '✦', px, py + 1);
  if (kind === 'upgrade') {
    // A small arrow above the numeral reads "went up".
    ctx.fillStyle = '#231a12';
    ctx.beginPath();
    ctx.moveTo(px + r * 0.62, py - r * 0.66);
    ctx.lineTo(px + r * 1.02, py - r * 0.04);
    ctx.lineTo(px + r * 0.22, py - r * 0.16);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function diamondPath(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  w: number,
  h: number,
): void {
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + w / 2, cy + h / 2);
  ctx.lineTo(cx, cy + h);
  ctx.lineTo(cx - w / 2, cy + h / 2);
  ctx.closePath();
}

function fillDiamond(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  w: number,
  h: number,
  fill: string,
): void {
  diamondPath(ctx, cx, cy, w, h);
  ctx.fillStyle = fill;
  ctx.fill();
}

function drawGrid(
  ctx: CanvasRenderingContext2D,
  camera: CityCamera,
  range: { x0: number; y0: number; x1: number; y1: number },
): void {
  ctx.save();
  ctx.strokeStyle = 'rgba(0,0,0,0.13)';
  ctx.lineWidth = 1;
  for (let x = range.x0; x <= range.x1 + 1; x++) {
    const a = camera.toScreen(x, range.y0);
    const b = camera.toScreen(x, range.y1 + 1);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  for (let y = range.y0; y <= range.y1 + 1; y++) {
    const a = camera.toScreen(range.x0, y);
    const b = camera.toScreen(range.x1 + 1, y);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  ctx.restore();
}

/** Which grid tile is under a screen point (diamond-accurate). */
export function pickTile(camera: CityCamera, sx: number, sy: number): { x: number; y: number } | null {
  // toGrid returns the fractional diamond-corner coordinate: the centre of
  // tile (x, y) reads as (x + 0.5, y + 0.5). Flooring — not rounding — maps
  // that back onto the tile the finger is actually over.
  const g = camera.toGrid(sx, sy);
  const x = Math.floor(g.x);
  const y = Math.floor(g.y);
  if (x < 0 || y < 0 || x >= CITY_SIZE || y >= CITY_SIZE) return null;
  // Confirm the point is actually inside the diamond, not just its bounding box.
  const p = camera.toScreen(x, y);
  const dx = Math.abs(sx - p.x) / (TILE_W * camera.zoom * 0.5);
  const dy = Math.abs(sy - (p.y + (TILE_H * camera.zoom) / 2)) / (TILE_H * camera.zoom * 0.5);
  if (dx + dy > 1) return null;
  return { x, y };
}
