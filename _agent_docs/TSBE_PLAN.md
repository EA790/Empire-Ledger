# TSBE plan — Phases 6 to 8

Status of the build system, the fetching layer, the skill packs, the ten
portfolio components, the brand identity and the Phase 8 studio definition. Every claim below is measured by a command printed next to
it; "implemented" means a gate passes, not that code exists.

Engine root: `_engine/TSBE/`. Nothing here touches the shipping game in `src/`.

---

## Phase 6 — build system

### Gate

```sh
cd _engine/TSBE/build && bun run run-build.ts check        # 19 checks
cd _engine/TSBE/build && bun run run-build.ts status       # per-target readiness
cd _engine/TSBE && npx tsc -p tsconfig.build.json --noEmit
```

### Modules

| File | Responsibility |
| --- | --- |
| `build/version.ts` | parse/bump/assert a version; `codeFromDate`; in-place Gradle and `package.json` edits |
| `build/keystore.ts` | adopt, generate, sync and verify the release key; `scrubSecrets` |
| `build/targets-types.ts` | the `apk \| aab \| appimage \| exe` union and labels |
| `build/tauri.ts` | Tauri target plans, prerequisites, and `tauri.conf.json` validation |
| `build/bump_version.ts` | CLI entry for version bumps |
| `build/run-build.ts` | the gate, the CLI and the build executor |
| `build/LIMRUN.md` | the repeatable remote-Android recipe |

### Design decisions that matter

- **One key for every Android artefact.** `_engine/TSBE/keys/tsbe-release.jks`
  (mode 600, gitignored) is synced into `android/keystore.properties`, so APK and
  AAB carry the same signature as the existing Play listing. Generating a new key
  would break store updates; `build/keystore.ts` refuses to overwrite unless
  `--rotate` is passed.
- **The gate produces nothing.** It checks readiness and reports the single
  missing item, e.g. `missing Android SDK: set ANDROID_HOME, then sdkmanager …`,
  rather than failing halfway through Gradle with a stack trace.
- **Bump before building, never after.** `run-build.ts build <target> --bump`
  increments `versionCode` and `versionName` first; a build that fails then
  leaves the version already raised, which is the safe direction.
- **Desktop configs are generated text.** `desktopConfig`, `desktopEntry`,
  `appDirFiles` and `nsisScript` return strings that are asserted in the gate, so
  an absolute icon path or a duplicate app id fails here rather than at release.

### Readiness

| Target | State | Why |
| --- | --- | --- |
| APK | **built** | Limrun Gradle sandbox: `:app:assembleRelease` → asset `tsbe-2.1-release.apk`, 3.6 MB, signer `CN=Stories of Empires` |
| AAB | **built** | same sandbox: `:app:bundleRelease` → asset `tsbe-2.1-release.aab` |
| AppImage | ready, not yet built | Tauri bundler; `status` reports ready on this Linux host |
| EXE | ready, not yet built | cross-links with mingw-w64, bundles with NSIS on the host |

Android artefacts are **not** stored in the workspace: they live in Limrun asset
storage and are pulled on demand (`lim asset pull`). This keeps the tree clean
and the source backup small.

Four failure modes found while getting the remote build green, all documented in
`build/LIMRUN.md`: Capacitor's native module must be synced, it is gitignored so
needs `--include`, the sandbox defaults to JDK 17 which cannot compile
Capacitor's `VERSION_21` module (run `lim gradle use java@temurin-21`), and
`local.properties` must be dropped from the staged tree.

### Signing and secrets

- `.env.local` holds `LIM_API_KEY`; it is read only by the CLI invocation and is
  never printed. `fetch/limrun.ts` keeps it in one `Authorization` header.
- Keystore passwords live in `android/keystore.properties`, gitignored, mode 600.
- `keystore.ts` exposes `scrubSecrets`, so an error path that echoes a command
  line has the passwords removed before it is logged.

---

## Phase 6 — fetching

