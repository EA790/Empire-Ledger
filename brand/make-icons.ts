#!/usr/bin/env bun
/**
 * Brand asset build for TSBE.
 *
 * The mark is the monogram defined in `monogram.ts`: an isometric hexagon with
 * T–S–B–E cut out of it. This script consumes those vectors and rasterises them
 * into every platform set (PNG, ICO, ICNS, Android, iOS). It does not draw the
 * mark itself, so the icon set can never drift from the app icon the UI ships.
 *
 *   bun run brand/make-icons.ts            # SVGs checked, every platform set
 *   bun run brand/make-icons.ts svg        # confirm the monogram vectors exist
 *   bun run brand/make-icons.ts icons      # icons only
 *
 * If the vectors are missing (a fresh checkout), `monogram.ts` runs first.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { deflateSync, inflateSync } from 'node:zlib';

const HERE = import.meta.dir;
const ROOT = resolve(HERE, '..');
const RESVG_VERSION = '0.51.0';
const RESVG_DIR = join(homedir(), '.cache/freecode-deps/resvg', RESVG_VERSION);
const RESVG = join(RESVG_DIR, 'resvg');

const CREAM = '#FFF1DC';

const DESKTOP = join(ROOT, '_engine/TSBE/desktop/icons');
const ANDROID_RES = join(ROOT, 'android/app/src/main/res');

/* ------------------------------------------------------------------ resvg */

function ensureResvg(): string {
  if (existsSync(RESVG)) return RESVG;
  mkdirSync(RESVG_DIR, { recursive: true });
  const url = `https://github.com/linebender/resvg/releases/download/v${RESVG_VERSION}/resvg-linux-x86_64.tar.gz`;
  console.log(`fetching resvg ${RESVG_VERSION}`);
  const fetch = Bun.spawnSync({ cmd: ['curl', '-sSL', '-o', join(RESVG_DIR, 'resvg.tar.gz'), url], stdout: 'inherit', stderr: 'inherit' });
  if (fetch.exitCode !== 0) throw new Error('could not download resvg');
  const untar = Bun.spawnSync({ cmd: ['tar', 'xzf', join(RESVG_DIR, 'resvg.tar.gz'), '-C', RESVG_DIR], stdout: 'inherit', stderr: 'inherit' });
  if (untar.exitCode !== 0) throw new Error('could not unpack resvg');
  return RESVG;
}

function render(svg: string, out: string, size: number): string {
  const tmp = join('/tmp', `tsbe-brand-${process.pid}.svg`);
  writeFileSync(tmp, svg);
  mkdirSync(resolve(out, '..'), { recursive: true });
  const result = Bun.spawnSync({
    cmd: [ensureResvg(), tmp, out, '-w', String(size), '-h', String(size)],
    stdout: 'pipe',
    stderr: 'pipe',
  });
  if (result.exitCode !== 0) {
    throw new Error(`resvg failed for ${out}: ${new TextDecoder().decode(result.stderr)}`);
  }
  return out;
}

/* ----------------------------------------------------------------- monogram */

const SVG_DIR = join(HERE, 'svg');
const MONOGRAM_SVGS = [
  'logo-tsbe-mark.svg',
  'logo-tsbe-tile.svg',
  'logo-tsbe-round.svg',
  'logo-tsbe-foreground.svg',
  'logo-tsbe-mark-reverse.svg',
  'logo-tsbe-lockup-horizontal.svg',
  'logo-tsbe-lockup-stacked.svg',
];

/** Build the monogram vectors if they are not already on disk. */
function ensureMonogram(): void {
  if (MONOGRAM_SVGS.every((name) => existsSync(join(SVG_DIR, name)))) return;
  console.log('  build  monogram vectors');
  const result = Bun.spawnSync({
    cmd: [process.execPath, join(HERE, 'monogram.ts')],
    stdout: 'inherit',
    stderr: 'inherit',
  });
  if (result.exitCode !== 0) throw new Error('could not build the monogram SVGs');
}

/** Read one monogram SVG whole; resvg renders it at whatever size is asked. */
const readMark = (name: string): string => {
  ensureMonogram();
  return readFileSync(join(SVG_DIR, name), 'utf8');
};

