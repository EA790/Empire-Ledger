# DECISIONS — Empire Ledger

Choices made where the spec left room. Newest first; each entry names the
milestone that introduced it.

## Cross-cutting

- **Package manager: npm.** The spec's scripts are npm scripts (`npm run dev`,
  `npm test`); npm ships with the Node image, so no extra toolchain is assumed.
- **Data location: `/data` at the repo root, imported statically.** The spec
  says "all narrative is JSON under /data". Files are `import`ed as modules
  rather than fetched, which guarantees zero runtime network calls and means
  the data is inside the APK bundle. Vite inlines them at build time.
- **JSON is typed as `unknown` until zod parses it.** `src/data/json.d.ts`
  prevents TypeScript from trusting shape; `loadData()` is the only door in.
- **Strict zod objects everywhere.** A typo'd key in narrative JSON fails the
  build instead of being silently dropped — important once a roster of real
  historical events is being authored by hand.
- **Cross-file reference checks after schema validation.** zod cannot know
  that `figures[2].birthPlaceId` points at a place that exists, so
  `crossValidate()` reports those as load issues too.
- **Boot failure = error card, never a fallback.** The canvas stays blank and a
  DOM card lists file, JSON path, and message for every problem (first 60).
- **Fonts are system stacks only.** No webfont downloads: display = Palatino /
  Georgia serif, body = system UI, mono = system monospace. Zero network, and
  the serif reads as "ledger/archive" without shipping font files.

## M3 — City Builder

- **Tiles are a flat array of 576 plain objects** (`i, terrain, buildingId,
  road, workerSlots, workers, level`) inside `City.map`, so the whole city
  serializes with the game state and round-trips exactly.
- **City maps are generated per seed + biome** (`generateCityMap`): a river band
  near the middle, biome-weighted sand/stone/water. Same seed + biome always
  yields the same grid, which keeps saves and tests deterministic.
- **Game state version is now 4** (adds `City.map`, `City.population`).
- **Grid is 24x24 diamonds at 2:1** (96x48 logical px), painter order by
  `x + y` with `x` as tie-break. Terrain is drawn only for the camera's visible
  range, and sprites are drawn in a second sorted pass.
- **Camera fits the map into the space above the tray**, zoom 0.6x–2x, pinch
  anchored on the gesture midpoint. Placement uses `pickTile`, which rejects
  points outside the actual diamond (not just its bounding box).
- **Textures are procedural** (grass/sand/stone/water/road) drawn once into
  offscreen canvases and cached; buildings are polygon "SVG-style" art
  rasterised at 2x and cached. Nothing is fetched.
- **Income per city = sum of building output + adjacency + worker bonus**,
  where worker bonus is +50% of base output scaled by staffing. Region yields
  are no longer double-counted for a city's own region in the city view;
  the strategic HUD keeps the region-level projection.
- **Adjacency rules live in `buildings.json`**: farm↔water +2 food,
  house↔temple +2 influence (morale proxy), barracks↔road +2 manpower,
  market↔road +2 coin, academy↔temple +1 influence.
- **Workers**: each building has slots from JSON; assigning consumes idle
  population. Population = base 40 + 4 per house. Idle pop is displayed and
  still eats (surplus math only, no starvation penalty yet).
- **Happiness** is a displayed stub: 60 base + temple coverage + food surplus
  − unrest (war exhaustion is 0 until M4).
- **Layout**: tray tabs and palette live entirely at/under 60% of logical
  height. The build palette is 2 rows x 4 cards above the tab bar.
- **Viewport anchor**: on portrait phones taller than 9:16 the design now
  scales by width and pins to the bottom edge, so the tray sits on the real
  bottom of the screen; desktop letterboxes the full frame.
- **Upgrade is disabled with an explicit "not implemented yet" message**, and
  Demolish clears the tile and refunds nothing (v1).
- **Evidence**: `tools/e2e_city.mjs` + a Playwright run through the DEV-only
  `window.__EMPIRE__` handle built 210 buildings + roads, measured 60.0 fps
  (p95 frame 16.7 ms), confirmed income/worker math, and confirmed state
  survives leaving and re-entering the city.

## M2 — Strategic Map

- **World data is generated, not hand-typed into JSON.** `tools/geo_data.py`
  + `tools/geo_regions2.py` hold the polygons; `python3 tools/author_world.py`
  rebuilds `data/world.json` and validates ids, biomes, coordinate ranges.
  44 regions across 3 landmasses (Europe, Asia, Africa), 48 place anchors.
