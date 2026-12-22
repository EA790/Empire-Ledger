# Phase 8 feature catalog

Generated from `crates/tsbe-studio/src/catalog.rs` by `tsbe catalog`. Edit the
table in that file, not here; a test fails if this document and the code
disagree.

Status is measured, not planned:

- **Implemented** - a real algorithm in the named module, covered by the
  assertions that module runs.
- **Scaffolded** - the module exists and is wired into the engine, but its
  checks are a placeholder. It compiles and does nothing useful yet.
- **Designed** - specified in the plan, no code.

**Totals:** 159 implemented, 67 scaffolded, 124 designed, 350 rows.

| Part | Implemented | Scaffolded | Designed | Total |
|---|---|---|---|---|
| 1 Modelling (Blender-inspired) | 35 | 3 | 12 | 50 |
| 2 Scene authoring (Unity-inspired) | 20 | 10 | 20 | 50 |
| 3 Renderer (Unreal-inspired) | 15 | 9 | 26 | 50 |
| 4 Studio UI and level editor | 17 | 18 | 15 | 50 |
| 5 Animation and mocap | 20 | 14 | 16 | 50 |
| 6 Asset pipeline | 19 | 10 | 21 | 50 |
| 7 Gameplay mechanics | 33 | 3 | 14 | 50 |

## Part 1 - Modelling (Blender-inspired)

| # | Feature | Status | Module |
|---|---|---|---|
| 1 | Mesh kernel | Implemented | `mesh.rs` |
| 2 | Extrude faces | Implemented | `mesh.rs` |
| 3 | Bevel faces | Implemented | `mesh.rs` |
| 4 | Catmull-Clark subdivide | Implemented | `mesh.rs` |
| 5 | Loop cut | Designed | - |
| 6 | Knife / bisect | Designed | - |
| 7 | Merge and weld | Designed | - |
| 8 | Bridge edge loops | Designed | - |
| 9 | Boolean operations | Designed | - |
| 10 | Mirror modifier | Designed | - |
| 11 | Sculpt: draw | Implemented | `sculpt.rs` |
| 12 | Sculpt: smooth | Implemented | `sculpt.rs` |
| 13 | Sculpt: pinch | Implemented | `sculpt.rs` |
| 14 | Sculpt: flatten | Implemented | `sculpt.rs` |
| 15 | Sculpt: grab | Designed | - |
| 16 | Sculpt: symmetry | Implemented | `sculpt.rs` |
| 17 | Sculpt: remesh / dynamic topology | Designed | - |
| 18 | UV: planar projection | Implemented | `uv.rs` |
| 19 | UV: cylindrical projection | Implemented | `uv.rs` |
| 20 | UV: LSCM unwrap | Designed | - |
| 21 | UV: island packing | Implemented | `uv.rs` |
| 22 | UV: overlap validation | Implemented | `uv.rs` |
| 23 | Texture painting | Implemented | `texture.rs` |
| 24 | PBR material | Implemented | `material.rs` |
| 25 | Material node graph | Implemented | `matgraph.rs` |
| 26 | Procedural textures | Scaffolded | `texture.rs` |
| 27 | Viewport renderer | Designed | - |
| 28 | Offline path trace | Designed | - |
| 29 | Armature and bones | Implemented | `rig.rs` |
| 30 | Skin weights | Implemented | `rig.rs` |
| 31 | Weight paint | Scaffolded | `rig.rs` |
| 32 | Geometry nodes | Implemented | `nodes.rs` |
| 33 | Geometry fields | Scaffolded | `nodes.rs` |
| 34 | Addon: Spring Bones | Implemented | `addons.rs` |
| 35 | Addon: Disarray | Implemented | `addons.rs` |
| 36 | Addon: Animax | Implemented | `addons.rs` |
| 37 | Addon: Node Wrangler | Implemented | `addons.rs` |
| 38 | Addon: Kit Ops | Implemented | `addons.rs` |
| 39 | Addon: Simply Cloth | Implemented | `addons.rs` |
| 40 | Addon: Lighter | Implemented | `addons.rs` |
| 41 | Addon: UV Packmaster | Implemented | `addons.rs` |
| 42 | Addon: Mesh Machine | Implemented | `addons.rs` |
| 43 | Addon: Curvy 3D | Implemented | `addons.rs` |
| 44 | Addon: Machin3Tools | Implemented | `addons.rs` |
| 45 | Addon: DecalMachine | Implemented | `addons.rs` |
| 46 | Addon: Quick Fur | Implemented | `addons.rs` |
| 47 | Addon: HardOps | Implemented | `addons.rs` |
| 48 | Addon: BlenderKit | Implemented | `addons.rs` |
| 49 | Sculpta import / export | Implemented | `sculpta.rs` |
| 50 | Asset library and presets | Designed | - |

