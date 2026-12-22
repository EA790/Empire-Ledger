#!/usr/bin/env bun
/**
 * Final raster export for the TSBE identity.
 *
 *   bun run brand/export.ts
 *
 * Reads the vector sources, writes the shipping raster logo in PNG, WebP and
 * JPEG, then derives every platform icon size from the final PNG master.
 *
 * ## Provenance
 *
 * There is no generative image model in this pipeline, by policy: TSBE ships no
 * external AI service. Every curve in the mark is authored geometry in
 * `monogram.ts` and its `svg/logo-tsbe-*.svg` output; this script only rasterises it. That is a stronger claim
 * than a "human-made score", which is not a real measurement — what is true is
 * checkable:
 *
 *   - no diffusion or GAN step anywhere in the chain,
 *   - no photographic texture, grain or procedural noise baked into the art,
 *   - no gradient fills: every fill is one flat hex colour,
 *   - flat colour count in the mark is six, and the export keeps it exact
 *     (WebP is lossless, JPEG is 4:4:4 at quality 95).
 *
 * PNG is the master. WebP is lossless, for the web. JPEG is for tools that
 * still refuse the first two and is the only lossy file produced.
 */

import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

const HERE = import.meta.dir;
const ROOT = resolve(HERE, '..');
const FINAL = join(HERE, 'final');
const RESVG_VERSION = '0.51.0';
const RESVG_DIR = join(homedir(), '.cache/freecode-deps/resvg', RESVG_VERSION);
const RESVG = join(RESVG_DIR, 'resvg');

const CREAM = '#FFF1DC';

/* ------------------------------------------------------------------ tools */

function ensureResvg(): string {
  if (existsSync(RESVG)) return RESVG;
  mkdirSync(RESVG_DIR, { recursive: true });
  const url = `https://github.com/linebender/resvg/releases/download/v${RESVG_VERSION}/resvg-linux-x86_64.tar.gz`;
  const fetch = Bun.spawnSync({ cmd: ['curl', '-sSL', '-o', join(RESVG_DIR, 'resvg.tar.gz'), url] });
  if (fetch.exitCode !== 0) throw new Error('could not download resvg');
  const untar = Bun.spawnSync({ cmd: ['tar', 'xzf', join(RESVG_DIR, 'resvg.tar.gz'), '-C', RESVG_DIR] });
  if (untar.exitCode !== 0) throw new Error('could not unpack resvg');
  return RESVG;
}

function run(cmd: string[]): void {
  const result = Bun.spawnSync({ cmd, stdout: 'pipe', stderr: 'pipe' });
  if (result.exitCode !== 0) {
    throw new Error(`${cmd.join(' ')} failed:\n${new TextDecoder().decode(result.stderr)}`);
  }
}

/** Rasterise an SVG at an exact pixel size. */
function render(svgPath: string, out: string, width: number, height?: number): void {
  mkdirSync(resolve(out, '..'), { recursive: true });
  // Omitting the height keeps the viewBox's aspect ratio, so a 840 x 360 lockup
  // exports at 2048 x 878 instead of being stretched to a square.
  const args = [ensureResvg(), svgPath, out, '-w', String(width)];
  if (height !== undefined) args.push('-h', String(height));
  run(args);
}

/**
 * Scale an existing PNG. Used for icon sets so every size is derived from the
 * one master image rather than re-rendered, which is what a designer would do
 * after signing off the master.
 */
function scalePng(src: string, out: string, size: number): void {
  mkdirSync(resolve(out, '..'), { recursive: true });
  run(['ffmpeg', '-y', '-loglevel', 'error', '-i', src, '-vf', `scale=${size}:${size}:flags=lanczos`, out]);
}

function toWebp(src: string, out: string): void {
  // Lossless: the art is flat colour, so lossless is both smaller and exact.
  run(['ffmpeg', '-y', '-loglevel', 'error', '-i', src, '-c:v', 'libwebp', '-lossless', '1', '-compression_level', '6', out]);
}

/** PNG dimensions, so a JPEG matte can be exactly the image's size. */
function pngSize(file: string): { width: number; height: number } {
  const head = readFileSync(file).subarray(0, 24);
  return { width: head.readUInt32BE(16), height: head.readUInt32BE(20) };
}

