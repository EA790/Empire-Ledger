/**
 * Strategic map renderer. Pure drawing: takes camera + state, paints.
 *
 * Performance rules that matter on a mid-range phone:
 *  - Path2D objects are built once per region and reused.
 *  - Culling by projected bbox before any path work.
 *  - Region fills are flat colours (no gradients/shadows inside loops).
 *  - Labels are only drawn for regions above a screen-size threshold.
 */

import type { Camera } from './camera';
import { biomeTint, type WorldModel, type RegionGeo } from './worldModel';
import type { GameState } from '../game/state';
import { totalUnits } from '../game/state';
import type { CivsData } from '../data/schemas';
import { COLORS, FONTS } from '../core/theme';

interface CachedPaths {
  land: Map<string, AnyPath>;
  region: Map<string, AnyPath>;
}

/** Path2D when available (browser/Android); string paths for headless checks. */
type AnyPath = Path2D | string;
/** Narrow helper so ctx.fill/stroke accept the union without casts at call sites. */
const asPath = (p: AnyPath): Path2D => p as Path2D;

let cache: { model: WorldModel; paths: CachedPaths } | null = null;

function makePath(d: string): AnyPath {
  return typeof Path2D !== 'undefined' ? new Path2D(d) : d;
}

function pathsFor(model: WorldModel): CachedPaths {
  if (cache?.model === model) return cache.paths;
  const land = new Map<string, AnyPath>();
  for (const l of model.landmasses) land.set(l.id, makePath(l.polygon.path));
  const region = new Map<string, AnyPath>();
  for (const r of model.regions) region.set(r.id, makePath(r.polygon.path));
  const paths: CachedPaths = { land, region };
  cache = { model, paths };
  return paths;
}

export interface MapViewOptions {
  hoveredRegionId?: string | null;
  selectedRegionId?: string | null;
  showLabels?: boolean;
  /** Civ colours for rival territory fills and stack badges. */
  civs?: CivsData;
}

export function drawMap(
  ctx: CanvasRenderingContext2D,
  model: WorldModel,
  camera: Camera,
  state: GameState,
  opts: MapViewOptions = {},
): void {
  const { viewWidth: w, viewHeight: h } = camera;
  const paths = pathsFor(model);

  // Sea
  const sea = ctx.createLinearGradient(0, 0, 0, h);
  sea.addColorStop(0, '#0d1b26');
  sea.addColorStop(1, '#0a141c');
  ctx.fillStyle = sea;
  ctx.fillRect(0, 0, w, h);

  ctx.save();
  // World -> screen transform, applied once.
  ctx.translate(w / 2, h / 2);
  ctx.scale(camera.scale, camera.scale);
  ctx.translate(-camera.centerX, -camera.centerY);

  // Land shadow/outline pass
  ctx.lineJoin = 'round';
  for (const l of model.landmasses) {
    const path = paths.land.get(l.id);
    if (!path || !camera.isVisible(l.polygon.bbox)) continue;
    ctx.fillStyle = '#1b2a26';
    ctx.fill(asPath(path));
  }

  // Region fills
  const visible: RegionGeo[] = [];
  for (const r of model.regions) {
    if (!camera.isVisible(r.polygon.bbox)) continue;
    visible.push(r);
    const path = paths.region.get(r.id);
    if (!path) continue;
    const owned = state.regions[r.id]?.owner;
    ctx.fillStyle = biomeTint(r.biome);
    ctx.fill(asPath(path));
    if (owned) {
      const civColor = opts.civs?.civs.find((c) => c.id === owned)?.color;
      ctx.save();
      ctx.globalAlpha = 0.5;
      ctx.fillStyle = owned === state.player.civId ? state.player.color : civColor ?? '#8f4a56';
      ctx.fill(asPath(path));
      ctx.restore();
    }
    if (opts.selectedRegionId === r.id) {
      ctx.save();
      ctx.globalAlpha = 0.28;
      ctx.fillStyle = COLORS.goldBright;
      ctx.fill(asPath(path));
      ctx.restore();
    }
  }

  // Borders, in world space so line width is compensated.
  const borderW = 1.4 / camera.scale;
  ctx.lineWidth = borderW;
  ctx.strokeStyle = 'rgba(12,10,8,0.55)';
  for (const r of visible) {
    const path = paths.region.get(r.id);
    if (path) ctx.stroke(asPath(path));
  }

  // Coastline highlight
  ctx.lineWidth = 2.2 / camera.scale;
  ctx.strokeStyle = 'rgba(214,196,152,0.28)';
  for (const l of model.landmasses) {
    const path = paths.land.get(l.id);
    if (path && camera.isVisible(l.polygon.bbox)) ctx.stroke(asPath(path));
  }

  // Army badges: one per region with a stack, coloured by owner.
  for (const stack of state.stacks) {
    const region = model.region(stack.regionId);
    if (!region) continue;
    const p = region.label;
    if (!camera.isVisible({ minX: p.x, minY: p.y, maxX: p.x, maxY: p.y })) continue;
    const color =
      stack.owner === state.player.civId
        ? state.player.color
        : opts.civs?.civs.find((c) => c.id === stack.owner)?.color ?? '#8f4a56';
    drawStackBadge(ctx, p.x, p.y, 1 / camera.scale, color, totalUnits(stack));
  }

  // City pins
  for (const city of Object.values(state.cities)) {
    const region = model.region(city.regionId);
    if (!region) continue;
    const p = region.label;
    if (!camera.isVisible({ minX: p.x, minY: p.y, maxX: p.x, maxY: p.y })) continue;
    drawPin(ctx, p.x, p.y, 1 / camera.scale, state.player.color);
  }

  ctx.restore();

  // Labels drawn in screen space so text stays crisp at every zoom.
  if (opts.showLabels !== false) {
    for (const r of model.regions) {
      if (!camera.isVisible(r.polygon.bbox)) continue;
      if (r.name.includes(' ')) continue;
      const s = camera.worldToScreen(r.label.x, r.label.y);
      if (s.x < -80 || s.y < -40 || s.x > w + 80 || s.y > h + 40) continue;
      const size = Math.max(0, Math.min(30, r.weight * camera.scale * 0.11));
      if (size < 11) continue;
      ctx.save();
      ctx.font = FONTS.display(size, 600);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(10,8,6,0.55)';
      ctx.fillText(r.name.toUpperCase(), s.x + 1.5, s.y + 1.5);
      ctx.fillStyle = 'rgba(243,230,208,0.88)';
      ctx.fillText(r.name.toUpperCase(), s.x, s.y);
      ctx.restore();
    }
  }
}