## Part 2 - Scene authoring (Unity-inspired)

| # | Feature | Status | Module |
|---|---|---|---|
| 51 | Scene graph | Implemented | `scene.rs` |
| 52 | Transform hierarchy | Implemented | `scene.rs` |
| 53 | Scene view camera and gizmos | Designed | - |
| 54 | Hierarchy panel operations | Designed | - |
| 55 | Inspector property model | Scaffolded | `editor.rs` |
| 56 | Selection and multi-edit | Designed | - |
| 57 | Scene serialisation | Designed | - |
| 58 | Undo / redo stack | Designed | - |
| 59 | Prefab asset | Scaffolded | `prefab.rs` |
| 60 | Prefab instance | Scaffolded | `prefab.rs` |
| 61 | Prefab overrides | Scaffolded | `prefab.rs` |
| 62 | Nested prefabs | Scaffolded | `prefab.rs` |
| 63 | Prefab variants | Designed | - |
| 64 | Terrain heightmap | Implemented | `terrain.rs` |
| 65 | Terrain sculpt brushes | Implemented | `terrain.rs` |
| 66 | Terrain splat painting | Implemented | `terrain.rs` |
| 67 | Foliage placement | Designed | - |
| 68 | Terrain LOD | Designed | - |
| 69 | Terrain collider | Designed | - |
| 70 | Directional light | Scaffolded | `lightprobe.rs` |
| 71 | Point and spot lights | Designed | - |
| 72 | Light probes (L2 SH) | Implemented | `lightprobe.rs` |
| 73 | Reflection probes | Designed | - |
| 74 | Lightmap baking | Designed | - |
| 75 | Mixed lighting | Designed | - |
| 76 | Timeline keyframes | Implemented | `timeline.rs` |
| 77 | Curves and tangents | Implemented | `timeline.rs` |
| 78 | Event tracks | Implemented | `timeline.rs` |
| 79 | Animator state machine | Scaffolded | `blendtree.rs` |
| 80 | Visual scripting graph | Implemented | `vscript.rs` |
| 81 | Visual scripting VM | Implemented | `vscript.rs` |
| 82 | Script variables | Implemented | `vscript.rs` |
| 83 | Script events | Implemented | `vscript.rs` |
| 84 | Avatar bone mapping | Scaffolded | `rig.rs` |
| 85 | Humanoid retarget | Scaffolded | `motion.rs` |
| 86 | IK solver | Implemented | `ik.rs` |
| 87 | Constraints | Implemented | `constraints.rs` |
| 88 | Rigidbody | Scaffolded | `constraints.rs` |
| 89 | Colliders | Designed | - |
| 90 | Joints | Implemented | `constraints.rs` |
| 91 | Raycast queries | Designed | - |
| 92 | Character controller | Designed | - |
| 93 | Trigger events | Designed | - |
| 94 | Audio mixer buses | Implemented | `mixer.rs` |
| 95 | Snapshots and ducking | Implemented | `mixer.rs` |
| 96 | Spatial audio | Implemented | `audio_dsp.rs` |
| 97 | Layers and tags | Designed | - |
| 98 | Gizmo snapping | Designed | - |
| 99 | Grid and units | Designed | - |
| 100 | Project settings | Implemented | `editor.rs` |

## Part 3 - Renderer (Unreal-inspired)

