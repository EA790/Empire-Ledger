/**
 * City builder browser QA (phone viewport). Drives the real scene modules,
 * places 200+ buildings, measures frame times, and checks persistence.
 * node tools/e2e_city.mjs [baseUrl]
 */

import { chromium } from '/opt/freecode-tools/node_modules/playwright/index.mjs';

const BASE = process.argv[2] ?? 'http://127.0.0.1:3000/';
const OUT = 'artifacts';
const results = [];
const log = (ok, msg) => {
  results.push({ ok, msg });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${msg}`);
};

const browser = await chromium.launch({
  executablePath: '/usr/lib/chromium/chromium-headless-shell',
});
const ctx = await browser.newContext({
  viewport: { width: 420, height: 900 },
  deviceScaleFactor: 2.5,
  isMobile: true,
  hasTouch: true,
});
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text());
});

await page.goto(BASE, { waitUntil: 'networkidle' });
await page.waitForTimeout(1600);

// Boot -> ModeSelect -> Free Mode, all via real taps at the canvas centre.
await page.mouse.click(210, 450);
await page.waitForTimeout(600);
await page.mouse.click(210, 460);
await page.waitForTimeout(900);
log(
  (await page.evaluate(() => window.__EMPIRE__?.router.currentName)) === 'StrategicMapScene',
  'real taps reach the strategic map',
);

// Real pointer tap on land opens the region sheet.
await page.mouse.click(250, 470);
await page.waitForTimeout(600);
const sheetOpen = await page.evaluate(() => window.__EMPIRE__.router.currentScene.sheet.isOpen);
log(sheetOpen, 'region sheet opens from a real tap');
await page.screenshot({ path: `${OUT}/phone-1-region-sheet.png` });

// Found a city (real rules), then enter the city through the pin path.
const cityInfo = await page.evaluate(() => {
  const E = window.__EMPIRE__;
  const s = E.router.currentScene;
  const id = s.sheet['region']?.id ?? 'macedonia';
  s.sheet['actions'].onFound(id);
  const state = s.state;
  const cityId = Object.keys(state.cities)[0];
  E.openCity(cityId);
  return { cityId, cities: Object.keys(state.cities).length, region: id };
});
log(cityInfo.cities > 0, `founded a city in ${cityInfo.region}`);

await page.waitForTimeout(700);
const entered = await page.evaluate(() => {
  const E = window.__EMPIRE__;
  return { scene: E.router.currentName, tiles: E.router.currentScene?.tiles?.tiles.length ?? 0 };
});
log(entered.scene === 'CityScene', `entered CityScene (${entered.scene})`);
log(entered.tiles === 576, `city grid has ${entered.tiles} tiles`);
await page.screenshot({ path: `${OUT}/phone-2-city.png` });

// Place 210 buildings + a road across the map, driving the scene's own paths.
const built = await page.evaluate(() => {
  const scene = window.__EMPIRE__.router.currentScene;
  scene.params.state.resources.coin = 1_000_000;
  const ids = ['house', 'farm', 'market', 'barracks', 'academy', 'temple', 'wall'];
  let rng = 12345;
  const rand = () => ((rng = (rng * 1664525 + 1013904223) >>> 0) / 4294967296);
  const count = () => scene.tiles.tiles.filter((t) => t.buildingId).length;
  for (let attempt = 0; attempt < 6000 && count() < 210; attempt++) {
    const x = Math.floor(rand() * 24);
    const y = Math.floor(rand() * 24);
    scene.selectedBuildingId = ids[Math.floor(rand() * ids.length)];
    scene.placeBuilding(x, y);
  }
  for (let i = 0; i < 24; i++) scene.paintRoad(i, 12);
  // Assign workers to every staffed building to exercise the bonus path.
  scene.tiles.tiles.forEach((t) => {
    if (!t.buildingId) return;
    const def = scene.data.buildings.buildings.find((b) => b.id === t.buildingId);
    if (def && def.workers > 0) t.workers = def.workers;
  });
  scene.needsEconomy = true;
  scene.update(16);
  return {
    built: count(),
    roads: scene.tiles.tiles.filter((t) => t.road).length,
    income: scene.economy.production,
    employed: scene.economy.employed,
    happiness: scene.economy.happiness,
    coin: scene.params.state.resources.coin,
  };
});
log(built.built >= 200, `placed ${built.built} buildings and ${built.roads} roads`);
log(built.employed > 0, `workers assigned: ${built.employed} employed`);
log(built.income.coin > 0, `income recalculated: ${JSON.stringify(built.income)}`);
await page.screenshot({ path: `${OUT}/phone-3-built.png` });

// Real frame timing while the built city renders.
const perf = await page.evaluate(
  () =>
    new Promise((resolve) => {
      const times = [];
      let last = performance.now();
      let n = 0;
      const tick = (now) => {
        times.push(now - last);
        last = now;
        if (++n < 200) requestAnimationFrame(tick);
        else {
          const s = times.slice(20).sort((a, b) => a - b);
          resolve({
            fps: 1000 / (s.reduce((a, b) => a + b, 0) / s.length),
            p95: s[Math.floor(s.length * 0.95)],
            worst: s[s.length - 1],
          });
        }
      };
      requestAnimationFrame(tick);
    }),
);
log(
  perf.fps > 50,
  `render at ${perf.fps.toFixed(1)} fps (p95 frame ${perf.p95.toFixed(1)}ms, worst ${perf.worst.toFixed(1)}ms) with ${built.built} tiles`,
);

// Pixels actually varied (proves the map and sprites drew).
const painted = await page.evaluate(() => {
  const c = document.getElementById('game-canvas');
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  const seen = new Set();
  for (let i = 0; i < d.length; i += 4 * 499) seen.add(`${d[i]},${d[i + 1]},${d[i + 2]}`);
  return { distinct: seen.size, w: c.width, h: c.height };
});
log(painted.distinct > 60, `canvas painted (${painted.distinct} distinct sampled colours, ${painted.w}x${painted.h})`);

// Back to the map, then re-enter: everything persists.
await page.evaluate(() => window.__EMPIRE__.router.back());
await page.waitForTimeout(700);
const onMap = await page.evaluate(() => {
  const E = window.__EMPIRE__;
  const city = Object.values(E.router.currentScene.state.cities)[0];
  return {
    scene: E.router.currentName,
    built: city.map.tiles.filter((t) => t.buildingId).length,
  };
});
log(onMap.scene === 'StrategicMapScene', `returned to map (${onMap.scene})`);
log(onMap.built === built.built, `map state kept ${onMap.built} buildings`);

await page.evaluate(() => {
  const E = window.__EMPIRE__;
  E.openCity(Object.keys(E.router.currentScene.state.cities)[0]);
});
await page.waitForTimeout(700);
const reentered = await page.evaluate(() => {
  const scene = window.__EMPIRE__.router.currentScene;
  return { scene: window.__EMPIRE__.router.currentName, built: scene.tiles.tiles.filter((t) => t.buildingId).length };
});
log(reentered.built === built.built, `re-entered city with ${reentered.built} buildings intact`);
await page.screenshot({ path: `${OUT}/phone-4-reentered.png` });

log(errors.length === 0, `no console errors (${errors.slice(0, 3).join(' | ') || 'clean'})`);

await browser.close();
const passed = results.every((r) => r.ok);
console.log(`\n${passed ? 'ALL E2E CHECKS PASSED' : 'SOME CHECKS FAILED'}`);
process.exit(passed ? 0 : 1);