/** The mark: ink hexagon, cream letters, square. App icons and favicons. */
const markSvg = (): string => readMark('logo-tsbe-mark.svg');
/** Rounded app icon on a cream field. */
const tileSvg = (): string => readMark('logo-tsbe-tile.svg');
/** Legacy round launcher. */
const roundSvg = (): string => readMark('logo-tsbe-round.svg');
/** Adaptive foreground: transparent, inside the 66% safe zone. */
const adaptiveSvg = (): string => readMark('logo-tsbe-foreground.svg');
/** Single-colour reverse mark for stamps and one-ink print. */
const monoMarkSvg = (): string => readMark('logo-tsbe-mark-reverse.svg');
/** Horizontal lockup: mark, wordmark, slogan. */
const horizontalSvg = (): string => readMark('logo-tsbe-lockup-horizontal.svg');
/** Stacked lockup. */
const stackedSvg = (): string => readMark('logo-tsbe-lockup-stacked.svg');

/* ---------------------------------------------------------------- PNG utils */

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const byte of bytes) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

interface Png {
  width: number;
  height: number;
  colorType: number;
  data: Buffer;
}

function readPng(path: string): Png {
  const file = readFileSync(path);
  const width = file.readUInt32BE(16);
  const height = file.readUInt32BE(20);
  const colorType = file[25];
  const idat: Buffer[] = [];
  let at = 8;
  while (at < file.length) {
    const length = file.readUInt32BE(at);
    const type = file.toString('latin1', at + 4, at + 8);
    const body = file.subarray(at + 8, at + 8 + length);
    if (type === 'IDAT') idat.push(body);
    at += 12 + length;
  }
  return { width, height, colorType, data: inflateSync(Buffer.concat(idat)) };
}

function chunk(type: string, body: Buffer): Buffer {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(body.length, 0);
  head.write(type, 4, 'latin1');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([Buffer.from(type, 'latin1'), body])), 0);
  return Buffer.concat([head, body, crc]);
}

function writePng(path: string, width: number, height: number, rgbRows: Buffer): void {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // truecolour, no alpha
  const file = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(rgbRows, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
  writeFileSync(path, file);
}

/**
 * Flatten RGBA to RGB. Apple rejects an icon whose PNG carries an alpha
 * channel, and resvg always writes RGBA, so the channel is dropped here rather
 * than after the fact by hand.
 */
function opaque(src: string): string {
  const png = readPng(src);
  if (png.colorType !== 6) return src;
  const { width, height, data } = png;
  const stride = width * 4;
  const out = Buffer.alloc(height * (width * 3 + 1));
  const raw = Buffer.alloc(stride);
  const prior = Buffer.alloc(stride);
  for (let y = 0; y < height; y += 1) {
    const filter = data[y * (stride + 1)];
    const row = data.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let i = 0; i < stride; i += 1) {
      const a = i >= 4 ? raw[i - 4] : 0;
      const b = prior[i];
      const c = i >= 4 ? prior[i - 4] : 0;
      let value = row[i];
      if (filter === 1) value += a;
      else if (filter === 2) value += b;
      else if (filter === 3) value += (a + b) >> 1;
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        value += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      raw[i] = value & 0xff;
    }
    const base = y * (width * 3 + 1);
    for (let x = 0; x < width; x += 1) {
      out[base + 1 + x * 3] = raw[x * 4];
      out[base + 2 + x * 3] = raw[x * 4 + 1];
      out[base + 3 + x * 3] = raw[x * 4 + 2];
    }
    raw.copy(prior);
  }
  writePng(src, width, height, out);
  return src;
}

/* ------------------------------------------------------------- icon formats */

