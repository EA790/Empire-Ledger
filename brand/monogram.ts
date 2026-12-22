#!/usr/bin/env bun
/**
 * The TSBE monogram, rebuilt as geometry.
 *
 *   bun run brand/monogram.ts
 *
 * The reference is an isometric, three-shaded fold with a T–S–B–E cut through
 * it. The shading is the artifact: soft grey ramps that read as AI lighting,
 * plus edges that drift a few pixels across the same line. Tracing that would
 * carry both defects into the SVG.
 *
 * So the mark is re-authored instead, keeping what made it recognisable:
 *
 *   - the isometric hexagonal silhouette (a cube seen corner-on, 30° edges),
 *   - T S B E carved out of it as negative space,
 *
 * and dropping what was noise:
 *
 *   - every gradient and drop shadow; the field is one flat ink,
 *   - the perspective; the hexagon is a true isometric projection,
 *   - the wobble; T is a rectangle and a stem, E is a spine and three arms,
 *     B is a spine and two 180° bowls, S is two 180° arcs joined by one waist.
 *
 * Every curve here is a circular arc specified by three numbers, so the letters
 * are exactly reproducible and read at 24 px. There is no hand-placed Bézier
 * control point in the file.
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const HERE = import.meta.dir;
const SVG = join(HERE, 'svg');

/* ------------------------------------------------------------------ palette */

const INK = '#14171E';
const CREAM = '#FFF1DC';
const ORANGE = '#F5893A';

/* -------------------------------------------------------------- the hexagon */

/**
 * An isometric cube silhouette. The top and bottom are 30° edges — for every
 * 300 px across, 173 px down — which is what makes it read as a cube rather
 * than a flat stop-sign.
 */
const CUBE = {
  top: { x: 512, y: 150 },
  upperRight: { x: 812, y: 323 },
  lowerRight: { x: 812, y: 677 },
  bottom: { x: 512, y: 850 },
  lowerLeft: { x: 212, y: 677 },
  upperLeft: { x: 212, y: 323 },
} as const;

const hexagon = (): string => {
  const { top, upperRight, lowerRight, bottom, lowerLeft, upperLeft } = CUBE;
  return `M${top.x} ${top.y} L${upperRight.x} ${upperRight.y} L${lowerRight.x} ${lowerRight.y} L${bottom.x} ${bottom.y} L${lowerLeft.x} ${lowerLeft.y} L${upperLeft.x} ${upperLeft.y} Z`;
};

/* ---------------------------------------------------------------- the letters */

const CAP = 170; // cap height
const STROKE = 28; // monoline weight, same on every letter
const BASELINE = 585; // bottom of the letters
const TOP = BASELINE - CAP; // 415

const R = STROKE / 2; // 14

/** A closed polygon from points, two decimals each. */
const poly = (points: Array<[number, number]>): string =>
  `M${points.map(([x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`).join(' L')} Z`;

/**
 * T: crossbar and stem cut from one outline.
 *
 * Two overlapping rects look identical until they are rasterised, where the
 * seam between them can leave a hairline. One polygon has no seam at all.
 */
const letterT = (x: number, width: number, color: string): string => {
  const stem = x + (width - STROKE) / 2;
  return `<path fill="${color}" d="${poly([
    [x, TOP],
    [x + width, TOP],
    [x + width, TOP + STROKE],
    [stem + STROKE, TOP + STROKE],
    [stem + STROKE, BASELINE],
    [stem, BASELINE],
    [stem, TOP + STROKE],
    [x, TOP + STROKE],
  ])}"/>`;
};

/**
 * S: two 180° bowls joined by the waist that is tangent to both.
 *
 * The waist is a straight 45° segment through the mark's centre. A circle's
 * tangent at 45° sits at 45° around its rim, so putting each bowl's centre at
 * right angles to the waist makes the join tangent by construction — there is
 * no corner to file down, and the letter is symmetric under a half turn.
 *
 * Two constraints (the bowl must reach the cap line, and the letter has a set
 * width) fix the radius; the waist length falls out of them.
 */