| # | Feature | Status | Module |
|---|---|---|---|
| 101 | Virtualised geometry (cluster LOD) | Implemented | `virtualgeo.rs` |
| 102 | Geometry streaming | Scaffolded | `virtualgeo.rs` |
| 103 | Global illumination (probe grid) | Scaffolded | `gi.rs` |
| 104 | Screen-space reflections | Designed | - |
| 105 | Visual script compiler | Implemented | `vscript.rs` |
| 106 | Visual script VM | Implemented | `vscript.rs` |
| 107 | Cinematic sequencer | Implemented | `sequencer.rs` |
| 108 | Material editor graph | Implemented | `matgraph.rs` |
| 109 | Material instances | Implemented | `matgraph.rs` |
| 110 | Particle editor | Scaffolded | `vfx.rs` |
| 111 | Particle integration | Implemented | `vfx.rs` |
| 112 | Volumetric fog | Designed | - |
| 113 | Volumetric clouds | Designed | - |
| 114 | Ray-traced shadows | Designed | - |
| 115 | Cascaded shadow maps | Designed | - |
| 116 | Clustered punctual lights | Designed | - |
| 117 | ACES tone mapping | Implemented | `postfx.rs` |
| 118 | Bloom | Implemented | `postfx.rs` |
| 119 | Depth of field | Scaffolded | `postfx.rs` |
| 120 | Motion blur | Scaffolded | `postfx.rs` |
| 121 | Colour grading | Implemented | `postfx.rs` |
| 122 | SSAO | Implemented | `postfx.rs` |
| 123 | Temporal anti-aliasing | Scaffolded | `postfx.rs` |
| 124 | Film grain and vignette | Scaffolded | `postfx.rs` |
| 125 | Sky atmosphere | Designed | - |
| 126 | Landscape | Designed | - |
| 127 | World partition | Designed | - |
| 128 | Level streaming | Designed | - |
| 129 | HLOD | Designed | - |
| 130 | Screen-space GI | Designed | - |
| 131 | Distance-field AO | Designed | - |
| 132 | Decal system | Designed | - |
| 133 | Foliage instancing | Designed | - |
| 134 | Foliage wind | Designed | - |
| 135 | Subsurface scattering | Designed | - |
| 136 | Clear-coat material | Implemented | `material.rs` |
| 137 | Anisotropic material | Designed | - |
| 138 | Emissive and IES profiles | Designed | - |
| 139 | Exposure and eye adaptation | Scaffolded | `postfx.rs` |
| 140 | Stat overlay | Implemented | `profiler.rs` |
| 141 | GPU profiler | Scaffolded | `profiler.rs` |
| 142 | Shader permutation cache | Designed | - |
| 143 | Virtual texturing | Designed | - |
| 144 | Linear colour workflow | Implemented | `postfx.rs` |
| 145 | Render graph | Designed | - |
| 146 | Async compute queue | Designed | - |
| 147 | Occlusion culling | Designed | - |
| 148 | Frustum culling | Designed | - |
| 149 | Multi-viewport | Designed | - |
| 150 | Optional heavy-feature toggles | Implemented | `editor.rs` |

## Part 4 - Studio UI and level editor

| # | Feature | Status | Module |
|---|---|---|---|
| 151 | Main menu | Implemented | `editor.rs` |
| 152 | Project settings panel | Implemented | `editor.rs` |
| 153 | Editor settings panel | Implemented | `editor.rs` |
| 154 | Device specs check | Implemented | `budget.rs` |
| 155 | Performance budget calculator | Implemented | `budget.rs` |
| 156 | In-app terminal | Implemented | `terminal.rs` |
| 157 | Console and log | Implemented | `terminal.rs` |
| 158 | Localhost browser | Scaffolded | `preview.rs` |
| 159 | Preview (web / app / game) | Implemented | `preview.rs` |
| 160 | Multiplayer collaboration | Implemented | `collab.rs` |
| 161 | Asset browser | Implemented | `atlas.rs` |
| 162 | CPU profiler | Implemented | `profiler.rs` |
| 163 | GPU profiler | Scaffolded | `profiler.rs` |
| 164 | Level editor: tilemap | Scaffolded | `editor.rs` |
| 165 | Level editor: terrain | Scaffolded | `editor.rs` |
| 166 | Level editor: foliage | Designed | - |
| 167 | NavMesh baker | Implemented | `navmesh.rs` |
| 168 | Lighting baker | Designed | - |
| 169 | GitHub OAuth | Scaffolded | `github.rs` |
| 170 | Repository browser | Scaffolded | `github.rs` |
| 171 | Commit | Scaffolded | `github.rs` |
| 172 | Push | Scaffolded | `github.rs` |
| 173 | Pull | Scaffolded | `github.rs` |
| 174 | Branching | Implemented | `github.rs` |
| 175 | CLI: create | Scaffolded | `cli` |
| 176 | CLI: build | Scaffolded | `cli` |
| 177 | CLI: export | Scaffolded | `cli` |
| 178 | CLI: run | Scaffolded | `cli` |
| 179 | Dockable panels | Designed | - |
| 180 | Theme system | Implemented | `settings.rs` |
| 181 | Command palette | Designed | - |
| 182 | Shortcut map | Implemented | `settings.rs` |
| 183 | Search everywhere | Designed | - |
| 184 | Play in editor | Designed | - |
| 185 | Playtest recording | Designed | - |
| 186 | Hot reload | Designed | - |
| 187 | Error reporting | Scaffolded | `terminal.rs` |
| 188 | Autosave and crash recovery | Designed | - |
| 189 | Asset import watcher | Designed | - |
| 190 | Dependency graph | Implemented | `atlas.rs` |
| 191 | Build pipeline | Scaffolded | `cli` |
| 192 | Packaging targets | Scaffolded | `cli` |
| 193 | Device simulator | Implemented | `budget.rs` |
| 194 | Accessibility: keyboard navigation | Designed | - |
| 195 | Accessibility: screen reader labels | Designed | - |
| 196 | Accessibility: contrast and scale | Designed | - |
| 197 | Localisation | Scaffolded | `settings.rs` |
| 198 | Plugin API | Scaffolded | `addons.rs` |
| 199 | Update channel | Designed | - |
| 200 | Opt-in local telemetry | Designed | - |