function writeIco(files: string[], out: string): void {
  mkdirSync(resolve(out, '..'), { recursive: true });
  const images = files.map((file) => ({ file, data: readFileSync(file), size: readPng(file).width }));
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  const entries = Buffer.alloc(16 * images.length);
  let offset = 6 + entries.length;
  images.forEach((image, index) => {
    const at = index * 16;
    entries[at] = image.size >= 256 ? 0 : image.size;
    entries[at + 1] = image.size >= 256 ? 0 : image.size;
    entries[at + 2] = 0;
    entries[at + 3] = 0;
    entries.writeUInt16LE(1, at + 4);
    entries.writeUInt16LE(32, at + 6);
    entries.writeUInt32LE(image.data.length, at + 8);
    entries.writeUInt32LE(offset, at + 12);
    offset += image.data.length;
  });
  writeFileSync(out, Buffer.concat([header, entries, ...images.map((image) => image.data)]));
}

/** ICNS accepts PNG payloads for ic07..ic14; enough for a macOS app icon. */
function writeIcns(files: { type: string; file: string }[], out: string): void {
  mkdirSync(resolve(out, '..'), { recursive: true });
  const bodies = files.map(({ type, file }) => {
    const data = readFileSync(file);
    const head = Buffer.alloc(8);
    head.write(type, 0, 'latin1');
    head.writeUInt32BE(data.length + 8, 4);
    return Buffer.concat([head, data]);
  });
  const all = Buffer.concat(bodies);
  const head = Buffer.alloc(8);
  head.write('icns', 0, 'latin1');
  head.writeUInt32BE(all.length + 8, 4);
  writeFileSync(out, Buffer.concat([head, all]));
}

/* -------------------------------------------------------------------- sets */

const ANDROID = [
  ['mdpi', 48, 108],
  ['hdpi', 72, 162],
  ['xhdpi', 96, 216],
  ['xxhdpi', 144, 324],
  ['xxxhdpi', 192, 432],
] as const;

const IOS: Array<[string, number]> = [
  ['AppIcon-20x20@1x.png', 20],
  ['AppIcon-20x20@2x.png', 40],
  ['AppIcon-20x20@2x-1.png', 40],
  ['AppIcon-20x20@3x.png', 60],
  ['AppIcon-29x29@1x.png', 29],
  ['AppIcon-29x29@2x.png', 58],
  ['AppIcon-29x29@2x-1.png', 58],
  ['AppIcon-29x29@3x.png', 87],
  ['AppIcon-40x40@1x.png', 40],
  ['AppIcon-40x40@2x.png', 80],
  ['AppIcon-40x40@2x-1.png', 80],
  ['AppIcon-40x40@3x.png', 120],
  ['AppIcon-60x60@2x.png', 120],
  ['AppIcon-60x60@3x.png', 180],
  ['AppIcon-76x76@1x.png', 76],
  ['AppIcon-76x76@2x.png', 152],
  ['AppIcon-83.5x83.5@2x.png', 167],
  ['AppIcon-512@2x.png', 1024],
];

const STORE: Array<[string, number]> = [
  ['Square30x30Logo.png', 30],
  ['Square44x44Logo.png', 44],
  ['Square71x71Logo.png', 71],
  ['Square89x89Logo.png', 89],
  ['Square107x107Logo.png', 107],
  ['Square142x142Logo.png', 142],
  ['Square150x150Logo.png', 150],
  ['Square284x284Logo.png', 284],
  ['Square310x310Logo.png', 310],
  ['StoreLogo.png', 50],
];

function writeSvgs(): void {
  // The vectors are authored in `monogram.ts`; this step only guarantees they
  // exist, so the raster pass below has something to read.
  ensureMonogram();
  for (const name of MONOGRAM_SVGS) {
    const body = readFileSync(join(SVG_DIR, name), 'utf8');
    console.log(`  svg    ${name.padEnd(30)} ${(body.length / 1024).toFixed(1)} KB`);
  }
}