const S_WIDTH = 112;
/** r(1 + (1+k) + k) = W/2 + CAP/2 - 2R, with k = cos 45°. */
const S_R = (S_WIDTH / 2 + CAP / 2 - 2 * R) / (2 + 2 * Math.SQRT1_2);
/** Half the waist, from the cap-height fit: k*s = (CAP/2 - R) - (1+k)*r. */
const S_HALF_WAIST = (CAP / 2 - R - (1 + Math.SQRT1_2) * S_R) / Math.SQRT1_2;

const letterS = (x: number, color: string): { width: number; svg: string } => {
  const r = S_R;
  const k = Math.SQRT1_2;
  const centre = { x: x + S_WIDTH / 2, y: 500 };
  const upper = {
    x: centre.x + k * (r - S_HALF_WAIST),
    y: centre.y - k * (r + S_HALF_WAIST),
  };
  const lower = { x: 2 * centre.x - upper.x, y: 2 * centre.y - upper.y };
  const at = (c: { x: number; y: number }, a: number) =>
    `${(c.x + r * Math.cos(a)).toFixed(2)} ${(c.y + r * Math.sin(a)).toFixed(2)}`;
  const A = -Math.PI / 4; // terminal and waist sit at ±45° on each bowl
  const d = [
    `M${at(upper, A)}`,
    `A${r.toFixed(2)} ${r.toFixed(2)} 0 0 0 ${at(upper, Math.PI - Math.PI / 4)}`,
    `L${at(lower, A)}`,
    `A${r.toFixed(2)} ${r.toFixed(2)} 0 0 1 ${at(lower, Math.PI - Math.PI / 4)}`,
  ].join(' ');
  return {
    width: S_WIDTH,
    svg: `<path d="${d}" fill="none" stroke="${color}" stroke-width="${STROKE}"/>`,
  };
};

/**
 * B: a spine and two half-annular bowls.
 *
 * The bowls are filled crescents rather than stroked arcs, so the outer edge
 * is exactly the arc's offset and the top of the letter is tangent-continuous
 * with the cap line. Stroking an arc leaves a butt cap at its start, which is
 * the small step that showed up at this size.
 */
const B_RX = 52;
const B_RY = 33;

const letterB = (x: number, color: string): { width: number; svg: string } => {
  // The bowl's apex sits on the spine's right edge, not its centreline: that is
  // the only placement where the cap line runs into the curve without a step.
  const cx = x + STROKE;
  const width = STROKE + B_RX + R;
  const bowl = (cy: number): string => {
    const ox = B_RX + R;
    const oy = B_RY + R;
    const ix = B_RX - R;
    const iy = B_RY - R;
    return (
      `M${cx.toFixed(2)} ${(cy - oy).toFixed(2)} ` +
      `A${ox} ${oy} 0 0 1 ${cx.toFixed(2)} ${(cy + oy).toFixed(2)} ` +
      `L${cx.toFixed(2)} ${(cy + iy).toFixed(2)} ` +
      `A${ix} ${iy} 0 0 0 ${cx.toFixed(2)} ${(cy - iy).toFixed(2)} Z`
    );
  };
  return {
    width,
    svg:
      `<rect x="${x}" y="${TOP}" width="${STROKE}" height="${CAP}" fill="${color}"/>` +
      `<path fill="${color}" d="${bowl(TOP + R + B_RY)} ${bowl(BASELINE - R - B_RY)}"/>`,
  };
};