## Part 5 - Animation and mocap

| # | Feature | Status | Module |
|---|---|---|---|
| 201 | Keyframe animation | Implemented | `timeline.rs` |
| 202 | Curve editing | Scaffolded | `timeline.rs` |
| 203 | NLA layers | Designed | - |
| 204 | Dope sheet | Designed | - |
| 205 | Motion matching | Implemented | `motion.rs` |
| 206 | Motion database | Implemented | `motion.rs` |
| 207 | Two-bone IK | Implemented | `ik.rs` |
| 208 | FABRIK IK | Implemented | `ik.rs` |
| 209 | Full-body IK | Designed | - |
| 210 | Blend trees | Implemented | `blendtree.rs` |
| 211 | Blend space 1D | Implemented | `blendtree.rs` |
| 212 | Blend space 2D | Implemented | `blendtree.rs` |
| 213 | Animation state machine | Scaffolded | `blendtree.rs` |
| 214 | Root motion | Designed | - |
| 215 | Retargeting | Scaffolded | `motion.rs` |
| 216 | Facial rig | Implemented | `face.rs` |
| 217 | Facial animation clip | Scaffolded | `face.rs` |
| 218 | Viseme lip sync | Implemented | `face.rs` |
| 219 | Mocap: video ingest | Scaffolded | `mocap.rs` |
| 220 | Mocap: pose estimation | Scaffolded | `mocap.rs` |
| 221 | Mocap: 2D to 3D lift | Implemented | `mocap.rs` |
| 222 | Mocap: retarget to rig | Implemented | `mocap.rs` |
| 223 | Mocap: front camera capture | Scaffolded | `mocap.rs` |
| 224 | Mocap: smoothing | Implemented | `mocap.rs` |
| 225 | Mocap: foot contact lock | Scaffolded | `mocap.rs` |
| 226 | 5-angle character sheet | Implemented | `sheet.rs` |
| 227 | Character sheet projection | Implemented | `sheet.rs` |
| 228 | Animation events | Implemented | `timeline.rs` |
| 229 | Animation compression | Designed | - |
| 230 | Additive animation | Designed | - |
| 231 | Layered animation | Designed | - |
| 232 | Look-at rig | Scaffolded | `ik.rs` |
| 233 | Foot IK | Implemented | `ik.rs` |
| 234 | Hand IK | Scaffolded | `ik.rs` |
| 235 | Spine twist distribution | Designed | - |
| 236 | Cloth simulation (bones) | Implemented | `addons.rs` |
| 237 | Spring bones | Implemented | `addons.rs` |
| 238 | Ragdoll | Designed | - |
| 239 | Animation baking | Designed | - |
| 240 | Timeline scrubbing | Implemented | `timeline.rs` |
| 241 | Onion skinning | Designed | - |
| 242 | Motion warping | Designed | - |
| 243 | Turn in place | Designed | - |
| 244 | Stride matching | Designed | - |
| 245 | Procedural walk cycle | Scaffolded | `motion.rs` |
| 246 | Secondary motion | Designed | - |
| 247 | Animation mixer | Scaffolded | `blendtree.rs` |
| 248 | Animation LOD | Designed | - |
| 249 | Animation preview | Scaffolded | `preview.rs` |
| 250 | Animation export (glTF) | Scaffolded | `gltfio.rs` |

## Part 6 - Asset pipeline