- **Resources are `food, coin, manpower, influence`** (the spec's four yields).
  Biome set is exactly the spec's: desert, steppe, forest, mountain, coast,
  river, fertile.
- **Game state shape (single source of truth, `src/game/state.ts`):**
  plain JSON only — `version, seed, mode, turn, date, player, resources,
  income, regions{id:{owner,cityId}}, cities{id:City}, flags, rng, eraId`.
  No classes, Maps, or Date objects, so `JSON.stringify` is the save format and
  determinism is auditable.
- **City ids are seed-derived**, not module counters: `city_<region>_<6 digits>`
  from the saved RNG, retried on collision. A counter would make foundings
  depend on call order rather than save state and break determinism.
- **Founding cost:** 20 food / 60 coin / 10 manpower, starting pool
  120/260/60/0. Income is per-owned-region authored yields (district modifiers
  arrive with the city builder in M3).
- **Anchors are snapped into their declared region at load** when a coarse
  low-poly edge excludes them, so tapping a pin always resolves to the right
  region. True lat/lng is preserved in `places.json`; only the drawn/hit-tested
  point moves a few pixels toward the region centroid.
- **Projection:** Mercator with a fixed 2400-unit map width; polygon points,
  bboxes and path strings are precomputed once and `Path2D`s cached per model.
- **Culling** is bbox-vs-visible-rect before any path work; labels only draw
  above a zoom-dependent size threshold.
- **Camera** zoom range is 0.5×–3× with the world clamped inside the viewport
  (centred when smaller). Pinch uses the midpoint delta for pan, then zooms
  about the midpoint; wheel zoom is desktop-only.
- **Map viewport** is the area between the status strip and the tray
  (y 190…1710), so all primary interaction stays out of the top 15%.
- **`tools/smoke_map.ts`** is the headless check: real scene modules, stub
  canvas, verifies rendering call counts, all 48 anchors resolving, region
  hit-testing, founding, 4 turns of income, BCE→CE and save round-trip.

## M1 — Skeleton

- **Calendar has no year 0.** `year: -1` is 1 BCE and `year: 1` is 1 CE.
  Internally every date maps to a monotonic `absoluteSeason`
  (`yearIndex * 4 + season`), which makes ordering, arithmetic and wrap-around
  trivial and testable. `makeDate(0, s)` and `parse('0 CE')` throw.
- **`parse()` extras beyond the spec:** accepts `BC`/`AD`, any casing, any of
  `·` `,` `.` `/` `-` as separators, plus the compact key form
  (`356BCE-S2`, used by all JSON), and defaults a missing season to Spring.
  `fall` is accepted as an alias for Autumn. Months are deliberately not
  modelled.
- **`format()`** is exactly `"325 BCE · Summer"` / `"1162 CE · Autumn"` with a
  middle dot, matching the spec examples.
- **RNG is mulberry32** with an FNV-1a string-seed mixer and a 4-call warm-up,
  so `new Rng('alexander')` is stable and small integer seeds are already
  mixed. `Rng.fromState()` bypasses the warm-up so a restored save continues
  the exact sequence. Numeric and string seeds are intentionally different
  domains (`7` ≠ `'7'`).
- **Fixed timestep:** 60 Hz update, `alpha` passed to render for future
  interpolation, max 5 catch-up steps and a 250 ms delta clamp so a
  backgrounded tab cannot fast-forward the simulation. Render is once per rAF.
- **Viewport scaling:** the design space is always 1080×1920. The canvas
  backing store is capped at 2.5× DPR and 1080×1920 logical, which keeps
  fill-rate sane on mid-range phones. Default fit is **contain** (letterbox
  with a dark backdrop) on desktop; `Viewport.setFit('fill')` exists for the
  APK where full-bleed is wanted. Safe-area `env()` insets are read from the
  DOM layer and converted to logical px for the HUD.
- **Router:** named scene factories, stack-based `push`/`replace`/`back`, a
  180 ms fade during which input is swallowed, and an optional `onBack()` on a
  scene to consume Android back instead of popping. Unregistered route names
  throw immediately. `push()`/`replace()` validate the route name before
  starting the transition.
- **HUD is always on by default** and drawn last, with red/green overlays for
  the untouchable top 15% and the thumb-zone bottom 40% so layout compliance is
  visible while developing. Tap the `HUD ON` chip (or press `` ` ``) to hide it.
- **Boot → ModeSelect** happens automatically after ~1.1 s, or on tap.
- **Story Mode tap shows a scoped toast** rather than a dead button; the mode
  is intentionally inert until Milestone 5.
- **GameScene in M1 is a stub** that proves router push/back, the fixed loop,
  and the bottom-tray layout. Milestone 2 replaces its interior.
- **Capacitor is configured but no `android/` platform is committed yet.**
  `npm run cap:sync` runs the build then `cap sync`; `npx cap add android`
  happens in Milestone 7 when assets and safe areas are final.
- **Tests are DOM-free** (fake 2D context, direct `frame()` calls) so
  `npm test` needs no browser and stays fast; browser verification is done
  separately against the running preview.

## Open items carried into M2

- Projection constants live in `world.json.bounds` but the Mercator transform
  itself lands with the map renderer in Milestone 2.
- `EventSchema.effects` currently allows a generic shape; the divergence-cost
  lint (every `timeline:*` flag must pay a cost) is a Milestone 5 build-time
  check, as specified.
