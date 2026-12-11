/**
 * Ancient-atlas backdrop for the menu and setup screens.
 *
 * The brief calls for a faded historical map under a dark navy wash. We draw
 * the real coastlines from the same world data the game plays on (not a stock
 * image, not blobs), then bury them under navy so they read as texture rather
 * than a map you could tap. The atlas is rasterised once into an offscreen
 * canvas: 141 regions is cheap to draw, but not 60 times a second.
 */

import { COLORS } from '../core/theme';
import type { WorldData } from '../data/schemas';
import { Projection } from '../world/projection';

interface Cached {
  key: string;
  canvas: HTMLCanvasElement;
}

let cached: Cached | null = null;

function atlas(width: number, height: number, world: WorldData): HTMLCanvasElement {
  const key = `${world.version}:${world.regions.length}:${width}x${Math.round(height)}`;
  if (cached && cached.key === key) return cached.canvas;

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width);
  canvas.height = Math.round(height);
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  // Deep navy ground, a touch lighter at the waterline.
  const sea = ctx.createLinearGradient(0, 0, 0, height);
  sea.addColorStop(0, '#0C1634');
  sea.addColorStop(0.55, COLORS.backdrop);
  sea.addColorStop(1, '#070C1B');
  ctx.fillStyle = sea;
  ctx.fillRect(0, 0, width, height);

  const proj = new Projection(world.bounds);
  // Wider than the screen so continents run off both edges like a torn page.
  const mapW = width * 2.05;
  const mapH = (mapW * proj.height) / proj.width;
  const originX = (width - mapW) / 2;
  const originY = height * 0.40 - mapH / 2;

  ctx.save();
  ctx.translate(originX, originY);
  ctx.scale(mapW / proj.width, mapH / proj.height);

  // Graticule first: meridians and parallels every 30 degrees.
  ctx.strokeStyle = 'rgba(212,175,55,0.055)';
  ctx.lineWidth = 2 / (mapW / proj.width);
  for (let lng = -180; lng <= 180; lng += 30) {
    const top = proj.project(lng, 84);
    const bottom = proj.project(lng, -84);
    ctx.beginPath();
    ctx.moveTo(top.x, top.y);
    ctx.lineTo(bottom.x, bottom.y);
    ctx.stroke();
  }
  for (let lat = -60; lat <= 60; lat += 30) {
    ctx.beginPath();
    for (let lng = -180; lng <= 180; lng += 6) {
      const p = proj.project(lng, lat);
      if (lng === -180) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();
  }

  // Land silhouette, filled even-odd so lakes and seas stay open.
  const land = world.landmasses[0];
  if (land) {
    for (const ring of land.polygons) {
      const poly = proj.projectPolygon(ring as ReadonlyArray<[number, number]>);
      ctx.beginPath();
      for (const r of poly.rings) {
        r.forEach((pt, i) => {
          if (i === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        });
        ctx.closePath();
      }
      ctx.fillStyle = 'rgba(212,175,55,0.085)';
      ctx.fill('evenodd');
    }
    for (const ring of land.polygons) {
      const poly = proj.projectPolygon(ring as ReadonlyArray<[number, number]>);
      ctx.beginPath();
      for (const r of poly.rings) {
        r.forEach((pt, i) => {
          if (i === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        });
        ctx.closePath();
      }
      ctx.strokeStyle = 'rgba(232,214,174,0.15)';
      ctx.lineWidth = 2.2 / (mapW / proj.width);
      ctx.stroke();
    }
  }

  // Faint region seams: the atlas is political as well as physical.
  ctx.strokeStyle = 'rgba(212,175,55,0.06)';
  ctx.lineWidth = 1.2 / (mapW / proj.width);
  for (const region of world.regions) {
    for (const ring of region.polygons) {
      const poly = proj.projectPolygon(ring as ReadonlyArray<[number, number]>);
      ctx.beginPath();
      for (const r of poly.rings) {
        r.forEach((pt, i) => {
          if (i === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        });
        ctx.closePath();
      }
      ctx.stroke();
    }
  }
  ctx.restore();

  // Navy wash. Strong enough to fade the atlas, light enough that coastlines
  // still texture the glass cards sitting on top.
  const wash = ctx.createLinearGradient(0, 0, 0, height);
  wash.addColorStop(0, 'rgba(10,17,40,0.70)');
  wash.addColorStop(0.45, 'rgba(10,17,40,0.58)');
  wash.addColorStop(1, 'rgba(6,11,26,0.88)');
  ctx.fillStyle = wash;
  ctx.fillRect(0, 0, width, height);

  cached = { key, canvas };
  return canvas;
}

/** Paints the faded atlas and its navy wash. */
export function drawAtlasBackdrop(
  ctx: CanvasRenderingContext2D,
  world: WorldData,
  width: number,
  height: number,
): void {
  if (typeof document === 'undefined') {
    ctx.fillStyle = COLORS.backdrop;
    ctx.fillRect(0, 0, width, height);
    return;
  }
  const sheet = atlas(width, height, world);
  ctx.drawImage(sheet, 0, 0, width, height);

  // Compass rose, top right, barely there.
  ctx.save();
  ctx.translate(width - 150, height * 0.115);
  ctx.strokeStyle = 'rgba(212,175,55,0.16)';
  ctx.fillStyle = 'rgba(212,175,55,0.16)';
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 78, Math.sin(a) * 78);
    ctx.lineTo(Math.cos(a + 0.35) * 20, Math.sin(a + 0.35) * 20);
    ctx.lineTo(0, 0);
    ctx.lineTo(Math.cos(a - 0.35) * 20, Math.sin(a - 0.35) * 20);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(Math.cos(a + Math.PI / 4) * 44, Math.sin(a + Math.PI / 4) * 44);
    ctx.lineTo(Math.cos(a + Math.PI / 2) * 66, Math.sin(a + Math.PI / 2) * 66);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(0, 0, 84, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Vignette so the centre of the screen feels lit.
  const vg = ctx.createRadialGradient(
    width / 2,
    height * 0.42,
    height * 0.16,
    width / 2,
    height * 0.42,
    height * 0.82,
  );
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(0,0,0,0.55)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, width, height);
}