function drawStackBadge(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  invScale: number,
  color: string,
  count: number,
): void {
  const w = 44 * invScale;
  const h = 26 * invScale;
  const bx = x + 14 * invScale;
  const by = y - 40 * invScale;
  ctx.save();
  ctx.translate(bx, by);
  ctx.fillStyle = 'rgba(10,8,6,0.72)';
  ctx.beginPath();
  ctx.roundRect(0, 0, w, h, 6 * invScale);
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.6 * invScale;
  ctx.stroke();
  // Spear glyph
  ctx.strokeStyle = color;
  ctx.lineWidth = 2 * invScale;
  ctx.beginPath();
  ctx.moveTo(10 * invScale, h - 6 * invScale);
  ctx.lineTo(10 * invScale, 6 * invScale);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(7 * invScale, 10 * invScale);
  ctx.lineTo(10 * invScale, 5 * invScale);
  ctx.lineTo(13 * invScale, 10 * invScale);
  ctx.stroke();
  ctx.fillStyle = '#f3e6d0';
  ctx.font = `700 ${13 * invScale}px ui-monospace, monospace`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(count), 18 * invScale, h / 2 + 1);
  ctx.restore();
}

function drawPin(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  invScale: number,
  color: string,
): void {
  const r = 7 * invScale;
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath();
  ctx.arc(0, r * 0.7, r * 1.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#1a1208';
  ctx.lineWidth = 1.6 * invScale;
  ctx.stroke();
  ctx.restore();
}

/** Screen-space hit test for army badges, so tapping a stack selects it. */
export function hitTestStacks(
  model: WorldModel,
  camera: Camera,
  state: GameState,
  sx: number,
  sy: number,
): string | null {
  const r = 34;
  for (const stack of state.stacks) {
    const region = model.region(stack.regionId);
    if (!region) continue;
    const p = region.label;
    const s = camera.worldToScreen(p.x + 14, p.y - 40);
    if (Math.hypot(s.x - sx, s.y - sy) <= r) return stack.id;
  }
  return null;
}

/** Screen-space hit test for city pins (used before region hit test). */
export function hitTestPins(
  model: WorldModel,
  camera: Camera,
  state: GameState,
  sx: number,
  sy: number,
): string | null {
  const r = 26;
  for (const city of Object.values(state.cities)) {
    const region = model.region(city.regionId);
    if (!region) continue;
    const s = camera.worldToScreen(region.label.x, region.label.y);
    if (Math.hypot(s.x - sx, s.y - sy) <= r) return city.id;
  }
  return null;
}