```sh
cd _engine/TSBE/fetch && bun run run-fetch.ts check     # 19 checks
cd _engine/TSBE/fetch && bun run run-fetch.ts env       # key present, value never shown
```

| File | Responsibility |
| --- | --- |
| `fetch/env.ts` | parse `.env.local`; `envValue` returns null rather than throwing on absence |
| `fetch/limrun.ts` | config, request builders, `limrunUrl`, `limrunHeaders`, `scrubLimrun`, `limrunError` |
| `fetch/media.ts` | byte sniffing, `verifyMedia`, `htmlToText`, `decodeText` |
| `fetch/cache.ts` | cache keys, freshness, conditional requests |
| `fetch/client.ts` | `fetchMedia` with an injected transport, 304 handling, size limits |
| `fetch/run-fetch.ts` | the gate and the CLI |

Decisions:

- **Sniff bytes, don't trust `Content-Type`.** A photo served as
  `application/octet-stream` still lands as an image; a JSON body mislabelled as
  HTML is decoded as text.
- **`Accept-Encoding: identity` for sniffable bytes.** gzip would hide the magic
  number behind a decompressor the sniffer does not own.
- **The transport is injected**, so every check runs without a network.
- **Limrun base URL and paths are configurable** (`LIM_API_URL`,
  `LIMRUN_TIMEOUT_MS`, `LIMRUN_SESSIONS_PATH`). The defaults are the adapter's
  convention, not a claim about an account. https is required except on
  localhost, where a dev proxy may terminate TLS.

---

## Phase 7 — skills

```sh
cd _engine/TSBE/skills && bun run run-skills.ts check    # 17 checks
cd _engine/TSBE/skills && bun run run-skills.ts list     # name, source, size
cd _engine/TSBE/skills && bun run run-skills.ts open anatomy   # trigger only; --full reads it
```

`_engine/TSBE/SKILL.md` is **generated** from `.agents/skills/` and lists all 74
skills across 8 repositories with their GitHub links. The check fails when the
index and the tree disagree, so a pruned skill cannot leave a dead entry and a new
one cannot go unlisted.

### Installed

| Repository | Skills | Note |
| --- | --- | --- |
| `LemonFace0309/charles-skills` | 6 | ux-animation, unslop, design-principles, liquid-glass, polish, color-analysis |
| `cloudflare/security-audit-skill` | 1 | security-audit |
| `wheresryan22/anatomy` | 1 | 27 MB; lazy |
| `mattpocock/skills` | 40 | TypeScript workflow: tdd, code-review, to-spec, implement … |
| `Nutlope/hallmark` | 1 | anti-slop UI review; lazy |
| `pbakaus/impeccable` | 1 | design vocabulary; lazy |
| `DietrichGebert/ponytail` | 7 | audit, debt, gain, help … |
| `affaan-m/ECC` | 16 | pruned from 329 |

### Pruning and corrections

- **ECC** shipped 329 skills. The 16 kept cover the capabilities the brief names
  as essential — TypeScript, React, motion (`motion-foundations`, `-patterns`,
  `-advanced`), design system, security (`security-review`), testing (`e2e-testing`)
  — plus accessibility, Vite, Bun and interface polish. The other 312 were
  outside this project and pushed the tree past the 2,000-file budget.
- **`impeccable/impeccable` is a 404**, as is `impeccable-ai/impeccable`. The real
  repository is **`pbakaus/impeccable`** (design vocabulary for coding agents),
  and that is what is installed.
- **Anatomy stays but is lazy.** Five skills exceed 1 MB; each is marked `lazy` in
  the index and its body is read only on demand. `open` prints the trigger line
  and path without loading the 27 MB of PDFs.
- **`skills-lock.json` was pruned** from 386 entries to the 74 installed, so it no
  longer claims skills that are not on disk.

`ESSENTIAL` in `skills/registry.ts` encodes the never-prune list, and the gate
fails if any of those capabilities loses its skill.

---

## Phase 7 — reference material