function writeIcons(): void {
  const brandIcons = join(HERE, 'icons');
  mkdirSync(brandIcons, { recursive: true });

  // Masters and marketing crops.
  render(markSvg(), join(brandIcons, 'icon-1024.png'), 1024);
  render(tileSvg(), join(brandIcons, 'icon-tile-1024.png'), 1024);
  render(adaptiveSvg(), join(brandIcons, 'adaptive-foreground-1024.png'), 1024);
  render(horizontalSvg(), join(brandIcons, 'lockup-horizontal-1600.png'), 1600);
  render(stackedSvg(), join(brandIcons, 'lockup-stacked-1024.png'), 1024);

  // Linux and generic desktop: sized PNGs on the squircle, transparent outside.
  for (const size of [16, 24, 32, 48, 64, 128, 256, 512]) {
    render(markSvg(), join(brandIcons, 'linux', `${size}x${size}.png`), size);
  }
  writeFileSync(
    join(brandIcons, 'linux', 'tsbe.desktop'),
    [
      '[Desktop Entry]',
      'Type=Application',
      'Name=Stories of Empires',
      'GenericName=TSBE',
      'Comment=Build and play deterministic historical strategy worlds',
      'Exec=stories-of-empires',
      'Icon=tsbe',
      'Terminal=false',
      'Categories=Game;StrategyGame;',
      'StartupWMClass=stories-of-empires',
      '',
    ].join('\n'),
  );

  // Windows: multi-size ICO plus the Store tiles Tauri expects.
  const icoSizes = [16, 24, 32, 48, 64, 128, 256];
  const icoFiles = icoSizes.map((size) => render(tileSvg(), join('/tmp', `tsbe-ico-${size}.png`), size));
  writeIco(icoFiles, join(DESKTOP, 'icon.ico'));
  writeIco(icoFiles, join(brandIcons, 'windows', 'tsbe.ico'));
  for (const [name, size] of STORE) render(tileSvg(), join(DESKTOP, name), size);

  // Desktop PNGs used by the Linux bundle and by Tauri's window icon.
  render(markSvg(), join(DESKTOP, 'icon.png'), 512);
  render(markSvg(), join(DESKTOP, '128x128@2x.png'), 256);
  render(markSvg(), join(DESKTOP, '128x128.png'), 128);
  render(markSvg(), join(DESKTOP, '64x64.png'), 64);
  render(markSvg(), join(DESKTOP, '32x32.png'), 32);
  render(tileSvg(), join(DESKTOP, 'icon-tile.png'), 512);

  // macOS: PNG payloads in an ICNS container.
  writeIcns(
    [
      { type: 'ic11', file: render(tileSvg(), join('/tmp', 'tsbe-icns-32.png'), 32) },
      { type: 'ic12', file: render(tileSvg(), join('/tmp', 'tsbe-icns-64.png'), 64) },
      { type: 'ic07', file: render(tileSvg(), join('/tmp', 'tsbe-icns-128.png'), 128) },
      { type: 'ic08', file: render(tileSvg(), join('/tmp', 'tsbe-icns-256.png'), 256) },
      { type: 'ic09', file: render(tileSvg(), join('/tmp', 'tsbe-icns-512.png'), 512) },
      { type: 'ic10', file: render(tileSvg(), join('/tmp', 'tsbe-icns-1024.png'), 1024) },
    ],
    join(DESKTOP, 'icon.icns'),
  );

  // Android: adaptive foreground (transparent), legacy square, legacy round.
  for (const target of [join(DESKTOP, 'android'), ANDROID_RES]) {
    for (const [density, legacy, foreground] of ANDROID) {
      render(tileSvg(), join(target, `mipmap-${density}`, 'ic_launcher.png'), legacy);
      render(roundSvg(), join(target, `mipmap-${density}`, 'ic_launcher_round.png'), legacy);
      render(adaptiveSvg(), join(target, `mipmap-${density}`, 'ic_launcher_foreground.png'), foreground);
    }
    writeFileSync(
      join(target, 'values', 'ic_launcher_background.xml'),
      `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n  <color name="ic_launcher_background">${CREAM}</color>\n</resources>\n`,
    );
  }

  // iOS: opaque, no alpha channel.
  for (const [name, size] of IOS) {
    opaque(render(tileSvg(), join(DESKTOP, 'ios', name), size));
  }

  console.log(`  icons  ${brandIcons}`);
  console.log(`  icons  ${DESKTOP} (ico, icns, png, android, ios)`);
  console.log(`  icons  ${ANDROID_RES} (adaptive + legacy)`);
}

const mode = process.argv[2] ?? 'all';
if (mode === 'svg' || mode === 'all') writeSvgs();
if (mode === 'icons' || mode === 'all') writeIcons();
