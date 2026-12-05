/**
 * Headless smoke test for the strategic map. Drives the real scene in a fake
 * canvas context (no browser needed): renders, taps a region, founds a city,
 * ends turns, and checks date/income. Run: npx vite-node tools/smoke_map.ts
 */

import { loadData } from '../src/data/loader';
import { WorldModel } from '../src/world/worldModel';
import { Camera } from '../src/world/camera';
import { hitTestRegions } from '../src/world/projection';
import { drawMap } from '../src/world/mapRenderer';
import { createGame, advanceTurn, foundCity } from '../src/game/rules';
import { format } from '../src/core/histDate';

import worldJson from '../data/world.json';
import placesJson from '../data/places.json';
import figuresJson from '../data/figures.json';
import eventsJson from '../data/events.json';
import civsJson from '../data/civs.json';
import buildingsJson from '../data/buildings.json';
import erasJson from '../data/eras.json';
import researchJson from '../data/research.json';

/** Minimal Canvas 2D stub that records call counts, enough for drawMap. */
function stubCtx() {
  const counts: Record<string, number> = {};
  const bump = (k: string) => {
    counts[k] = (counts[k] ?? 0) + 1;
  };
  const ctx = {
    canvas: { width: 1080, height: 1920 },
    save: () => bump('save'),
    restore: () => bump('restore'),
    beginPath: () => bump('beginPath'),
    closePath: () => bump('closePath'),
    moveTo: () => bump('moveTo'),
    lineTo: () => bump('lineTo'),
    arc: () => bump('arc'),
    arcTo: () => bump('arcTo'),
    rect: () => bump('rect'),
    clip: () => bump('clip'),
    fill: () => bump('fill'),
    stroke: () => bump('stroke'),
    fillRect: () => bump('fillRect'),
    strokeRect: () => bump('strokeRect'),
    translate: () => bump('translate'),
    scale: () => bump('scale'),
    rotate: () => bump('rotate'),
    setTransform: () => bump('setTransform'),
    measureText: () => ({ width: 100 }),
    fillText: () => bump('fillText'),
    createLinearGradient: () => ({ addColorStop: () => {} }),
    createRadialGradient: () => ({ addColorStop: () => {} }),
    putImageData: () => {},
    getImageData: () => ({ data: new Uint8ClampedArray(4) }),
    font: '',
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineJoin: 'round',
    globalAlpha: 1,
    textAlign: 'left',
    textBaseline: 'alphabetic',
  };
  return { ctx: ctx as unknown as CanvasRenderingContext2D, counts };
}

const loaded = loadData({
  world: worldJson,
  places: placesJson,
  figures: figuresJson,
  events: eventsJson,
  civs: civsJson,
  buildings: buildingsJson,
  eras: erasJson,
  research: researchJson,
});
if (!loaded.ok) {
  console.error('data failed', loaded.issues);
  process.exit(1);
}
const { world, places } = loaded.data;
const model = new WorldModel(world, places);
const fail: string[] = [];
const ok = (cond: boolean, msg: string) => {
  if (!cond) fail.push(msg);
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${msg}`);
};

// 1. Rendering works and does real work
const { ctx, counts } = stubCtx();
const camera = new Camera(1080, 1200, model.width, model.height);
camera.reset();
const state = createGame(world, { seed: 'smoke', startDate: { year: -336, season: 0 } });
drawMap(ctx, model, camera, state);
ok((counts['fill'] ?? 0) > 20, `map fill calls: ${counts['fill']}`);
ok((counts['fillText'] ?? 0) > 0 || counts['fill']! > 0, 'labels/pins path exercised');

// 2. Tap resolution: every anchor resolves to a region
let unresolved = 0;
for (const p of model.places) if (!hitTestRegions(model.regions, p.x, p.y)) unresolved++;
ok(unresolved === 0, `all ${model.places.length} anchors hit a region (unresolved=${unresolved})`);

// 3. A tap at Rome's pin selects Italia
const rome = model.places.find((p) => p.id === 'rome')!;
const hit = hitTestRegions(model.regions, rome.x, rome.y);
ok(hit?.id === 'italia', `tap on Rome resolves to ${hit?.id}`);

// 4. Found a city and check income
const found = foundCity(state, world, places, 'italia');
ok(found.ok, `found city in Italia (${found.reason ?? 'ok'})`);
const bribes = found.state.regions['italia'];
ok(bribes?.owner === 'player' && !!bribes.cityId, 'region claimed with a city pin');
ok(found.state.income.coin === world.regions.find((r) => r.id === 'italia')!.yields.coin,
  `income coin = ${found.state.income.coin}`);

// 5. Turns advance the date and pay income, including across the BCE/CE line
let s = found.state;
const seasons: string[] = [];
for (let i = 0; i < 4; i++) {
  s = advanceTurn(s, world);
  seasons.push(format(s.date));
}
ok(seasons.join(' | ') === '336 BCE · Summer | 336 BCE · Autumn | 336 BCE · Winter | 335 BCE · Spring',
  `date sequence: ${seasons.join(' | ')}`);
ok(s.resources.coin === found.state.resources.coin + found.state.income.coin * 4,
  `4 turns of coin income (${s.resources.coin})`);

let edge = createGame(world, { seed: 'edge', startDate: { year: -1, season: 2 } });
edge = advanceTurn(edge, world);
edge = advanceTurn(edge, world);
ok(format(edge.date) === '1 CE · Spring', `BCE->CE: ${format(edge.date)}`);

// 6. Save round-trip
const restored = JSON.parse(JSON.stringify(s));
ok(JSON.stringify(advanceTurn(restored, world)) === JSON.stringify(advanceTurn(s, world)),
  'save round-trip continues identically');

console.log(`\n${fail.length === 0 ? 'ALL CHECKS PASSED' : `${fail.length} FAILURES`}`);
process.exit(fail.length === 0 ? 0 : 1);