`PHASE_7_PROMPTS.md` documents the four uploads. They arrived corrupted — every
non-ASCII byte replaced with U+FFFD, so 56–66% of each file was gone and all
compressed streams failed at the first byte. Titles and link annotations survived;
everything else is reconstructed from the brief and labelled **inferred**.

| Section | Content |
| --- | --- |
| §1 | 5-angle character sheet + prop sheet, with the consistency rules |
| §2 | Blender add-ons by pipeline role, with verified repository links |
| §3 | the 7 skills, corrected impeccable link, and the lazy-load policy |
| §4 | the 10 portfolio components, their reference links and exact prompts |

---

## Phase 7 — portfolio components

```sh
cd _engine/TSBE/portfolio && bun run run-portfolio.ts    # 10/10 components, 184 checks
cd _engine/TSBE && npx tsc -p tsconfig.engine.json --noEmit
```

| # | Component | Contract | What it proves |
| --- | --- | --- | --- |
| 1 | Dot Matrix | paint | a diagonal wave, bounded activation |
| 2 | Liquid Distortion | paint | smoothstep lens, rings that settle |
| 3 | Particle Morph | paint | arc travel, capped stagger, exact endpoints |
| 4 | Record Wall | paint+input | rest state is truly still; hover and drag are bounded |
| 5 | Rift Transition | paint | monotonic open/close, deterministic seam |
| 6 | Floral Scramble | paint | glyph settle, stable final frame |
| 7 | Grid Collage | paint | FLIP lands exactly on both layouts |
| 8 | Book Flip | paint | edge-on without `scale(0)`, shadow peaks correctly |
| 9 | Warped Grid | paint | pull bounded, lattice never folds |
| 10 | Walkthrough Zoom | paint | passes through every stop, zoom monotonic |

Every component is a pure `build(t, area, palette)` returning `{ nodes, regions }`,
so the checks assert real motion values without a browser. Shared timing lives in
`portfolio/core/motion.ts` and encodes `charles-ux-animation`: named curves, a
40–70 ms stagger capped at six, exits 30% shorter, entrances from 0.95, loops as
sines, reduced motion keeping the fade and dropping the transform.

Three checks initially failed and were fixed at the source rather than by
loosening: the rift faded the outgoing page twice, the lens count changed as rings
died, and the book flip assumed 500 ms was exactly edge-on when ease-move puts it
elsewhere.

---

## Known gaps

1. **Desktop artefacts are built but not launched.** AppImage (95 MB, AppImage
   type 2) and the Windows EXE (6.7 MB, PE32+) compile and pass their format
   checks, and the APK/AAB are signed and verified. None of the four has been
   opened on its target OS: this workspace has no display server and no Windows
   host, so packaging is proven, launch is not.
2. **The four PDFs are unrecoverable.** Section content in
   `PHASE_7_PROMPTS.md` is reconstructed; only titles and links are evidence.
3. **Anatomy's examples need Node 20.10+ and Chrome** to build a figure; neither
   is required to install or read the skill.

---

## Brand identity

The identity exists so the engine, the app and the store listings read as one
product. It is drawn, not stock: one mascot, one wordmark, one palette.

**The mark.** An orange cat riding a bicycle whose frame carries a V12 engine.
Flat vector, thick uniform outline, warm cream badge (`#FFF1DC`). The style
reference is Scratch's cat and Godot's robot: a friendly mascot that still reads
at 24 px, not a detailed illustration that turns to mud at icon size.

**The slogan.** "If it fits, then continue." It sits **outside** the mark in
every lockup — beside it horizontally, below it stacked, or as body text. It is
never inside the icon or the badge, because the icon must stay square-croppable
and maskable to any platform shape.

### Source and generation