| # | Feature | Status | Module |
|---|---|---|---|
| 251 | glTF import | Implemented | `gltfio.rs` |
| 252 | glTF export | Implemented | `gltfio.rs` |
| 253 | OBJ import | Implemented | `objio.rs` |
| 254 | OBJ export | Implemented | `objio.rs` |
| 255 | FBX import | Implemented | `fbx.rs` |
| 256 | FBX export | Implemented | `fbx.rs` |
| 257 | Texture import (PNG / JPEG / WebP) | Scaffolded | `texture.rs` |
| 258 | Texture compression (BC / ASTC) | Designed | - |
| 259 | Texture packer (atlas) | Implemented | `atlas.rs` |
| 260 | Sprite sheet generator | Implemented | `atlas.rs` |
| 261 | LOD generator | Implemented | `lodgen.rs` |
| 262 | Mesh decimation (quadric) | Implemented | `lodgen.rs` |
| 263 | Vertex cache optimiser | Implemented | `lodgen.rs` |
| 264 | Meshlet builder | Implemented | `virtualgeo.rs` |
| 265 | Material baking | Designed | - |
| 266 | Lightmap UV generation | Designed | - |
| 267 | Audio import (WAV) | Implemented | `audio.rs` |
| 268 | Audio mixer (offline) | Implemented | `mixer.rs` |
| 269 | Audio encoder (OGG) | Designed | - |
| 270 | Cubemap conversion | Designed | - |
| 271 | HDR import | Scaffolded | `texture.rs` |
| 272 | Font atlas generator | Designed | - |
| 273 | Icon generator | Scaffolded | `atlas.rs` |
| 274 | Asset dependency graph | Implemented | `atlas.rs` |
| 275 | Asset GUID database | Implemented | `atlas.rs` |
| 276 | Asset reimport | Designed | - |
| 277 | Asset variants | Designed | - |
| 278 | Asset bundles | Designed | - |
| 279 | Content addressing | Designed | - |
| 280 | Compression (zstd / lz4) | Designed | - |
| 281 | Archive format | Designed | - |
| 282 | Streaming manifest | Designed | - |
| 283 | Asset validation | Scaffolded | `atlas.rs` |
| 284 | Thumbnail generation | Designed | - |
| 285 | Metadata and preview | Scaffolded | `atlas.rs` |
| 286 | Sculpta export | Implemented | `sculpta.rs` |
| 287 | Sculpta import | Implemented | `sculpta.rs` |
| 288 | Sculpta material round-trip | Designed | - |
| 289 | Prefab export | Scaffolded | `prefab.rs` |
| 290 | Scene export | Implemented | `gltfio.rs` |
| 291 | Animation export | Scaffolded | `gltfio.rs` |
| 292 | Collision mesh generation | Designed | - |
| 293 | Lightmap atlas | Designed | - |
| 294 | Texture channel packing | Scaffolded | `texture.rs` |
| 295 | Normal map generation | Scaffolded | `texture.rs` |
| 296 | AO baker | Designed | - |
| 297 | Decal atlas | Designed | - |
| 298 | Foliage mesh merge | Designed | - |
| 299 | Impostor baker | Designed | - |
| 300 | Asset import pipeline | Scaffolded | `atlas.rs` |

## Part 7 - Gameplay mechanics

