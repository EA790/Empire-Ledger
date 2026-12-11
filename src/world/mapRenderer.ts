/**
 * Strategic map renderer. Pure drawing: takes camera + state, paints.
 *
 * Performance rules that matter on a mid-range phone:
 *  - Path2D objects are built once per region and reused.
 *  - Culling by projected bbox before any path work.
 *  - Region fills are flat colours (no gradients/shadows inside loops).
 *  - Labels are only drawn for regions above a screen-size threshold.
 *
 * The map has three layers, in painting order:
 *  1. Sea and land, from real Natural Earth geometry (data/world.json).
 *  2. Region fills: biome tint, then an ownership wash so empires read at a
 *     glance without hiding the terrain.
 *  3. Ownership borders: a thick coloured stroke just inside each region's
 *     coast, so the empire outline follows the real coastline but stays
 *     visibly inland instead of bleeding into the sea.
 */

import type { Camera } from './camera';
import { biomeTint, type WorldModel, type RegionGeo } from './worldModel';
import type { GameState } from '../game/state';
import { totalUnits } from '../game/state';
import type { CivsData } from '../data/schemas';
import type { HistoricalBorders } from '../game/history';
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

/**
 * Enemy borders read as muted red, not their bright civ colour: the map is a
 * document first and a scoreboard second.
 */
function mutedBorder(color: string): string {
  const m = /^#([0-9a-f]{6})$/i.exec(color.trim());
  if (!m) return '#8C3A3A';
  const n = parseInt(m[1]!, 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  // Pull toward a desaturated brick red and darken slightly.
  const mix = (c: number, target: number) => Math.round(c * 0.45 + target * 0.55);
  const to2 = (v: number) => v.toString(16).padStart(2, '0');
  return `#${to2(mix(r, 140))}${to2(mix(g, 58))}${to2(mix(b, 58))}`;
}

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
  /** City pins and their names; the settings sheet can hide them. */
  showCityPins?: boolean;
  /** Civ colours for rival territory fills and stack badges. */
  civs?: CivsData;
  /** Era civs that are not in civs.json but hold land. */
  borders?: HistoricalBorders;
  /** Owner colour by civ id, supplied by the scene (player gold included). */
  ownerColor?: (civId: string) => string;
}