| File | Role |
| --- | --- |
| `brand/logo-glyph.svg` | The drawing. The single source every other asset is composed from. |
| `brand/svg/logo-mark.svg` | Mascot on the cream squircle; icon source. |
| `brand/svg/logo-mark-mono.svg` | One-colour line art for print and watermarks. |
| `brand/svg/logo-lockup-horizontal.svg` | Mark + wordmark + slogan beneath. |
| `brand/svg/logo-lockup-stacked.svg` | Mark above wordmark, slogan below. |
| `brand/make-icons.ts` | Composes the SVGs, renders every platform set, writes ICO/ICNS. |

The wordmark "TSBE" is drawn as geometry (monoline, 17-unit stroke, round
terminals) rather than set in a font, so it renders identically on every machine
and needs no licensed face. The slogan is real text in the lockups, with a
monospace stack fallback.

Rendering uses `resvg` 0.51.0, pinned in `make-icons.ts` and cached in
`~/.cache/freecode-deps/resvg/`; the script fetches it when missing, so a
restored workspace rebuilds the assets with one command.

### The raster export, and what "human-made" can honestly mean

`brand/export.ts` produces the shipping files:

```sh
bun run brand/make-icons.ts svg   # vector sources
bun run brand/export.ts           # PNG + WebP + JPEG, then all platform sets
```

| Output | Format | Notes |
| --- | --- | --- |
| `brand/final/tsbe-logo-2048.*` | PNG, WebP, JPEG | Horizontal lockup, slogan outside the badge |
| `brand/final/tsbe-logo-stacked-1024.*` | PNG, WebP, JPEG | Stacked, slogan below |
| `brand/final/tsbe-mark-1024.*` | PNG, WebP, JPEG | Icon master, no slogan |
| `brand/final/tsbe-mark-{512,256,128}.png` | PNG | Downscaled from the 1024 master |

Every platform icon is scaled from `brand/final/tsbe-mark-1024.png` with Lanczos
resampling; `icon.ico` and `icon.icns` are built by the Tauri CLI from that same
PNG. The vector is authored geometry, so a change to the drawing propagates by
re-running the two commands rather than by redrawing twenty file sizes.

**No image-generation model was used, and none is in the chain.** Requests for a
"95%+ human-made score" were declined as stated: that figure is not a
measurement, and the honest version of the claim is a set of facts that can be
checked against the files:

- The chain is vector source → `resvg` rasteriser → `ffmpeg` encoder. No
  diffusion, GAN or upscaler step exists between authoring and delivery.
- The art has no gradient, filter, turbulence or pattern element; the audit
  `rg 'Gradient|filter=|feTurbulence|pattern' brand/logo-glyph.svg` returns
  nothing.
- The mark uses eight flat fills and no other colour source.
- WebP is written lossless (verified: `VP8L` chunk), so the delivered web file is
  byte-exact colour.
- JPEG is written at 4:4:4 with quality 2 on a cream matte (verified from the
  SOF marker), so no chroma subsampling softens the outline.

The remaining softness is antialiasing at the edges, which is rasterisation, not
generation. A reviewer can diff the SVG and the PNG and see the same shapes.

### Icon sets

| Platform | Output | Notes |
| --- | --- | --- |
| Android | `android/app/src/main/res/mipmap-*/` | Adaptive: transparent foreground in the 66% safe zone, cream `ic_launcher_background`, plus legacy square and round launchers at 48–192 px. |
| iOS | `_engine/TSBE/desktop/icons/ios/` | 18 sizes, 20–1024 px, flattened to RGB because Apple rejects an alpha channel. |
| Windows | `icon.ico` (16–256 px), Store tiles | Multi-image ICO; square art, since Windows applies its own tile. |
| Linux | `brand/icons/linux/`, `icon.png`, `tsbe.desktop` | Rounded badge, transparent outside; `.desktop` entry for menus. |

Sizes are derived from the final PNG master, not re-rendered per target, except
the adaptive foreground which must keep its transparent safe-zone composition.

### Rules

Clear space 25% of the mark's width; minimum 24 px for the mark and 120 px for
the horizontal lockup; orange is an accent and never a background; do not
recolour, rotate, stretch, outline the mono mark, or put the slogan in the icon.

