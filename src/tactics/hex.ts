/**
 * Hex geometry for the tactical layers (war and city).
 *
 * Pointy-top axial coordinates, the standard layout for a battle map: rows read
 * left to right, and every hex has six neighbours at a constant distance from
 * its centre. Distances are true hex distances, so "adjacent" means one step on
 * the grid, not a straight-line guess.
 *
 * The strategic map deliberately does not use this: it draws real Earth
 * coastlines from Natural Earth data. Hexes are for tactical space only.
 */

export interface Hex {
  q: number;
  r: number;
}

export interface Point {
  x: number;
  y: number;
}

/** Six neighbour offsets in axial coordinates. */
export const HEX_DIRECTIONS: ReadonlyArray<Hex> = [
  { q: 1, r: 0 },
  { q: 1, r: -1 },
  { q: 0, r: -1 },
  { q: -1, r: 0 },
  { q: -1, r: 1 },
  { q: 0, r: 1 },
];

export function hexKey(h: Hex): string {
  return `${h.q},${h.r}`;
}

export function hexEquals(a: Hex, b: Hex): boolean {
  return a.q === b.q && a.r === b.r;
}

export function hexNeighbours(h: Hex): Hex[] {
  return HEX_DIRECTIONS.map((d) => ({ q: h.q + d.q, r: h.r + d.r }));
}

/** Axial distance: how many steps between two hexes. */
export function hexDistance(a: Hex, b: Hex): number {
  const dq = a.q - b.q;
  const dr = a.r - b.r;
  const ds = -dq - dr;
  return Math.max(Math.abs(dq), Math.abs(dr), Math.abs(ds));
}

/** 0..1 progress used to animate borders that breathe in and out. */
export function breath(t: number, phase = 0): number {
  return 0.5 + 0.5 * Math.sin(t + phase);
}

export interface HexLayout {
  size: number;
  originX: number;
  originY: number;
}

export function hexToPixel(h: Hex, layout: HexLayout): Point {
  const { size, originX, originY } = layout;
  const x = size * Math.sqrt(3) * (h.q + h.r / 2) + originX;
  const y = size * 1.5 * h.r + originY;
  return { x, y };
}

/** Cube rounding, so a screen point always maps to exactly one hex. */
export function pixelToHex(p: Point, layout: HexLayout): Hex {
  const { size, originX, originY } = layout;
  const px = (p.x - originX) / size;
  const py = (p.y - originY) / size;
  const q = (Math.sqrt(3) / 3) * px - (1 / 3) * py;
  const r = (2 / 3) * py;
  // Fractional axial -> cube, then round with the largest-error correction.
  const x = q;
  const z = r;
  const y = -x - z;
  let rx = Math.round(x);
  let ry = Math.round(y);
  let rz = Math.round(z);
  const dx = Math.abs(rx - x);
  const dy = Math.abs(ry - y);
  const dz = Math.abs(rz - z);
  if (dx > dy && dx > dz) rx = -ry - rz;
  else if (dy > dz) ry = -rx - rz;
  else rz = -rx - ry;
  return { q: rx, r: rz };
}

/** Trace the six corners of a hex for canvas drawing. */
export function hexCorners(center: Point, size: number): Point[] {
  const corners: Point[] = [];
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 180) * (60 * i - 30);
    corners.push({
      x: center.x + size * Math.cos(angle),
      y: center.y + size * Math.sin(angle),
    });
  }
  return corners;
}

export function hexPath(ctx: CanvasRenderingContext2D, center: Point, size: number): void {
  const corners = hexCorners(center, size);
  ctx.beginPath();
  corners.forEach((c, i) => {
    if (i === 0) ctx.moveTo(c.x, c.y);
    else ctx.lineTo(c.x, c.y);
  });
  ctx.closePath();
}

/** Regular rectangular map of hexes, indexed by column and row. */
export function hexField(cols: number, rows: number): Hex[] {
  const out: Hex[] = [];
  for (let r = 0; r < rows; r++) {
    for (let q = 0; q < cols; q++) {
      // Offset every other row so the field reads as a proper honeycomb.
      out.push({ q: q - Math.floor(r / 2), r });
    }
  }
  return out;
}

/** Shortest walk from `from` to `to`, excluding the origin hex. */
export function hexLine(from: Hex, to: Hex): Hex[] {
  const n = hexDistance(from, to);
  if (n === 0) return [];
  const path: Hex[] = [];
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    const x = from.q + (to.q - from.q) * t;
    const z = from.r + (to.r - from.r) * t;
    const y = -x - z;
    let rx = Math.round(x);
    let ry = Math.round(y);
    let rz = Math.round(z);
    const dx = Math.abs(rx - x);
    const dy = Math.abs(ry - y);
    const dz = Math.abs(rz - z);
    if (dx > dy && dx > dz) rx = -ry - rz;
    else if (dy > dz) ry = -rx - rz;
    else rz = -rx - ry;
    path.push({ q: rx, r: rz });
  }
  return path;
}