function ownerOf(state: GameState, regionId: string): string | null {
  return state.regions[regionId]?.owner ?? null;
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

  const colorFor = (civId: string): string => {
    if (opts.ownerColor) return opts.ownerColor(civId);
    if (civId === state.player.civId) return state.player.color;
    return (
      opts.civs?.civs.find((c) => c.id === civId)?.color ??
      opts.borders?.civs[civId]?.color ??
      '#8f4a56'
    );
  };

  // Ocean: Deep Navy (#0A1128) lifted toward royal blue at the top, because
  // on an OLED phone the old near-black bottom stop read as unpainted glass.
  // The water is now unmistakably blue while staying darker than any civ fill.
  const sea = ctx.createLinearGradient(0, 0, 0, h);
  sea.addColorStop(0, '#16294D');
  sea.addColorStop(0.5, '#11203F');
  sea.addColorStop(1, '#0C1730');
  ctx.fillStyle = sea;
  ctx.fillRect(0, 0, w, h);

  ctx.save();
  // World -> screen transform, applied once.
  ctx.translate(w / 2, h / 2);
  ctx.scale(camera.scale, camera.scale);
  ctx.translate(-camera.centerX, -camera.centerY);

  // Land base. A lighter fill under the regions gives a coastal shelf effect
  // where a region does not reach the coast (cells leave thin gaps at times).
  ctx.lineJoin = 'round';
  for (const l of model.landmasses) {
    const path = paths.land.get(l.id);
    if (!path || !camera.isVisible(l.polygon.bbox)) continue;
    // Coastal shelf: a slightly darker olive than any biome tint, so gaps
    // between Voronoi cells read as shallow water over land, not holes.
    ctx.fillStyle = '#6F6C58';
    ctx.fill(asPath(path));
  }

  const visible: RegionGeo[] = [];
  for (const r of model.regions) {
    if (!camera.isVisible(r.polygon.bbox)) continue;
    visible.push(r);
    const path = paths.region.get(r.id);
    if (!path) continue;
    ctx.fillStyle = biomeTint(r.biome);
    ctx.fill(asPath(path));

    const owner = ownerOf(state, r.id);
    if (owner) {
      // Faint ownership wash only: the border carries the message, so the
      // land keeps its beige/olive reading underneath.
      ctx.save();
      ctx.globalAlpha = owner === state.player.civId ? 0.24 : 0.3;
      ctx.fillStyle = colorFor(owner);
      ctx.fill(asPath(path));
      ctx.restore();
    }
    if (opts.selectedRegionId === r.id) {
      ctx.save();
      ctx.globalAlpha = 0.3;
      ctx.fillStyle = COLORS.goldBright;
      ctx.fill(asPath(path));
      ctx.restore();
    }
  }

  // Thin neutral seams so neighbouring cells of the same owner stay legible.
  const seam = 1.1 / camera.scale;
  ctx.lineWidth = seam;
  ctx.strokeStyle = 'rgba(10,17,40,0.35)';
  for (const r of visible) {
    const path = paths.region.get(r.id);
    if (path) ctx.stroke(asPath(path));
  }

  // Ownership borders: thick, coloured, one pass per civ so shared edges
  // between two regions of the same empire do not draw internal lines twice.
  const owned = visible.filter((r) => ownerOf(state, r.id));
  if (owned.length > 0) {
    const width = Math.max(3.2, 5.6 / Math.max(0.55, camera.scale));
    // Enemies first, then the player, so your own gold line is never buried
    // under a neighbour's stroke where two empires share an edge.
    const ordered = [...owned].sort((a, b) => {
      const ap = ownerOf(state, a.id) === state.player.civId ? 1 : 0;
      const bp = ownerOf(state, b.id) === state.player.civId ? 1 : 0;
      return ap - bp;
    });
    for (const r of ordered) {
      const path = paths.region.get(r.id);
      if (!path) continue;
      const owner = ownerOf(state, r.id)!;
      const mine = owner === state.player.civId;
      ctx.save();
      // Dark casing under the colour keeps the stroke readable over any biome.
      ctx.lineWidth = width * 1.9;
      ctx.strokeStyle = mine ? 'rgba(4,8,18,0.6)' : 'rgba(6,5,4,0.35)';
      ctx.stroke(asPath(path));
      ctx.lineWidth = mine ? width * 1.35 : width * 0.9;
      ctx.strokeStyle = mine ? COLORS.gold : mutedBorder(colorFor(owner));
      if (mine) {
        // Subtle glow, the one place on the map that emits light.
        ctx.shadowColor = 'rgba(212,175,55,0.55)';
        ctx.shadowBlur = 14 / Math.max(0.4, camera.scale);
      }
      ctx.stroke(asPath(path));
      ctx.restore();
    }
  }

  // Coastline: bright, twice the seam width, drawn last so it caps borders at
  // the water's edge and the map reads as land against sea.
  ctx.lineWidth = 2.4 / camera.scale;
  ctx.strokeStyle = 'rgba(240,230,206,0.55)';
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
    drawStackBadge(ctx, p.x, p.y, 1 / camera.scale, colorFor(stack.owner), totalUnits(stack));
  }

  // City pins, only for the player: rival capitals are found on the sheet.
  for (const city of Object.values(state.cities)) {
    if (city.owner !== state.player.civId) continue;
    const p = pinPoint(model, city);
    if (!p) continue;
    if (!camera.isVisible({ minX: p.x, minY: p.y, maxX: p.x, maxY: p.y })) continue;
    drawPin(ctx, p.x, p.y, 1 / camera.scale, state.player.color);
  }

  ctx.restore();

  // Labels drawn in screen space so text stays crisp at every zoom.
  if (opts.showLabels !== false) {
    const placed: Array<{ name: string; x: number; y: number; size: number; owner: string | null }> = [];
    for (const r of model.regions) {
      if (!camera.isVisible(r.polygon.bbox)) continue;
      const s = camera.worldToScreen(r.label.x, r.label.y);
      if (s.x < -80 || s.y < -40 || s.x > w + 80 || s.y > h + 40) continue;
      const size = Math.max(0, Math.min(30, r.weight * camera.scale * 0.11));
      if (size < 11) continue;
      const text = r.name.toUpperCase();
      ctx.save();
      ctx.font = FONTS.display(size, 600);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      // Keep labels fully on screen: a region hanging off the edge used to
      // render half a word ("HAN CHIN"). Clamp the centre so the whole label
      // stays inside the band with a small margin.
      const halfW = ctx.measureText(text).width / 2;
      const pad = 8;
      const lx = Math.max(pad + halfW, Math.min(w - pad - halfW, s.x));
      ctx.restore();
      if (halfW * 2 > w - pad * 2) continue;
      placed.push({ name: text, x: lx, y: s.y, size, owner: ownerOf(state, r.id) });
    }

    for (const l of placed) {
      ctx.save();
      ctx.font = FONTS.display(l.size, 600);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(6,5,4,0.72)';
      ctx.fillText(l.name, l.x + 1.5, l.y + 1.5);
      ctx.fillStyle = l.owner ? 'rgba(250,242,226,0.95)' : 'rgba(232,222,198,0.72)';
      ctx.fillText(l.name, l.x, l.y);
      ctx.restore();
    }

    // Cities appear only once the camera is close enough to care: at 1.45x
    // the band shows roughly a country, which is the moment a player asks
    // "what is this town?". Every place in view gets a pin, and owner-held
    // ones are tinted with the owner's colour.
    if (opts.showCityPins !== false && camera.zoom >= 1.45) {
      const showNames = camera.zoom >= 1.75;
      const ranked = [...model.places].sort((a, b) => placeRank(a) - placeRank(b));
      let named = 0;
      for (const place of ranked) {
        const s = camera.worldToScreen(place.x, place.y);
        if (s.x < -40 || s.y < -40 || s.x > w + 40 || s.y > h + 40) continue;
        const owner = ownerOf(state, place.regionId);
        const color = owner ? colorFor(owner) : 'rgba(226,214,190,0.9)';
        const r = place.kind === 'capital' ? 6 : 4.5;
        ctx.save();
        ctx.beginPath();
        ctx.arc(s.x, s.y, r + 1.6, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(6,10,22,0.65)';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.fill();
        ctx.restore();

        if (!showNames || named >= 34) continue;
        const font = FONTS.body(place.kind === 'capital' ? 21 : 18, 600);
        ctx.save();
        ctx.font = font;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        const tw = ctx.measureText(place.name).width;
        if (tw > 190) {
          ctx.restore();
          continue;
        }
        const ly = s.y + r + 5;
        ctx.fillStyle = 'rgba(6,10,22,0.55)';
        ctx.fillRect(s.x - tw / 2 - 5, ly - 2, tw + 10, 24);
        ctx.fillStyle = 'rgba(244,238,226,0.95)';
        ctx.fillText(place.name, s.x, ly);
        ctx.restore();
        named += 1;
      }
    }

    // Land no people holds is still playable, and the map says so — but only
    // for the largest few regions in view. A second line on every hamlet turned
    // the whole map into a wall of small caps.
    const open = placed
      .filter((l) => !l.owner && l.size >= 13)
      .sort((a, b) => b.size - a.size)
      .slice(0, 5);
    for (const l of open) {
      ctx.save();
      ctx.font = FONTS.body(Math.max(9, l.size * 0.44), 600);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const tag = 'UNCLAIMED LAND';
      const tagW = ctx.measureText(tag).width / 2;
      if (tagW * 2 <= w - 16) {
        const tx = Math.max(8 + tagW, Math.min(w - 8 - tagW, l.x));
        const ty = l.y + l.size * 0.86;
        ctx.fillStyle = 'rgba(6,10,22,0.6)';
        ctx.fillText(tag, tx + 1, ty + 1);
        ctx.fillStyle = 'rgba(143,160,190,0.85)';
        ctx.fillText(tag, tx, ty);
      }
      ctx.restore();
    }
  }
}

/** Cities draw on their real capital place, falling back to the region label. */
function pinPoint(model: WorldModel, city: { regionId: string }): { x: number; y: number } | null {
  const places = model.placesByRegion.get(city.regionId) ?? [];
  const capital = places.find((p) => p.kind === 'capital') ?? places[0];
  if (capital) return { x: capital.x, y: capital.y };
  const region = model.region(city.regionId);
  return region ? region.label : null;
}

/** Capitals first, then cities, then ports: labels fill in by importance. */
function placeRank(place: { kind: string }): number {
  return place.kind === 'capital' ? 0 : place.kind === 'city' ? 1 : 2;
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
    if (city.owner !== state.player.civId) continue;
    const p = pinPoint(model, city);
    if (!p) continue;
    const s = camera.worldToScreen(p.x, p.y);
    if (Math.hypot(s.x - sx, s.y - sy) <= r) return city.id;
  }
  return null;
}