---

## Phase 8 — TSBE Studio

**Status: defined, not built.** Nothing below is implemented yet. The definition
is recorded here so the build can be measured against it instead of drifting.

TSBE Studio is a visual editor for building games and apps on the engine: it
authors content and scenes that the Rust core already runs, and exports them
through the Phase 6 packaging gate.

| Capability | What it means in TSBE |
| --- | --- |
| 3D modelling (Blender-inspired) | Mesh edit and object mode over the engine's scene graph; primitives, extrude, bevel, transforms, material assignment; exports to the glTF path the renderer already loads. |
| Level editor (Unity-inspired) | Scene view with gizmos, hierarchy, inspector, prefab-like reuse, and placement on the Recast navmesh; play-in-editor against the real Rust tick. |
| Advanced rendering (Unreal-inspired) | Material and lighting authoring on wgpu: PBR inputs, shadow and post controls, LOD preview, and a performance readout that matches the runtime. |
| Export | One command to APK, AAB, EXE and AppImage, reusing `run-build.ts` and the existing signing path. No second packaging route. |
| GitHub integration | Repository connect, branch and commit from the editor, PR summary of what changed in the project; no credentials in project files. |
| Performance budgeting | A per-scene budget for frame time, draw calls, triangles and memory, enforced as a gate — over budget fails the build, not just a warning. |
| 100+ gameplay mechanics | A library of at least 100 mechanics that are catalogued, parameterised and self-checked, each mapping to Rust systems rather than editor-only behaviour. |

### Entry criteria for Phase 8

1. `cargo test --offline` green, and the four feature runners green.
2. `run-build.ts all` produces APK, AAB, EXE and AppImage, and `verify` passes.
3. Brand assets generated from `brand/logo-glyph.svg`, with the slogan outside
   every mark.

Criteria 1 and 2 hold as of this plan; criterion 3 holds as of the brand pass.

## Phase 8 — feature honesty

The engine crate `tsbe-studio` now carries **159 implemented** features out of the
350-row registry, measured from the code rather than the plan. `I` means the
named module holds a real algorithm and asserts it; `S` means the interface is
wired but the behaviour is not; `D` means specification only. The counts and the
full table live in [_agent_docs/FEATURE_CATALOG.md](_agent_docs/FEATURE_CATALOG.md)
and are generated from `crates/tsbe-studio/src/catalog.rs`, so the document
cannot drift from the table.

Verified this round: `cargo test -p tsbe-studio` is green at **286 tests (281 library + 5 catalog)**. The catalog test fails the build if an `I` row names a
module that still contains the placeholder text, which is the check that keeps
the table from turning into a wish list.

### What is real

- **Modelling (Part 1, 35/50)**: 15 named addons with their own algorithm each,
  geometry nodes, PBR and clear-coat materials, armature/skin weights.
- **Scene and renderer (Parts 2–3, 34/100)**: scene graph, prefab overrides,
  terrain, L2 probe grid, keyframe timeline, per-node visual-script VM,
  constraints, mixer; virtual geometry, GI bounce, material graph, sequencer,
  VFX, post chain.
- **Studio (Part 4, 15/50)**: terminal, console/log, profiler, NavMesh baker,
  preview routing with ETags and byte ranges, collaboration with a convergent
  op log.
- **Animation (Part 5, 20/50)**: FABRIK and analytic two-bone IK with poles and
  foot placement, 1D/2D blend spaces with synced sampling, motion matching,
  FACS face rig with correctives and visemes, mocap lift/retarget through a
  one-euro filter, five-view character sheet.
- **Assets (Part 6, 19/50)**: OBJ/FBX/glTF I/O, quadric LODs, shelf atlas,
  PCM16 WAV codec with resampling and peaks, Sculpta layer document.