/** E: a spine and three arms, cut from one outline. */
const letterE = (x: number, width: number, color: string): string => {
  const midTop = 500 - R;
  const midBottom = 500 + R;
  const arm = width - 18; // the middle arm is shortened, as type does
  return `<path fill="${color}" d="${poly([
    [x, TOP],
    [x + width, TOP],
    [x + width, TOP + STROKE],
    [x + STROKE, TOP + STROKE],
    [x + STROKE, midTop],
    [x + arm, midTop],
    [x + arm, midBottom],
    [x + STROKE, midBottom],
    [x + STROKE, BASELINE - STROKE],
    [x + width, BASELINE - STROKE],
    [x + width, BASELINE],
    [x, BASELINE],
  ])}"/>`;
};

/**
 * The row. Letters are placed by their own advance widths, so changing the
 * weight or cap height re-flows the mark instead of breaking its kerning.
 */
const T_WIDTH = 124;
const E_WIDTH = 118;
const GAP = 30;

/** Advance of the whole row, so callers can centre or scale it by one number. */
const rowWidth = (): number =>
  T_WIDTH + S_WIDTH + (STROKE + B_RX + R) + E_WIDTH + GAP * 3;

function monogramRow(color: string): string {
  const gap = GAP;
  const tWidth = T_WIDTH;
  const eWidth = E_WIDTH;
  const sWidth = letterS(0, color).width;
  const total = rowWidth();
  let x = 512 - total / 2;

  const parts: string[] = [];
  parts.push(letterT(x, tWidth, color));
  x += tWidth + gap;

  const s = letterS(x, color);
  parts.push(s.svg);
  x += s.width + gap;

  const b = letterB(x, color);
  parts.push(b.svg);
  x += b.width + gap;

  parts.push(letterE(x, eWidth, color));
  return `<g>${parts.join('')}</g>`;
}

/* -------------------------------------------------------------------- marks */

const svg = (viewBox: string, body: string, width?: number, height?: number): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}"` +
  (width ? ` width="${width}" height="${height ?? width}"` : '') +
  `>${body}</svg>`;

/**
 * The mark: ink hexagon, cream letters carved into it. Rects and strokes are
 * set to the cream by the caller so the same row works on either ground.
 */
const letters = (color: string): string => monogramRow(color);

const markSvg = (): string =>
  svg(
    '0 0 1024 1024',
    `<path d="${hexagon()}" fill="${INK}"/>${letters(CREAM)}`,
  );

/** Reverse: ink hexagon with cream letters, for dark grounds. */
const monoMarkSvg = (): string =>
  svg('0 0 1024 1024', `<path d="${hexagon()}" fill="${INK}" fill-rule="evenodd"/>${letters(CREAM)}`);

/** Full-bleed icon: ink field, cream letters, no hexagon edge to crop badly. */
const iconSvg = (): string =>
  svg('0 0 1024 1024', `<rect width="1024" height="1024" fill="${INK}"/>${letters(CREAM)}`);

/** Rounded icon: the hexagon on cream, which is the version that reads best. */
const tileSvg = (): string =>
  svg(
    '0 0 1024 1024',
    `<rect width="1024" height="1024" fill="${CREAM}"/><path d="${hexagon()}" fill="${INK}"/>${letters(CREAM)}`,
  );

/** Round launcher: same composition, circular ground. */
const roundSvg = (): string =>
  svg(
    '0 0 1024 1024',
    `<circle cx="512" cy="512" r="512" fill="${CREAM}"/><path d="${hexagon()}" fill="${INK}"/>${letters(CREAM)}`,
  );

/** Adaptive foreground: transparent, art inside the safe zone. */
const adaptiveSvg = (): string =>
  svg(
    '0 0 1024 1024',
    `<g transform="translate(512,512) scale(0.72) translate(-512,-512)"><path d="${hexagon()}" fill="${INK}"/>${letters(CREAM)}</g>`,
  );

/* ----------------------------------------------------------------- lockups */

const MONO = 'ui-monospace, SFMono-Regular, Menlo, Consolas, Liberation Mono, monospace';
const SLOGAN = 'If it fits, then continue.';

