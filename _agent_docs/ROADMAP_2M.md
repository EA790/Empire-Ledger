# Roadmap toward 2M verified lines

This document exists because "2M lines" was asked for as a target, and the honest
answer is a plan, not a claim. Every figure below was measured in this workspace
on 2026-12-15 with `wc -l` over real source, and every test count is a command
that was run, not an estimate.

## The rule

A line is counted only if it belongs to a file that compiles, lints clean, and is
covered by at least one passing check. Generated binding glue, vendored
dependencies, build output and comments-only files are not counted. When a phase
ends, its numbers are re-measured; a phase that fails its checks does not ship.

The plan is written in phases of roughly 100k verified lines because that is what
can be written, compiled and tested at a real quality bar in a stretch of work.
The phases are in dependency order: nothing later is counted until the layer under
it is green. Each phase below lists the modules that make up its budget, the gate
that closes it, and what already exists.

## Measured state today

| Layer | Path | Lines | Verification in this sandbox |
| --- | --- | ---: | --- |
| Rust engine + studio | `_engine/TSBE/core-rust/crates` | 80,426 | `cargo test --workspace` — 471 passing |
| Native egui UI | `core-rust/crates/tsbe-native-ui` | 2,395 | 29 tests; paints a 900×600 frame in 496 ms |
| C++ renderer + GPU | `_engine/TSBE/render-cpp` | 3,951 | 158 checks, `g++` warning-clean |
| C# gameplay | `_engine/TSBE/gameplay-csharp` | 2,571 | `dotnet run` — 206 checks |
| Java fallback | `_engine/TSBE/gameplay-java` | 1,254 | 89 checks, JNI shim compiles |
| React shell | `engine-shell` | 15,220 | `tsc --noEmit` clean, 333 vitest in 24 files |

Verified total: **103,422 lines**, **1,257 automated checks** across five
toolchains. The native UI count sits inside the Rust total; it is listed
separately because it is the newest layer.

## Phase 1 — player-authored gameplay

Grow the C# layer from 2.5k to a real game framework, and give the Java fallback a
complete Android surface. This is what turns the engine from a renderer with a
scene into something a game can be built on.

| Module | Target lines |
| --- | ---: |
| Inventory, loot tables, item stacks | 9,000 |
| Quests: state machines, objectives, rewards | 11,000 |
| Save/load with schema migration | 8,000 |
| Status effects, damage over time, resistances | 7,000 |
| Navigation: patrol, cover, doors, links | 16,000 |
| Behaviour trees (shared with Phase 5) | 12,000 |
| Combat resolution and spawning | 8,000 |
| Java Android surface: input, lifecycle, warm-up, crash reports | 9,000 |
| Scenario tests and replay harness | 12,000 |
| **Total** | **~92,000** |

*Status: started.* Pathfinding, behaviour trees, combat, spawning, logging,
device profiling, atomic saves and the JNI bridge are in and tested (206 + 89
checks). Inventory, quests, migration and the Android lifecycle are open.

*Gate:* `dotnet run -c Release` and `JAVA_HOME=... ./build.sh` green; a save
written by the previous schema loads after migration.

## Phase 2 — PBR materials and lighting

The renderer is the layer everything else looks through, so it comes before
Vulkan and before content work. The CPU reference and the GPU shader must agree;
an image test compares them whenever a device exists.

| Module | Target lines |
| --- | ---: |
| BRDF core, material model, point/directional lights *(in)* | 1,400 |
| Clustered light culling and light proxies | 9,000 |
| Shadow maps: cascades, PCF/PCSS, bias handling | 13,000 |
| Image-based lighting: irradiance, prefiltered specular, BRDF LUT | 12,000 |
| Material graph and texture pipeline (sRGB, normal, ORM, atlases) | 16,000 |
| Post chain: bloom, SSAO, TAA/FXAA, tone map, grading | 18,000 |
| Instancing, indirect draws, occlusion culling | 10,000 |
| Deferred G-buffer and forward+ fallback | 12,000 |
| Studio material editor bound to the Rust material model | 6,000 |
| Golden-image tests, PBR unit tests *(in)* | 4,000 |
| **Total** | **~101,000** |

*Status: BRDF, metallic/roughness, directional key and fill, up to four point
lights with inverse-square falloff and a soft range cut-off are in, on both the
CPU and the GLSL path. 48 new C++ checks cover the lobes, the falloff and
GPU/CPU parity, but the sandbox has no Vulkan/GL device, so the parity branch
runs its shader-source and fallback assertions rather than a pixel comparison.*

*Gate:* the C++ suite is warning-clean and green; a scene with a metal and a
dielectric sphere renders identically on the CPU reference and the GL path within
18 levels per channel for 95% of pixels. That comparison needs a machine with a
display; until then the phase is open by definition.

## Phase 3 — Vulkan backend

Replace the GL 3.2 draw path with a recorded Vulkan 1.3 backend while keeping the
CPU rasteriser as the reference and the CI path. The target device is Mali-G57
class hardware, where the driver prefers a small number of large command buffers
and explicit synchronisation.

| Module | Target lines |
| --- | ---: |
| Instance, physical/logical device, queue families | 8,000 |
| Swapchain, present modes, resize, Android surface | 11,000 |
| Memory allocator: heaps, suballocation, staging | 10,000 |
| Descriptor sets, pools, push constants | 8,000 |
| Pipelines, shader modules, SPIR-V reflection | 13,000 |
| Command recording, barriers, timeline semaphores | 13,000 |
| Render graph: passes, transient resources, aliasing | 15,000 |
| Frame pacing, mailbox/fifo, latency budget | 7,000 |
| Validation layers, debug messenger, device-lost recovery | 8,000 |
| Headless tests, mock ICD, golden frames | 9,000 |
| **Total** | **~102,000** |