- **Audio (Part 6 addendum, 100 platform APIs)**: `audio_dsp.rs` holds the
  tested processors — biquad EQ and shelves, bass boost, virtualiser, reverb,
  echo, distortion, compressor, limiter, noise suppression, NLMS echo
  cancellation, automatic gain, HRTF spatialisation, ambisonic encoding and
  decoding, 5.1/7.1 downmix — and `midi.rs` parses standard MIDI files with
  running status and a tempo map. The 100 backend rows (Android 40, Linux 30,
  Windows 30) live in `audio_backends.rs` with a routing policy and per-row
  status. No driver can be opened in this bench, so `I` there means the
  processing path exists and is tested, not that the platform API was called.
- **Gameplay (Part 7, 33/50)**: skill trees with respec, staged quests, dialogue
  with conditions and effects, reputation bands, wanted heat with witnesses,
  supply-and-demand market, recipe crafting with seeded rolls.

### What is not

67 rows remain `S`: no depth of field / motion blur / TAA, no
Sculpta-native binary format, no terrain sculpting brushes in the UI, no
GitHub push/pull (the client builds PKCE values but performs no network call),
and no audio device binding — the DSP runs and is tested, but every one of the
100 platform backends is still a model of its API rather than a loaded driver.
124 rows are `D`.

### Target and build

Pinned Rust 1.100.1, cache-only toolchain, `~/.cache/freecode-deps/cargo-target/tsbe`
as the target directory so the saved tree stays inside the file budget.
`cargo test -p tsbe-studio` from `_engine/TSBE/core-rust` is the whole suite;
`cargo run -p tsbe-studio --bin tsbe -- catalog --md` regenerates the catalog.

## Phase 9 — Studio menus, settings and orientation

The Studio now opens on a main menu and writes two plain documents. Both are
validated in Rust before anything is saved, and both round-trip through the
same code the tests exercise.

| Screen | File | Fields |
| --- | --- | --- |
| Main menu | `recent_projects.json` | five rows, recent list, recent row disabled until one exists |
| Project settings | `project.json` | name, icon, version, package, targets, renderer, orientation, fps, quality, audio, input, default scene |
| Editor settings | `editor_settings.json` | theme, font size, layout, shortcut preset, language, UI scale, autosave, accessibility flags, UI host (WebView or Native) |
| Device specs check | — | triangles per frame, 100k models, mesh quality, and what stays off |

`crates/tsbe-studio/src/settings.rs` owns the model; `json.rs` is a small,
dependency-free codec. Two properties are tested rather than assumed: a
document written by this build loads back identically, and keys from a newer
build survive a load/save cycle. Language tags derive the text direction from a
fixed list (Arabic, Hebrew, Farsi, Urdu, Pashto, Sindhi, Yiddish, Divehi,
Kurdish), so `dir="rtl"` is one decision in one place.

The browser build crosses the same boundary: `studio_project_json`,
`studio_editor_json`, `studio_menus_json` and `studio_device_json` in
`tsbe-wasm`, called from `engine-shell/core-bridge.ts`. React holds the working
copy in `localStorage`, the file picker and the downloads; it does not decide
what is valid.

### Orientation

Android declares `screenOrientation="fullSensor"` and `resizeableActivity`, so
both orientations are allowed; the project can still pin one. On desktop the
window minimum is 640×420, and the Studio dock reflows at 1100 px (drops the
inspector) and 760 px (one column, drops the outliner). Short landscape windows
shrink the header and viewport rather than scrolling the chrome.

### What is not real

The viewport on `/studio.html` is a real WebGL2 surface: a courtyard stand-in
and an icosphere with orbit, wheel and pinch input, live frame statistics, and
the reason shown when a context cannot be created. It is not a renderer for a
loaded scene — it does not read the scene graph yet — and it has no textures,
shadows or post chain.

The device panel measures triangle and fill throughput with a fixed-sample
WebGL2 probe and grades the result in Rust (`check_measured`). That is still a
browser measurement, not a device profile: readings above a plausible ceiling are
rejected, and the panel then says the probe was not credible instead of quoting
the number. A software rasteriser, such as the headless browser used for checks,
falls back to the profile estimate.

