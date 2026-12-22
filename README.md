# Stories of Empires

<p align="center">
  <img src="brand/svg/logo-lockup-horizontal.svg" width="620" alt="TSBE: an orange cat riding a bicycle with a V12 engine">
</p>

<p align="center"><strong>If it fits, then continue.</strong></p>

TSBE is the engine behind Stories of Empires: a deterministic historical
strategy world with a Rust core, a React interface and native packaging for
Android, Windows and Linux. The repository is also the game built on it, in
`src/`.

- Engine architecture and feature catalogue: [`_engine/TSBE/README.md`](_engine/TSBE/README.md)
- Build and packaging gate: `cd _engine/TSBE/build && bun run run-build.ts plan`

---

## Brand

### The mark

An orange cat riding a bicycle whose frame carries a V12 engine. Flat vector,
thick uniform outline, warm cream badge: a mascot in the spirit of Scratch's cat
and Godot's robot, drawn to survive being shrunk to a 24 px icon.

<p>
  <img src="brand/svg/logo-mark.svg" width="120" alt="TSBE mark">
  <img src="brand/svg/logo-mark-mono.svg" width="120" alt="TSBE mark, one colour">
</p>

### The slogan

**If it fits, then continue.**

The slogan is always **outside** the mark: beside it in the horizontal lockup,
below it in the stacked lockup, or as body text. It is never drawn inside the
icon, never curved around the badge and never set inside the badge. The icon has
to stay clean, square-croppable and legible at any size.

Sentence case, with the full stop. The alternative phrasing "No matter what
size, if it fits continue." is a longer spoken variant, not a second lockup.

### Lockups

| Asset | Use |
| --- | --- |
| [`brand/svg/logo-lockup-horizontal.svg`](brand/svg/logo-lockup-horizontal.svg) | Default: README, website header, docs, slides |
| [`brand/svg/logo-lockup-stacked.svg`](brand/svg/logo-lockup-stacked.svg) | Square-ish spaces, splash screens, merchandise |
| [`brand/svg/logo-mark.svg`](brand/svg/logo-mark.svg) | App icon source, avatars, favicons |
| [`brand/svg/logo-mark-mono.svg`](brand/svg/logo-mark-mono.svg) | One-colour print, embossing, watermarks |

### Raster files

The shipping logo in the three formats every tool accepts, in
[`brand/final/`](brand/final):

| File | Format | Size | Use |
| --- | --- | --- | --- |
| `tsbe-logo-2048.png` | PNG | 2048 × 878 | Print, store listings, press |
| `tsbe-logo-2048.webp` | WebP, lossless | 2048 × 878 | Web, documentation |
| `tsbe-logo-2048.jpg` | JPEG, 4:4:4 | 2048 × 878 | Tools that reject the first two |
| `tsbe-logo-stacked-1024.*` | PNG / WebP / JPEG | 1024 × 868 | Square placements |
| `tsbe-mark-2048.*` | PNG / WebP / JPEG | 2048 × 2048 | Master mark, no slogan |
| `tsbe-mark-1024.*` | PNG / WebP / JPEG | 1024 × 1024 | Icon master, no slogan |

PNG is the master; WebP is lossless and usually a third of the PNG; JPEG is the
only lossy file and is written at 4:4:4 with no chroma subsampling, so the flat
colours stay flat. All three come from the same vector drawing.

Platform icon sets live in [`brand/icons/`](brand/icons) and are generated from
`tsbe-mark-1024.png`.

### Palette

| Colour | Hex | Role |
| --- | --- | --- |
| Cream | `#FFF1DC` | Badge, icon background, paper |
| Ink | `#1D2027` | Outlines, wordmark, body text |
| Cat orange | `#F5893A` | The mascot, primary accent |
| Stripe orange | `#D96A22` | Shading and stripes only |
| Engine teal | `#2E8B84` | Bicycle frame, secondary accent |
| Steel | `#B8C4D2` | Engine cylinders and hardware |

Orange is the accent, not a background. Cream and ink carry the layout; orange
marks the thing you should look at.

### Rules

- **Clear space.** Keep at least 25% of the mark's width free on every side.
  Nothing crosses that ring — no text, no crop, no border.
- **Minimum size.** Mark alone: 24 px. Horizontal lockup: 120 px wide. Below
  that, drop the wordmark and use the mark.
- **Do not** recolour the mascot, rotate the badge, stretch either lockup,
  put the slogan inside the icon, outline the mono mark, or place the mark on a
  busy photograph without its cream badge behind it.
- **Do** use the SVG originals; they are the source, and the PNGs and icon sets
  are generated from them.

### Regenerating the assets

Every icon is composed from one file, `brand/logo-glyph.svg`, so the cat cannot
drift between the logo and the app icons:

```sh
bun run brand/monogram.ts            # re-compose the monogram SVGs and lockups
bun run brand/export.ts              # PNG/WebP/JPEG, then every platform set
```

`export.ts` needs `ffmpeg` for the WebP and JPEG encoders; both `resvg` and
`ffmpeg` are the only external tools in the chain. Neither is a generative
model: every curve is geometry in `brand/monogram.ts`.

The script fetches its pinned renderer (`resvg` 0.51.0) into
`~/.cache/freecode-deps/` on first use and writes:

- `brand/svg/` — the source SVGs and lockups
- `brand/final/` — the shipping PNG, WebP and JPEG, plus the icon master
- `brand/icons/` — masters, marketing crops, Linux PNGs, `tsbe.ico`
- `_engine/TSBE/desktop/icons/` — Tauri's icon set (`icon.ico`, `icon.icns`, PNGs, iOS, Android)
- `android/app/src/main/res/` — the adaptive icon (foreground, cream background) and legacy launchers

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

## Packaging

`python3 tools/build_zips.py` rebuilds both archives from the source tree and
checks every member's CRC before it reports success. `TSBE.zip` is the whole
TSBE tree; `TSBE-CLI.zip` is the Rust crates, the Tauri desktop shell and the
web package. Neither archive includes `keys/`, because that folder holds the
release keystore and its passwords in clear text — keep it in the workspace.

## Studio APK

`sh tools/build_studio_apk.sh` builds `artifacts/tsbe-studio.apk` and signs it
with `_engine/TSBE/keys/tsbe-release.jks`. The script builds the Studio-only web
bundle with `vite.studio.config.ts`, wraps it in a Capacitor project under
`/tmp/tsbe-studio-apk`, runs `assembleRelease`, then aligns and signs the result
with `apksigner`. Package `com.tsbe.studio`, minSdk 23, targetSdk 35.

Prerequisites, all outside the saved tree:

| Piece | Path |
| --- | --- |
| JDK 21 | `~/.cache/freecode-deps/android/jdk21` |
| Android SDK 35 + build-tools 35.0.0 | `~/.cache/freecode-deps/android/sdk` |

Verify a build with
`~/.cache/freecode-deps/android/sdk/build-tools/35.0.0/apksigner verify -v artifacts/tsbe-studio.apk`
(v1, v2 and v3 signatures) and `aapt2 dump badging` for the package name.

SDK and JDK installation, the JNI library layout and troubleshooting are in
[`_agent_docs/ANDROID_BUILD.md`](_agent_docs/ANDROID_BUILD.md).

Installing on a device: enable USB debugging, then
`adb install -r artifacts/tsbe-studio.apk`. The Studio opens on the main menu;
Editor, Project, Editor settings and Audio are reachable from the header.

The APK was **not** installed on an emulator: this workspace has no KVM
permission (`/dev/kvm` is root-only, no sudo) and the Android emulator refuses
software CPU emulation. The signature and package metadata were verified with
`apksigner` and `aapt2`.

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

#### Where the toggle starts the native UI

- **Desktop (Windows/Linux).** With `ui_host = "native"` in
  `editor_settings.json` the Tauri shell resolves the plan before any window
  exists and draws the egui screen instead of the React webview. From the
  settings panel, "Launch native UI" saves the document, the `save_host_settings`
  Tauri command validates it and atomically writes `editor_settings.json` where
  the launcher reads it, then `open_native_ui` respawns the binary with
  `--native-ui` and exits. A failed launcher write never blocks the relaunch,
  and a refused bridge leaves the setting saved for the next start.
- **Android.** `TsbeNativeHostPlugin` (`android/app/src/main/java/com/empireledger/game/`)
  loads `libtsbe_native_ui.so` and puts a `SurfaceView`-style view over the
  Capacitor webview. `tsbe-native-ui/src/jni_bridge.rs` exposes the same
  `NativeHost`: `nativeCreate`, `nativeFrame` (RGBA bytes), `nativeTouch`,
  `nativeDestroy`, `nativeMemoryMb`, `nativeLastError`. Frames are requested at
  most 30 times a second; a touch that hits a rail slot or hierarchy row asks
  for the next frame immediately. Build with
  `cargo ndk -t arm64-v8a build -p tsbe-native-ui --no-default-features --features jni --release`
  and copy `libtsbe_native_ui.so` into `android/app/src/main/jniLibs/arm64-v8a/`.
  If the library is absent the plugin reports `available: false` and the
  webview stays in use.
- **Plain browser.** The button saves the choice and says the desktop or Android
  build will pick it up on its next start.

The Android cross-compile was not run in this sandbox (no NDK); the JNI handle
rules, resizing and touch mapping are covered by `cargo test -p tsbe-native-ui
--features jni` on the host.

### Viewport HUD

The viewport chip reads `FPS · Frame ms · Triangles · RAM MB` — the last three
numbers update from measured frame stats and a 2-second RAM sample, not a
per-frame React state update. RAM means memory this app is using right now:

1. Native process RSS (`sysinfo`) via the Tauri `process_memory_mb` command on
   desktop, or the Android plugin's `memoryMb` — preferred, because it includes
   the webview and GPU buffers.
2. Otherwise `performance.memory.usedJSHeapSize` plus the wasm linear memory
   size reported by `studio_memory_json` in Rust.
3. Otherwise the wasm heap alone, for WebKitGTK where `performance.memory` does
   not exist.
4. Otherwise `— MB`.

`navigator.deviceMemory` is never used: it reports installed RAM, not usage.
The profiler tab shows which source produced the figure and the same notes.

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
  [`_agent_docs/ANDROID_BUILD.md`](_agent_docs/ANDROID_BUILD.md).

Verified this round: Rust **471 tests** across the workspace
(`cargo test --workspace`), C++ **158 checks**, C# **206 checks**, Java **89
checks**, Vitest **333 tests in 24 files**, `npx tsc --noEmit` clean. The C++
build is warning-clean under `-Wall -Wextra -Wpedantic -Wshadow -Wconversion`.
