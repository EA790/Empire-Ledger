# CURRENT_STATE

Last updated after audio engine (commit on `main`, APK 2.1).

## Audio engine — implemented

Everything is synthesised at runtime with the Web Audio API. There are no audio
files in the bundle, so the APK does not grow and there is nothing to decode.

| Piece | Where | Notes |
| --- | --- | --- |
| Levels + routing (pure) | `src/audio/mix.ts` | `audioLevels`, `perceptible`, `bedForScene`, `midiToHz`, `BEDS` |
| Graph, scheduler, SFX | `src/audio/engine.ts` | `audio` singleton + `installAudio()` |
| Tests | `tests/audio.test.ts` | 13 tests: level mapping, routing, bed material, tuning |

**Music beds.** Three procedural beds, scheduled 0.7 s ahead on the audio clock
(not a frame timer, so it never drifts):

- `menu` — D minor, 62 BPM, low saw/triangle drone, sparse plucked melody. Main
  menu, settings, save slots, naming and character sheet.
- `map` — G minor, 84 BPM, drone plus a band-passed frame drum on every other
  eighth. Map, city, war and battle screens.
- `story` — C minor, 52 BPM, quietest bed, no drums. Story campaign and tree.

Bed changes cross-fade the drone over ~0.6 s; the melodic scheduler switches
immediately at the bar boundary. Shared feedback delay (0.33 s, 0.26 feedback,
0.22 wet) gives the bed a small hall without smearing rhythm.

**Sound effects** (`audio.sfx(name)`): `tap`, `select`, `build`, `deny`, `hit`,
`coin`, `march`, `victory`. Shaped oscillators and one deterministic noise
buffer — no assets, nothing to load.

Wired call sites:

| Sound | Trigger |
| --- | --- |
| `tap` | Every completed tap in `core/input.ts`, through `main.ts` |
| `select` | Tapping a owned army stack or a region on the map |
| `build` / `deny` | `CityScene.placeBuilding` success / blocked placement |
| `hit` | Opening a battle report |
| `victory` | First season the win condition is met (once per run) |

## Settings integration

The six audio options are the source of truth: `music`, `musicVolume`,
`effects`, `effectsVolume`, `uiSounds`, `ambience`.

- `SettingsScene.commit()` calls `audio.applySettings(values)`, so moving the
  music slider changes the room immediately. The screen also persists first.
- Slider values use a squared curve (`perceptible`), so 50 % is a quarter of the
  gain — quieter than a linear mapping, which is what "quiet enough to think"
  needs.
- A switched-off bus ramps to an exact `0` with `linearRampToValueAtTime`, not
  an asymptotic `setTargetAtTime`. "Music off" is silence, not −70 dB.
- `uiSounds` adds a brighter harmonic on top of the button tap; it does not gate
  the tap itself, because effects volume already owns that.
- `ambience` adds a looped, low-passed wind bed under the map and story screens.
  Drums belong to the music bed and are not affected by it. Verified by node
  gain: 0.0134 when on, exactly `0` when off.

## Autoplay and Capacitor

- The `AudioContext` is created on the first pointer, key or touch event
  (`installAudio` attaches capture-phase listeners). Until then the bed is only
  remembered, never started.
- `visibilitychange` suspends the context and stops the scheduler when the app
  is backgrounded, and resumes both on return. `pageshow` re-unlocks after a
  webview freeze.
- Capacitor uses the Android system WebView, which supports Web Audio; no plugin
  or native permission is required. Playback still needs the first touch, which
  the menu always provides. This is verified in Chromium, **not** on a physical
  device from this workspace.

### Verification actually performed

Chromium (headless, 360×808 @2x), measuring peak RMS at the master bus with an
`AnalyserNode` (`audio.probe()`), not just inspecting node state:

| Check | Result |
| --- | --- |
| Context before any gesture | `suspended` |
| Context after one tap | `running` |
| Bed on the menu | `menu` |
| Bed on the map / story | `map` / `story` |
| Music volume 0 | `musicGain` exactly `0` |
| Menu music peak RMS | ≈ 0.030 |
| Ambience gain on / off | 0.0134 / `0` |
| `build` SFX peak RMS | ≈ 0.062 |
| SFX calls for all eight names | no exceptions |

## Refactoring status — on track

Done: settings model, save slots, story snapshots, talent sheet, tree layout
(`game/treeLayout.ts`), founder names (`game/names.ts`), audio (`audio/mix.ts` +
`audio/engine.ts`). Pure rules keep moving out of scenes and into tested modules.

Known debt, in order of value:

1. `StoryScene` is still 1,792 lines. The timeline card heights, borrowing and
   epilogue layout should move to `game/` the way the tree did.
2. `StrategicMapScene` (1,122) mixes camera, HUD, economy and victory; the HUD
   overlay is the obvious next extraction.
3. `drawSoftCard` is adopted by settings and saves but not yet by the story
   timeline or the city palette.

None of this blocks features; it is cleanup, and every extraction so far has
come with tests.

## Remaining stories — on track

Three campaigns ship, 56 endings total (53 divergences + 3 canon closes):

| Story | Chapters | Endings | Gate documentation |
| --- | --- | --- | --- |
| Alexander | 32 | 18 | `data/stories/README-ATG.md` |
| Napoleon | 33 | 18 | `data/stories/README-NAP.md` |
| Muhammad Ali | 29 | 20 | `data/stories/README-MAH.md` |

Story endings gate on stats (`requires.stats`, authored by
`tools/assign_ending_requirements.py`), because a historical figure's talent is
fixed and a talent gate would be free for every player. Free Play gates on
talent and traits (e.g. Philosopher King = Genius + Wise).

Seven figures exist; four have no campaign yet: Caesar, Genghis, Sadat, Achilles.
They appear in the story figure list as future lives. The authoring rules in
`AGENTS.md` still apply: facts must be fetched and cited, never written from
memory, and `tools/validate_stories.py` must pass after edits.

## Open caveats

- The APK is verified with `aapt` only; it cannot be installed on a device from
  this workspace.
- Headless Chromium reports levels, not timbre. The mix is measured, not heard;
  the balance may need one pass by ear on a phone.