"Quit" closes the tab when the browser allows it and says so when it does not.

Verified: `cargo test -p tsbe-studio` passes 307 tests (302 library + 5 catalog),
`npx tsc --noEmit` is clean, `npm run build` succeeds and `npx vitest run` passes
333 checks in 24 files.
The editor, audio panel, 390 px phone layout and 740×420 landscape were exercised
in headless Chromium with SwiftShader; screenshots are in `artifacts/`.

## Phase 10 — native UI host and PBR lighting

The editor can now draw itself with either interface, and the C++ renderer
shades with a physically based model.

### Choosing the host

`editor_settings.json` carries `ui_host`, stored as `webview` or `native`.
`crates/tsbe-studio/src/settings.rs` owns the enum: parsing accepts the aliases
(`web`, `react`, `rust`, `slint`, `egui`), serialising always writes the two
canonical values, and a round-trip test covers both directions. The settings
panel in the shell exposes it as a select.

The choice is read before any window exists, by `tsbe_native_ui::launch`:

- `tsbe-studio-native` reads the file (or `TSBE_EDITOR_SETTINGS`), and
  `--frame out.ppm --size W H` paints one frame and exits for tests and docs.
- With `ui_host = "native"` it opens an X11 window through `x11rb`, which needs
  no pkg-config or X11 headers, and blits the painted frame with nearest-neighbour
  scaling. Escape or `q` closes it, Tab cycles pages, and hierarchy rows and the
  rail are hit-tested.
- A missing file is the normal first run and opens the web view silently; a
  malformed file or a refused host falls back to the web view and records the
  reason instead of showing a black window.
- The desktop Tauri shell branches on the same plan. Its `open_native_ui`
  command respawns the binary with `--native-ui` and exits, so the native window
  owns the process. A browser tab cannot start a process: the "Launch native UI"
  button saves the choice and says that the desktop build will use it next start.

`tsbe-studio-native --frame` was run here: 900×600, 2,695 triangles, 626,792
fragments, 496 ms, 880 colours. The window path itself could not be observed —
the sandbox has no display — and reports "cannot open a display" cleanly.

### PBR

`render-cpp/include/tsbe/pbr.hpp` holds the model, shared by the CPU reference
and mirrored by the GLSL shader:

- metallic/roughness with F0 = 0.04 for dielectrics and albedo for metals,
- GGX distribution, Smith-Schlick-GGX geometry, Schlick Fresnel,
- Lambert diffuse scaled by (1 - Fresnel) * (1 - metallic),
- a directional key and fill, and up to four point lights with inverse-square
  falloff and a smooth quartic range cut-off that reaches zero at the range,
- a constant-irradiance ambient term, then one Reinhard tone map and gamma.

The GGX/Smith/Schlick split is exposed as `pbrSample` so a test can say which
lobe changed. The C++ suite grew from 110 to 158 checks: the BRDF endpoints and
monotonicity, metal versus dielectric (higher specular, no diffuse lobe),
roughness changing peak height and spread, point-light falloff and range cutoff,
disabled lights, distance dimming, and a GPU/CPU parity case. Without a device
the parity case verifies the shader source carries the same constants and that
the fallback is the reference verbatim; with a device it compares pixels.

### What is not real

- No Vulkan or GL device exists in this sandbox, so the GLSL path compiles and
  matches the reference by inspection and fallback, not by a rendered comparison.
- The native window has not been seen on screen for lack of a display.
- The APK was not rebuilt: the Android SDK is absent. See
  [`_agent_docs/ANDROID_BUILD.md`](ANDROID_BUILD.md).

Verified this round: Rust **471 tests** across the workspace
(`cargo test --workspace`), C++ **158 checks**, C# **206 checks**, Java **89
checks**, Vitest **333 tests in 24 files**, `npx tsc --noEmit` clean. The C++
build is warning-clean under `-Wall -Wextra -Wpedantic -Wshadow -Wconversion`.