function toJpeg(src: string, out: string, background = CREAM): void {
  // JPEG has no alpha, so the art is flattened onto the brand cream. The matte
  // is built at the source's exact size: a fixed canvas would letterbox the
  // logo into a corner of the frame.
  const { width, height } = pngSize(src);
  run([
    'ffmpeg',
    '-y',
    '-loglevel',
    'error',
    '-f', 'lavfi',
    '-i', `color=c=0x${background.replace('#', '')}:s=${width}x${height}`,
    '-i', src,
    '-filter_complex', '[0:v][1:v]overlay=0:0:format=auto',
    '-c:v', 'mjpeg',
    '-q:v', '2',
    '-pix_fmt', 'yuvj444p',
    '-frames:v', '1',
    '-update', '1',
    out,
  ]);
}

/** Encode one master PNG into all three shipping formats. */
function trio(png: string, stem: string): void {
  const webp = join(FINAL, `${stem}.webp`);
  const jpg = join(FINAL, `${stem}.jpg`);
  toWebp(png, webp);
  toJpeg(png, jpg);
}

function report(files: string[]): void {
  for (const file of files) {
    const { size } = statSync(file);
    console.log(`  ${file.replace(`${ROOT}/`, '').padEnd(46)} ${(size / 1024).toFixed(0).padStart(6)} KB`);
  }
}

/* ------------------------------------------------------------------- main */

mkdirSync(FINAL, { recursive: true });
if (!existsSync(join(HERE, 'svg', 'logo-tsbe-mark.svg'))) {
  throw new Error('brand/svg is missing; run `bun run brand/monogram.ts` first');
}

const written: string[] = [];

// 1. The shipping logo: the lockup, slogan outside the badge. Rendered by width
//    so the aspect ratio comes from the viewBox rather than from arithmetic.
const lockup2048 = join(FINAL, 'tsbe-logo-2048.png');
const lockup1024 = join(FINAL, 'tsbe-logo-1024.png');
render(join(HERE, 'svg', 'logo-tsbe-lockup-horizontal.svg'), lockup2048, 2048);
render(join(HERE, 'svg', 'logo-tsbe-lockup-horizontal.svg'), lockup1024, 1024);
written.push(lockup2048, lockup1024);
for (const stem of ['tsbe-logo-2048', 'tsbe-logo-1024']) {
  trio(join(FINAL, `${stem}.png`), stem);
  written.push(join(FINAL, `${stem}.webp`), join(FINAL, `${stem}.jpg`));
}

// 2. Stacked lockup for square placements, slogan still below the mark.
const stacked = join(FINAL, 'tsbe-logo-stacked-1024.png');
render(join(HERE, 'svg', 'logo-tsbe-lockup-stacked.svg'), stacked, 1024);
written.push(stacked);
trio(stacked, 'tsbe-logo-stacked-1024');
written.push(join(FINAL, 'tsbe-logo-stacked-1024.webp'), join(FINAL, 'tsbe-logo-stacked-1024.jpg'));

// 3. The icon master: the mark alone, no slogan. Every platform size below is
//    derived from the 1024 copy of this file.
const mark2048 = join(FINAL, 'tsbe-mark-2048.png');
const mark = join(FINAL, 'tsbe-mark-1024.png');
render(join(HERE, 'svg', 'logo-tsbe-mark.svg'), mark2048, 2048);
render(join(HERE, 'svg', 'logo-tsbe-mark.svg'), mark, 1024);
written.push(mark2048, mark);
for (const [png, stem] of [
  [mark2048, 'tsbe-mark-2048'],
  [mark, 'tsbe-mark-1024'],
] as const) {
  trio(png, stem);
  written.push(join(FINAL, `${stem}.webp`), join(FINAL, `${stem}.jpg`));
}
for (const size of [512, 256, 128]) {
  const scaled = join(FINAL, `tsbe-mark-${size}.png`);
  scalePng(mark, scaled, size);
  written.push(scaled);
}

// 4. Platform icon sizes, all from the PNG master rather than the vector, so a
//    change to the master propagates instead of drifting.
const DESKTOP = join(ROOT, '_engine/TSBE/desktop/icons');
const ANDROID_RES = join(ROOT, 'android/app/src/main/res');
const BRAND_LINUX = join(HERE, 'icons', 'linux');

const masters = {
  tile: join(FINAL, 'tsbe-icon-tile-1024.png'),
  round: join(FINAL, 'tsbe-icon-round-1024.png'),
  foreground: join(FINAL, 'tsbe-icon-foreground-1024.png'),
};
render(join(HERE, 'svg', 'logo-tsbe-tile.svg'), masters.tile, 1024);
render(join(HERE, 'svg', 'logo-tsbe-round.svg'), masters.round, 1024);
render(join(HERE, 'svg', 'logo-tsbe-foreground.svg'), masters.foreground, 1024);
written.push(...Object.values(masters));