| # | Feature | Status | Module |
|---|---|---|---|
| 301 | Skill trees | Implemented | `skills.rs` |
| 302 | Skill ranks and cost | Implemented | `skills.rs` |
| 303 | Skill respec | Implemented | `skills.rs` |
| 304 | NPC memory | Designed | - |
| 305 | Quests | Implemented | `gp_quests.rs` |
| 306 | Quest objectives | Implemented | `gp_quests.rs` |
| 307 | Dialogue | Implemented | `gp_dialogue.rs` |
| 308 | Dialogue conditions | Implemented | `gp_dialogue.rs` |
| 309 | Reputation | Implemented | `reputation.rs` |
| 310 | Faction relations | Implemented | `reputation.rs` |
| 311 | Crime and bounty | Implemented | `crime.rs` |
| 312 | Wanted levels | Implemented | `crime.rs` |
| 313 | Economy: supply and demand | Implemented | `gp_economy.rs` |
| 314 | Trade routes | Scaffolded | `gp_economy.rs` |
| 315 | Inflation | Scaffolded | `gp_economy.rs` |
| 316 | Crafting | Implemented | `gp_crafting.rs` |
| 317 | Recipe stations | Implemented | `gp_crafting.rs` |
| 318 | Crafting byproducts | Implemented | `gp_crafting.rs` |
| 319 | Combat: real-time | Implemented | `combat.rs` |
| 320 | Combat: turn-based | Implemented | `combat.rs` |
| 321 | Damage and resistance model | Implemented | `combat.rs` |
| 322 | Status effects | Implemented | `combat.rs` |
| 323 | Stealth detection | Implemented | `stealth.rs` |
| 324 | Stealth noise | Implemented | `stealth.rs` |
| 325 | Parkour traversal | Implemented | `parkour.rs` |
| 326 | Climbing | Implemented | `parkour.rs` |
| 327 | Building placement | Implemented | `building.rs` |
| 328 | Structural support | Implemented | `building.rs` |
| 329 | Farming growth | Implemented | `farming.rs` |
| 330 | Seasons | Implemented | `farming.rs` |
| 331 | Relationships and affinity | Implemented | `relationships.rs` |
| 332 | Jealousy and social memory | Implemented | `relationships.rs` |
| 333 | Machines: gears | Implemented | `machines.rs` |
| 334 | Belts | Implemented | `machines.rs` |
| 335 | Hydraulics | Implemented | `machines.rs` |
| 336 | Power grid | Implemented | `machines.rs` |
| 337 | Save and load | Designed | - |
| 338 | Inventory | Designed | - |
| 339 | Loot tables | Designed | - |
| 340 | Progression and XP | Designed | - |
| 341 | Achievements | Designed | - |
| 342 | Fast travel | Designed | - |
| 343 | Day and night cycle | Designed | - |
| 344 | Weather | Designed | - |
| 345 | NPC schedules | Designed | - |
| 346 | Spawn director | Designed | - |
| 347 | Difficulty scaling | Designed | - |
| 348 | Accessibility gameplay options | Designed | - |
| 349 | Modding hooks | Scaffolded | `addons.rs` |
| 350 | Tutorial and onboarding | Designed | - |

## Reading the numbers

Implemented rows concentrate in the geometry kernel and the gameplay systems,
because that is where the work went. A Scaffolded row means the interface is in
place and the behaviour is not; treating it as done is the mistake this table
exists to prevent.

## Part 6 addendum - audio backends (100)

Forty Android, thirty Linux, thirty Windows APIs. Status follows the rule above, with
one clarification: **implemented** here means the signal path exists and is tested in
`audio_dsp.rs` or `midi.rs`; the platform binding is still designed. No row claims that
a driver was opened. `Scaffolded` means the router can select the API once a binding
exists. `Designed` means it is named for planning only.

| Platform | Rows | Implemented | Scaffolded | Designed |
|---|---|---|---|---|
| Android | 40 | 15 | 20 | 5 |
| Linux | 30 | 3 | 17 | 10 |
| Windows | 30 | 3 | 20 | 7 |

### Android (40 rows)