*Status: the probe enumerates Vulkan 1.3 and falls back honestly; the GL 3.2
draw, frame packing and software reference are in. No Vulkan command buffer has
been recorded yet — this phase has not started.*

*Gate:* the same golden frames pass on the Vulkan backend, the GL fallback and
the CPU reference; validation layers report no errors; a device-loss test
recreates every resource.

## Phase 4 — multiplayer

Deterministic lockstep is the cheapest honest model for a strategy game, with
client-side prediction for input latency and snapshots for late joiners.

| Module | Target lines |
| --- | ---: |
| Transport: UDP sockets, reliability, fragmentation, MTU | 15,000 |
| Serialisation: bit packing, delta snapshots, versioning | 12,000 |
| Lockstep tick scheduling and input delay | 11,000 |
| Prediction and reconciliation for the local player | 14,000 |
| Interest management, priority, bandwidth budget | 10,000 |
| Lobbies, matchmaking, reconnect | 9,000 |
| NAT traversal and relay fallback | 10,000 |
| Validation, desync detection, replay files | 12,000 |
| Simulated-latency and packet-loss test harness | 9,000 |
| **Total** | **~102,000** |

*Status: not started.* The deterministic core already exists, which is the hard
prerequisite; no socket code is in the tree.

*Gate:* two processes on one machine stay in sync for 10,000 ticks under 5%
packet loss and 150 ms latency; a forced desync is detected and reported with the
tick and the mismatched field.

## Phase 5 — advanced AI and behaviour trees

The current trees are a usable baseline. This phase makes them authorable,
debuggable and cheap enough for hundreds of agents.

| Module | Target lines |
| --- | ---: |
| Behaviour tree runtime, decorators, services *(base in)* | 16,000 |
| Utility AI: considerations, curves, response curves | 12,000 |
| GOAP planner: actions, preconditions, cost, replanning | 14,000 |
| Navmesh baking: voxelise, regions, contours, polygons | 20,000 |
| Navmesh query: A*, funnel, off-mesh links, dynamic obstacles | 14,000 |
| Crowd steering and local avoidance | 12,000 |
| Perception, blackboard sharing, squads | 10,000 |
| Debug views: tree inspector, planner trace, navmesh overlay | 8,000 |
| Scenario and soak tests | 8,000 |
| **Total** | **~114,000** |

*Status: sequence/selector/condition/action/inverter/cooldown/utility nodes,
blackboard, A* with octile heuristic and path simplification are in and tested.
Baking, funnel paths and crowds are open.*

*Gate:* 500 agents path across a baked map without frame-time spikes; a planner
trace reproduces a known plan; fuzz tests do not panic on malformed maps.

## Phase 6 — audio and animation

| Module | Target lines |
| --- | ---: |
| Mixer graph, buses, sends, ducking | 12,000 |
| DSP: biquad, shelves, delay, reverb, compressor, limiter | 18,000 |
| Spatialisation, distance models, occlusion | 10,000 |
| Streaming and decoding (WAV, Ogg Vorbis) | 12,000 |
| Animation graph, layers, blend spaces | 14,000 |
| Skinning, dual quaternions, IK | 13,000 |
| Root motion, events, retargeting | 9,000 |
| Import, compression, clip database | 8,000 |
| Offline render tests and loudness checks | 6,000 |
| **Total** | **~102,000** |

*Status: the Rust audio path has tested DSP processors (EQ, shelves, bass boost,
virtualiser, reverb); the C++ side has no audio. Animation data structures exist
in the studio scene model; no graph evaluation yet.*

*Gate:* an offline mix matches a reference render sample-for-sample; a 60 fps
animation playback test holds its timing under dropped frames.

## Delivery discipline

- **One phase at a time.** Later phases are not counted while an earlier gate is
  red.
- **The gate is a command, not a feeling.** Each phase lists the exact suites
  that must pass. Numbers in this file are replaced with the measured ones at
  the end of the phase.
- **Early exit is allowed, silence is not.** If a phase stops early, the
  remaining modules are listed in `CURRENT_STATE.md` with the reason; a partial
  phase never claims its full budget.
- **No generated code.** Bindings generated by a tool are excluded from the
  count unless a hand-written test exercises them.
- **The 2M figure stays a direction, not a promise.** At ~100k verified lines
  per phase, 2M is twenty phases, and the later ones depend on decisions this
  roadmap cannot make yet.

## What is deliberately not claimed

- The C# and Java layers compile and test on a desktop JDK/.NET, but no Android
  APK has been rebuilt in this sandbox: the Android SDK is not installed.
  `tools/build_studio_apk.sh` is the real pipeline and its prerequisites are
  documented in `_agent_docs/ANDROID_BUILD.md`.
- The GPU backend compiles and falls back correctly. This sandbox has no
  `/dev/dri` and no EGL/GL headers, so the draw path is exercised only through its
  fallback and its shader source.
- The native screen paints through a software rasteriser here. The X11 window
  host is written and unit-tested, but no display exists in the sandbox, so the
  windowed path reports "cannot open a display" rather than being seen.
- The parity test in Phase 2 compares pixels only on a machine with a device; in
  CI it checks the shader source and the fallback instead, and says so.