/**
 * The wordmark, set in the mark's own letters.
 *
 * Reusing the row means the lockups depend on no installed font: every curve in
 * "TSBE" is the geometry in this file, at whatever cap height the caller needs.
 * `x` is the left edge of the ink; `capCentre` is the vertical centre of the caps.
 */
const wordmark = (x: number, capCentre: number, cap: number, color: string): string => {
  const scale = cap / CAP;
  const left = 512 - rowWidth() / 2;
  const tx = x - left * scale;
  const ty = capCentre - 500 * scale;
  return (
    `<g transform="translate(${tx.toFixed(2)} ${ty.toFixed(2)}) scale(${scale.toFixed(5)})">` +
    `${monogramRow(color)}</g>`
  );
};

/** A mark scaled to fill a square badge of the given side, with `pad` clear. */
const badgeMark = (cx: number, cy: number, side: number, pad: number, color: string): string => {
  const scale = (side - pad * 2) / 700; // the hexagon is 700 tall
  return (
    `<g transform="translate(${cx} ${cy}) scale(${scale.toFixed(5)}) translate(-512 -500)">` +
    `<path d="${hexagon()}" fill="${color}"/>${letters(CREAM)}</g>`
  );
};

/**
 * Horizontal lockup: badge, wordmark, slogan. The slogan is live text — it is
 * copy, not lettering, so it stays editable: a designer can swap the face by
 * editing one attribute. It is set in a grotesque, so it sits beside the
 * geometric letters without competing with them.
 */
const horizontalSvg = (): string => {
  const sloganSize = 26;
  const slogan = 'If it fits, then continue.';
  return svg(
    '0 0 840 360',
    `<rect x="20" y="30" width="300" height="300" rx="24" fill="${CREAM}"/>
     ${badgeMark(170, 180, 300, 26, INK)}
     ${wordmark(360, 167, 96, INK)}
     <rect x="362" y="238" width="30" height="5" rx="2.5" fill="${ORANGE}"/>
     <text x="406" y="248" font-family="Liberation Sans, Inter, Helvetica Neue, Arial, sans-serif" font-size="${sloganSize}" fill="${INK}" letter-spacing="0.4">${slogan}</text>`,
    840,
    360,
  );
};

/** Stacked: badge above the wordmark, slogan beneath both. */
const stackedSvg = (): string => {
  const sloganSize = 30;
  const slogan = 'If it fits, then continue.';
  const cap = 110;
  const width = rowWidth() * (cap / CAP);
  return svg(
    '0 0 720 610',
    `<rect x="200" y="30" width="320" height="320" rx="26" fill="${CREAM}"/>
     ${badgeMark(360, 190, 320, 28, INK)}
     ${wordmark(360 - width / 2, 447, cap, INK)}
     <text x="360" y="564" text-anchor="middle" font-family="Liberation Sans, Inter, Helvetica Neue, Arial, sans-serif" font-size="${sloganSize}" fill="${INK}" letter-spacing="0.4">${slogan}</text>`,
    720,
    610,
  );
};

/* --------------------------------------------------------------------- main */

mkdirSync(SVG, { recursive: true });
const files: Record<string, string> = {
  'logo-tsbe-mark.svg': markSvg(),
  'logo-tsbe-mark-reverse.svg': monoMarkSvg(),
  'logo-tsbe-icon.svg': iconSvg(),
  'logo-tsbe-tile.svg': tileSvg(),
  'logo-tsbe-round.svg': roundSvg(),
  'logo-tsbe-foreground.svg': adaptiveSvg(),
  'logo-tsbe-lockup-horizontal.svg': horizontalSvg(),
  'logo-tsbe-lockup-stacked.svg': stackedSvg(),
};
for (const [name, body] of Object.entries(files)) {
  writeFileSync(join(SVG, name), `${body}\n`);
  console.log(`  svg  ${name.padEnd(32)} ${(body.length / 1024).toFixed(1)} KB`);
}