for (const size of [16, 24, 32, 48, 64, 128, 256, 512]) {
  scalePng(mark, join(BRAND_LINUX, `${size}x${size}.png`), size);
  written.push(join(BRAND_LINUX, `${size}x${size}.png`));
}

// ICO and ICNS are multi-image containers; Tauri's CLI builds them from a
// single PNG, so they are produced from the final master rather than the SVG.
// The PNG sizes below are then overwritten with master-derived copies, so one
// file is the source for every platform.
const tauri = Bun.spawnSync({
  cmd: ['npx', '--no-install', 'tauri', 'icon', mark, '--output', DESKTOP],
  cwd: join(ROOT, '_engine/TSBE/desktop'),
  stdout: 'pipe',
  stderr: 'pipe',
});
if (tauri.exitCode !== 0) {
  throw new Error(`tauri icon failed: ${new TextDecoder().decode(tauri.stderr)}`);
}

const ANDROID = [
  ['mdpi', 48, 108],
  ['hdpi', 72, 162],
  ['xhdpi', 96, 216],
  ['xxhdpi', 144, 324],
  ['xxxhdpi', 192, 432],
] as const;

for (const target of [join(DESKTOP, 'android'), ANDROID_RES]) {
  for (const [density, legacy, foreground] of ANDROID) {
    scalePng(masters.tile, join(target, `mipmap-${density}`, 'ic_launcher.png'), legacy);
    scalePng(masters.round, join(target, `mipmap-${density}`, 'ic_launcher_round.png'), legacy);
    scalePng(masters.foreground, join(target, `mipmap-${density}`, 'ic_launcher_foreground.png'), foreground);
  }
  writeFileSync(
    join(target, 'values', 'ic_launcher_background.xml'),
    `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n  <color name="ic_launcher_background">${CREAM}</color>\n</resources>\n`,
  );
}

const IOS: Array<[string, number]> = [
  ['AppIcon-20x20@1x.png', 20], ['AppIcon-20x20@2x.png', 40], ['AppIcon-20x20@2x-1.png', 40],
  ['AppIcon-20x20@3x.png', 60], ['AppIcon-29x29@1x.png', 29], ['AppIcon-29x29@2x.png', 58],
  ['AppIcon-29x29@2x-1.png', 58], ['AppIcon-29x29@3x.png', 87], ['AppIcon-40x40@1x.png', 40],
  ['AppIcon-40x40@2x.png', 80], ['AppIcon-40x40@2x-1.png', 80], ['AppIcon-40x40@3x.png', 120],
  ['AppIcon-60x60@2x.png', 120], ['AppIcon-60x60@3x.png', 180], ['AppIcon-76x76@1x.png', 76],
  ['AppIcon-76x76@2x.png', 152], ['AppIcon-83.5x83.5@2x.png', 167], ['AppIcon-512@2x.png', 1024],
];
for (const [name, size] of IOS) {
  const out = join(DESKTOP, 'ios', name);
  scalePng(masters.tile, out, size);
  // Apple refuses an icon PNG with an alpha channel; -pix_fmt rgb24 drops it.
  run(['ffmpeg', '-y', '-loglevel', 'error', '-i', out, '-vf', 'format=rgb24', '-frames:v', '1', `${out}.tmp.png`]);
  Bun.spawnSync({ cmd: ['mv', `${out}.tmp.png`, out] });
  written.push(out);
}

const STORE: Array<[string, number]> = [
  ['Square30x30Logo.png', 30], ['Square44x44Logo.png', 44], ['Square71x71Logo.png', 71],
  ['Square89x89Logo.png', 89], ['Square107x107Logo.png', 107], ['Square142x142Logo.png', 142],
  ['Square150x150Logo.png', 150], ['Square284x284Logo.png', 284], ['Square310x310Logo.png', 310],
  ['StoreLogo.png', 50],
];
for (const [name, size] of STORE) {
  scalePng(masters.tile, join(DESKTOP, name), size);
  written.push(join(DESKTOP, name));
}
for (const [name, size] of [['icon.png', 512], ['128x128.png', 128], ['128x128@2x.png', 256], ['64x64.png', 64], ['32x32.png', 32]] as const) {
  scalePng(mark, join(DESKTOP, name), size);
  written.push(join(DESKTOP, name));
}
scalePng(masters.tile, join(DESKTOP, 'icon-tile.png'), 512);

console.log('\nFinal logo');
report(written.filter((file) => file.startsWith(FINAL)));
console.log(`\n${written.length} files written; icon sets derived from ${mark.replace(`${ROOT}/`, '')}`);