| API | Kind | Status | Latency | Ch | Resample | Hotplug | Rust processor |
|---|---|---|---|---|---|---|---|
| AAudio (`aaudio`) | playback | scaffolded | low | 2 | yes | yes | - |
| OpenSL ES (`opensl`) | playback | scaffolded | low | 2 | yes | no | - |
| Oboe (`oboe`) | playback | scaffolded | low | 2 | yes | yes | - |
| AudioTrack (`audiotrack`) | playback | scaffolded | normal | 2 | yes | no | - |
| AudioRecord (`audiorecord`) | capture | scaffolded | low | 1 | no | no | - |
| MediaPlayer (`mediaplayer`) | playback | designed | normal | 2 | yes | no | - |
| ExoPlayer (Media3) (`exoplayer`) | playback | scaffolded | normal | 2 | yes | yes | - |
| Media3 Transformer (`media3-transformer`) | codec | designed | offline | 2 | yes | no | - |
| SoundPool (`soundpool`) | playback | scaffolded | normal | 2 | yes | no | - |
| AudioManager (`audiomanager`) | device | scaffolded | normal | 2 | no | yes | - |
| Audio Focus (`audiofocus`) | device | scaffolded | normal | 2 | no | no | - |
| Stream Types (`stream-types`) | device | designed | normal | 2 | no | no | - |
| AudioEffect (`audioeffect`) | effect | scaffolded | low | 2 | no | no | - |
| Equalizer (`equalizer`) | effect | implemented | low | 2 | no | no | `Equaliser` |
| BassBoost (`bassboost`) | effect | implemented | low | 2 | no | no | `BassBoost` |
| Virtualizer (`virtualizer`) | effect | implemented | low | 2 | no | no | `Virtualiser` |
| PresetReverb (`preset-reverb`) | effect | scaffolded | normal | 2 | no | no | - |
| Reverb (`reverb`) | effect | implemented | normal | 2 | no | no | `Reverb` |
| Echo (`echo`) | effect | implemented | normal | 2 | no | no | `Echo` |
| Distortion (`distortion`) | effect | implemented | low | 2 | no | no | `Distortion` |
| Compressor (`compressor`) | effect | implemented | low | 2 | no | no | `Compressor` |
| Limiter (`limiter`) | effect | implemented | low | 2 | no | no | `Limiter` |
| DynamicsProcessing (`dynamics-processing`) | effect | scaffolded | low | 2 | no | no | - |
| LoudnessEnhancer (`loudness-enhancer`) | effect | scaffolded | normal | 2 | no | no | - |
| Noise Suppressor (`noise-suppressor`) | effect | implemented | low | 1 | no | no | `NoiseSuppressor` |
| Acoustic Echo Canceller (`aec`) | effect | implemented | low | 1 | no | no | `EchoCanceller` |
| Automatic Gain Control (`agc`) | effect | implemented | low | 1 | no | no | `AutomaticGain` |
| Volume Boost (`volume-boost`) | effect | scaffolded | low | 2 | no | no | - |
| Spatial Audio (`spatial-audio`) | effect | scaffolded | normal | 2 | no | no | - |
| 3D Audio (`3d-audio`) | effect | implemented | low | 2 | no | no | `spatialise` |
| HRTF (`hrtf`) | effect | implemented | low | 2 | no | no | `Hrtf` |
| Ambisonics (`ambisonics`) | effect | implemented | low | 2 | no | no | `encode_ambisonic` |
| Low Latency Path (`low-latency`) | device | scaffolded | low | 2 | no | no | - |
| High Resolution Output (`high-res`) | device | scaffolded | normal | 2 | no | yes | - |
| Bluetooth Audio (`bluetooth`) | device | scaffolded | offline | 2 | yes | yes | - |
| USB Audio (`usb-audio`) | device | scaffolded | normal | 2 | yes | yes | - |
| MIDI (`midi`) | sequencing | implemented | low | 16 | no | yes | `midi::parse` |
| Text to Speech (`tts`) | codec | designed | normal | 1 | yes | no | - |
| Speech to Text (`stt`) | codec | designed | normal | 1 | yes | no | - |
| MediaRecorder (`mediarecorder`) | capture | scaffolded | offline | 2 | yes | no | - |

### Linux (30 rows)

| API | Kind | Status | Latency | Ch | Resample | Hotplug | Rust processor |
|---|---|---|---|---|---|---|---|
| PipeWire (`pipewire`) | device | scaffolded | low | 8 | yes | yes | - |
| PulseAudio (`pulseaudio`) | device | scaffolded | normal | 8 | yes | yes | - |
| ALSA (`alsa`) | device | scaffolded | low | 8 | no | no | - |
| JACK (`jack`) | device | scaffolded | low | 8 | no | yes | - |
| PipeWire JACK (`pipewire-jack`) | device | scaffolded | low | 8 | yes | yes | - |
| GStreamer (`gstreamer`) | codec | scaffolded | normal | 8 | yes | yes | - |
| FFmpeg (`ffmpeg`) | codec | scaffolded | offline | 8 | yes | no | - |
| SDL2 Audio (`sdl2`) | playback | scaffolded | normal | 8 | yes | yes | - |
| OpenAL (`openal`) | effect | scaffolded | normal | 2 | yes | no | - |
| PortAudio (`portaudio`) | device | scaffolded | low | 2 | yes | yes | - |
| SoX (`sox`) | codec | scaffolded | offline | 8 | yes | no | - |
| LADSPA (`ladspa`) | effect | scaffolded | low | 2 | no | no | - |
| LV2 (`lv2`) | effect | scaffolded | low | 2 | no | no | - |
| VST3 (`vst3`) | effect | designed | normal | 2 | no | no | - |
| CLAP (`clap`) | effect | designed | normal | 2 | no | no | - |
| ALSA Sequencer (`alsa-midi`) | sequencing | scaffolded | low | 16 | no | yes | - |
| Realtime Scheduling (`realtime`) | device | scaffolded | low | 2 | no | no | - |
| 5.1 Surround (`surround-51`) | effect | implemented | normal | 6 | no | no | `downmix_51` |
| 7.1 Surround (`surround-71`) | effect | implemented | normal | 8 | no | no | `downmix_71` |
| WAV codec (`wav`) | codec | implemented | offline | 8 | no | no | `audio::wav_encode` |
| libsndfile (`sndfile`) | codec | scaffolded | offline | 8 | yes | no | - |
| Opus (`opus`) | codec | designed | normal | 2 | yes | no | - |
| FLAC (`flac`) | codec | designed | offline | 8 | no | no | - |
| Vorbis (`vorbis`) | codec | designed | offline | 2 | no | no | - |
| GStreamer Pipeline (`gst-pipeline`) | device | designed | normal | 8 | yes | yes | - |
| FFmpeg Encode (`ffmpeg-encode`) | codec | designed | offline | 8 | yes | no | - |
| PipeWire Filter Chain (`pipewire-filter`) | effect | scaffolded | low | 8 | yes | yes | - |
| PulseAudio Equalizer (`pulse-eq`) | effect | designed | normal | 2 | yes | no | - |
| ALSA Raw MIDI (`alsa-rawmidi`) | sequencing | designed | low | 16 | no | no | - |
| JACK Transport (`jack-transport`) | sequencing | designed | low | 2 | no | no | - |

