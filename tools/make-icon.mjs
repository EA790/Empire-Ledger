/**
 * Generates the Stories of Empires launcher icons.
 *
 * Design: a deep navy field with a subtle gold "SE" monogram set in a serif
 * face, reversed out of a thin gold plaque. "Reverse" is the guiding idea: the
 * monogram is engraved into the ground (a navy hairline cuts inside each gold
 * letter) rather than pasted on top of it.
 *
 * Rendered through headless Chromium so the type is real and crisp at 48 px.
 * Run: node tools/make-icon.mjs
 */
import { chromium } from '/opt/freecode-tools/node_modules/playwright/index.mjs';
import { mkdirSync } from 'node:fs';

const NAVY = '#0B1426';
const NAVY_DEEP = '#060C18';
const GOLD = '#D8B15C';
const GOLD_DIM = '#9C7B33';

/** Full-bleed legacy icon: navy ground, gold ring, engraved monogram. */
const legacy = (size) => `
<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 108 108">
  <defs>
    <radialGradient id="bg" cx="50%" cy="42%" r="72%">
      <stop offset="0%" stop-color="#13203A"/>
      <stop offset="62%" stop-color="${NAVY}"/>
      <stop offset="100%" stop-color="${NAVY_DEEP}"/>
    </radialGradient>
    <linearGradient id="gold" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#F0D493"/>
      <stop offset="52%" stop-color="${GOLD}"/>
      <stop offset="100%" stop-color="${GOLD_DIM}"/>
    </linearGradient>
  </defs>
  <rect width="108" height="108" fill="url(#bg)"/>
  <circle cx="54" cy="54" r="39" fill="none" stroke="${GOLD}" stroke-opacity="0.34" stroke-width="1.1"/>
  <circle cx="54" cy="54" r="43" fill="none" stroke="${GOLD}" stroke-opacity="0.13" stroke-width="0.7"/>
  ${monogram()}
</svg>`;

/** Adaptive foreground: transparent, monogram kept inside the 66% safe zone. */
const foreground = (size) => `
<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 108 108">
  <defs>
    <linearGradient id="gold" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#F0D493"/>
      <stop offset="52%" stop-color="${GOLD}"/>
      <stop offset="100%" stop-color="${GOLD_DIM}"/>
    </linearGradient>
  </defs>
  <circle cx="54" cy="54" r="27.5" fill="none" stroke="${GOLD}" stroke-opacity="0.3" stroke-width="0.9"/>
  ${monogram(0.78)}
</svg>`;

function monogram(scale = 1) {
  const size = 34 * scale;
  return `
  <g transform="translate(54 55) scale(${scale}) translate(-54 -55)">
    <text x="54" y="66" text-anchor="middle"
      font-family="Georgia, 'Times New Roman', 'DejaVu Serif', serif"
      font-size="${size}" font-weight="400" letter-spacing="1.5"
      fill="url(#gold)">SE</text>
    <!-- Reverse technique: a navy hairline cut inside the letters. -->
    <text x="54" y="65.2" text-anchor="middle"
      font-family="Georgia, 'Times New Roman', 'DejaVu Serif', serif"
      font-size="${size}" font-weight="400" letter-spacing="1.5"
      fill="none" stroke="${NAVY}" stroke-opacity="0.55" stroke-width="0.5">SE</text>
  </g>`;
}

const targets = [
  { dir: 'mipmap-mdpi', size: 48, fg: 108 },
  { dir: 'mipmap-hdpi', size: 72, fg: 162 },
  { dir: 'mipmap-xhdpi', size: 96, fg: 216 },
  { dir: 'mipmap-xxhdpi', size: 144, fg: 324 },
  { dir: 'mipmap-xxxhdpi', size: 192, fg: 432 },
];

const root = 'android/app/src/main/res';
const browser = await chromium.launch({ executablePath: '/usr/lib/chromium/chromium-headless-shell' });

for (const t of targets) {
  mkdirSync(`${root}/${t.dir}`, { recursive: true });
  for (const kind of ['ic_launcher', 'ic_launcher_round']) {
    const page = await browser.newPage({ viewport: { width: t.size, height: t.size }, deviceScaleFactor: 1 });
    await page.setContent(`<body style="margin:0;background:transparent">${legacy(t.size)}</body>`);
    await page.screenshot({ path: `${root}/${t.dir}/${kind}.png`, omitBackground: true });
    await page.close();
  }
  const page = await browser.newPage({ viewport: { width: t.fg, height: t.fg }, deviceScaleFactor: 1 });
  await page.setContent(`<body style="margin:0;background:transparent">${foreground(t.fg)}</body>`);
  await page.screenshot({ path: `${root}/${t.dir}/ic_launcher_foreground.png`, omitBackground: true });
  await page.close();
}

await browser.close();
console.log('icons written to', root);