### Windows (30 rows)

| API | Kind | Status | Latency | Ch | Resample | Hotplug | Rust processor |
|---|---|---|---|---|---|---|---|
| WASAPI (`wasapi`) | device | scaffolded | normal | 8 | yes | yes | - |
| WASAPI Shared Mode (`wasapi-shared`) | playback | scaffolded | normal | 8 | yes | yes | - |
| WASAPI Exclusive Mode (`wasapi-exclusive`) | playback | scaffolded | low | 8 | no | yes | - |
| WASAPI Loopback (`wasapi-loopback`) | capture | scaffolded | normal | 2 | yes | yes | - |
| Audio Session API (`audio-session`) | device | scaffolded | normal | 2 | no | yes | - |
| MMDevice Enumerator (`mmdevice`) | device | scaffolded | normal | 2 | no | yes | - |
| AVRT Realtime Priority (`avrt`) | device | scaffolded | low | 2 | no | no | - |
| DirectSound (`directsound`) | playback | scaffolded | normal | 8 | yes | no | - |
| XAudio2 (`xaudio2`) | playback | scaffolded | low | 8 | yes | no | - |
| X3DAudio (`x3daudio`) | effect | scaffolded | low | 8 | no | no | - |
| XAPOFX (`xapofx`) | effect | scaffolded | low | 8 | no | no | - |
| ASIO (`asio`) | device | scaffolded | low | 8 | no | yes | - |
| WinMM (waveOut) (`winmm`) | playback | scaffolded | offline | 2 | yes | no | - |
| MCI (`mci`) | playback | scaffolded | offline | 2 | yes | no | - |
| Kernel Streaming (`kernel-streaming`) | device | scaffolded | low | 8 | no | yes | - |
| WDM Driver Model (`wdm`) | device | designed | normal | 8 | no | yes | - |
| ACM Codecs (`acm`) | codec | scaffolded | offline | 2 | yes | no | - |
| DMO Effects (`dmo`) | effect | scaffolded | normal | 2 | no | no | - |
| Media Foundation (`media-foundation`) | codec | scaffolded | normal | 8 | yes | yes | - |
| Media Foundation Transform (`mft`) | effect | designed | normal | 8 | no | no | - |
| Windows Spatial Audio (`spatial-audio`) | effect | scaffolded | normal | 8 | yes | yes | - |
| Windows Sonic (`windows-sonic`) | effect | designed | normal | 2 | yes | no | - |
| Dolby Atmos (`dolby-atmos`) | effect | designed | normal | 8 | yes | no | - |
| DTS:X (`dts-x`) | effect | designed | normal | 8 | yes | no | - |
| WinMM MIDI (`winmm-midi`) | sequencing | scaffolded | low | 16 | no | yes | - |
| HRTF (`hrtf`) | effect | implemented | low | 2 | no | no | `Hrtf` |
| 5.1 Surround (`surround-51`) | effect | implemented | normal | 6 | no | no | `downmix_51` |
| 7.1 Surround (`surround-71`) | effect | implemented | normal | 8 | no | no | `downmix_71` |
| WMA (`wma`) | codec | designed | offline | 2 | no | no | - |
| AAC (Media Foundation) (`aac`) | codec | designed | offline | 2 | yes | no | - |

