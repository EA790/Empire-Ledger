/** Application shell: boot, data validation, viewport, loop, router, HUD. */

import './styles.css';

import { GameLoop } from './core/loop';
import { Viewport } from './core/viewport';
import { SceneRouter, type SceneFactory, type SceneHost } from './core/router';
import { InputManager } from './core/input';
import { LOGICAL_HEIGHT, LOGICAL_WIDTH, syncLayoutTokens } from './core/theme';
import { layout } from './core/layout';
import { DebugHud } from './ui/hud';
import { BootScreen } from './scenes/BootScreen';
import { resourcesFor } from './game/talents';
import { CharacterSheetScene } from './scenes/CharacterSheetScene';
import { NameScene } from './scenes/NameScene';
import { SaveSlotsScene } from './scenes/SaveSlotsScene';
import { SettingsScene } from './scenes/SettingsScene';
import { listStorySlots, saveStory, type StorySnapshot } from './game/storySaves';
import { restoreStorySnapshot } from './scenes/StoryScene';
import { ModeSelect, type FreeSetup } from './scenes/ModeSelect';
import { StoryScene } from './scenes/StoryScene';
import { StrategicMapScene } from './scenes/StrategicMapScene';
import { CityScene } from './scenes/CityScene';
import { BattleScene } from './scenes/BattleScene';
import { WarScene } from './scenes/WarScene';
import { makeDate } from './core/histDate';
import { hashSeed } from './core/rng';
import { formatName } from './game/names';
import { audio, installAudio } from './audio/engine';
import { loadData, renderErrorCard } from './data/loader';
import { listSaves } from './game/save';
import { setBottomSafe } from './ui/mapHud';
import type { GameState } from './game/state';

import worldJson from '../data/world.json';
import placesJson from '../data/places.json';
import figuresJson from '../data/figures.json';
import eventsJson from '../data/events.json';
import civsJson from '../data/civs.json';
import buildingsJson from '../data/buildings.json';
import erasJson from '../data/eras.json';
import researchJson from '../data/research.json';
import unitsJson from '../data/units.json';
import adjacencyJson from '../data/adjacency.json';
import materialsJson from '../data/materials.json';
import historicalBordersJson from '../data/historical_borders.json';
import alexanderStoryJson from '../data/stories/alexander.json';
import napoleonStoryJson from '../data/stories/napoleon.json';
import muhammadAliStoryJson from '../data/stories/muhammad_ali.json';

function fatal(title: string, detail: string): void {
  const layer = document.getElementById('dom-layer') ?? document.body;
  layer.replaceChildren();
  const card = document.createElement('div');
  card.className = 'error-card';
  const h = document.createElement('h1');
  h.textContent = title;
  const p = document.createElement('p');
  p.textContent = detail;
  card.append(h, p);
  layer.appendChild(card);
}

function boot(): void {
  const canvas = document.getElementById('game-canvas');
  if (!(canvas instanceof HTMLCanvasElement)) {
    fatal('Boot failed', 'Canvas element #game-canvas is missing from index.html.');
    return;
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
    units: unitsJson,
    adjacency: adjacencyJson,
    materials: materialsJson,
    historical_borders: historicalBordersJson,
    stories: {
      version: 1,
      stories: [alexanderStoryJson, napoleonStoryJson, muhammadAliStoryJson],
    },
  });

  if (!loaded.ok) {
    const layer = document.getElementById('dom-layer') ?? document.body;
    renderErrorCard(layer, 'Data validation failed', loaded.issues);
    console.error('Empire Ledger data errors', loaded.issues);
    return;
  }

  const data = loaded.data;
  const viewport = new Viewport(canvas);
  const hud = new DebugHud();
  const ctx = viewport.ctx;

  const host = {
    now: () => performance.now(),
  } as SceneHost & { width: number; height: number };
  // Expose live geometry to scenes that still read host.width/height.
  Object.defineProperties(host, {
    width: { get: () => LOGICAL_WIDTH, enumerable: true },
    height: { get: () => LOGICAL_HEIGHT, enumerable: true },
  });

  let router: SceneRouter;
  const factories = new Map<string, SceneFactory>([
    ['BootScreen', () => new BootScreen(host, data)],
    ['ModeSelect', () => new ModeSelect(host, data)],
    ['StrategicMapScene', () => new StrategicMapScene(host, data)],
    ['NameScene', () => new NameScene(host, data)],
    ['CharacterSheetScene', () => new CharacterSheetScene(host, data)],
    ['CityScene', () => new CityScene(host, data)],
    ['BattleScene', () => new BattleScene(host)],
    ['WarScene', () => new WarScene(host)],
    ['StoryScene', () => new StoryScene(host, data)],
    ['SaveSlotsScene', () => new SaveSlotsScene(host, data)],
    ['SettingsScene', () => new SettingsScene(host, data)],
  ]);
  router = new SceneRouter(ctx, factories);

  const mapScene = () => router.currentScene as unknown as StrategicMapScene | null;

  /** Opens the city screen over the live map, sharing its state object. */
  const openCity = (cityId: string, tab?: 'build' | 'people' | 'army' | 'craft' | 'research' | 'city') => {
    const map = mapScene();
    if (!map) return;
    const state = map.currentState;
    router.push('CityScene', {
      cityId,
      tab,
      state,
      onStateChange: (s: GameState) => map.adoptState(s),
      onBack: (s: GameState) => {
        map.adoptState(s);
        router.back();
      },
    });
  };

  const pushBattle = (detail: import('./game/war').WarDetail) => {
    router.push('BattleScene', {
      detail,
      onContinue: () => router.back(),
      // Hand the same fight to the hex tactical screen. Leaving it early
      // returns to the report rather than resolving anything behind the
      // player's back.
      onFight: () =>
        router.push('WarScene', {
          seed: `${detail.regionName}:${detail.roll.toFixed(2)}`,
          regionName: detail.regionName,
          playerName: detail.attacker.label,
          enemyName: detail.defender.label,
          onExit: () => router.back(),
        }),
    });
  };

  const openMap = (setup: {
    mode: 'free' | 'story';
    startDate: ReturnType<typeof makeDate>;
    seed: string;
    resumeState?: GameState;
    choosingSeat?: boolean;
    founding?: boolean;
    playerCivId?: string;
    startResources?: { food: number; coin: number; manpower: number; influence: number };
    sheet?: import('./game/talents').CharacterSheet;
    playerName?: string;
  }) => {
    router.push('StrategicMapScene', {
      ...setup,
      onBack: () => router.replace('ModeSelect', { ...modeSelectParams }),
      onOpenCity: openCity,
      onBattle: pushBattle,
      onOpenSaves: openFreeSaveSlots,
    });
  };

  /**
   * Free Mode: the map opens first in "choose your country" mode. The player
   * taps a region, it becomes theirs, and the clock starts.
   */
  const startFree = (setup: FreeSetup) => {
    // Free Play is the only mode that builds a person: a name first, then the
    // talent/trait sheet, then the map with its mods. Story Mode figures are
    // fixed and skip both steps.
    router.push('NameScene', {
      onBack: () => router.replace('ModeSelect', { ...modeSelectParams }),
      onContinue: (founder: import('./game/names').FounderName) => {
        router.push('CharacterSheetScene', {
          onBack: () => router.back(),
          founder,
          onBegin: (sheet: import('./game/talents').CharacterSheet) =>
            beginFree(setup, sheet, founder),
        });
      },
    });
  };

  const beginFree = (
    setup: FreeSetup,
    sheet: import('./game/talents').CharacterSheet,
    founder: import('./game/names').FounderName,
  ) => {
    const playerName = formatName(founder);
    const seed = `free-${hashSeed(`${setup.year}:${setup.win.kind}:${Date.now().toString(36)}`).toString(36)}`;
    const civ = setup.civId
      ? data.civs.civs.find((c) => c.id === setup.civId) ?? null
      : null;

    if (civ) {
      // An inherited empire already holds its heartland: no seat to pick.
      openMap({
        mode: 'free',
        startDate: makeDate(setup.year, 0),
        seed,
        choosingSeat: false,
        playerCivId: civ.id,
        startResources: {
          food: civ.start.food,
          coin: civ.start.coin,
          manpower: civ.start.manpower,
          influence: resourcesFor(sheet).influence,
        },
        sheet,
        playerName,
      });
      return;
    }

    // A new people: pick an empty shore, then walk to the neighbours.
    openMap({
      mode: 'free',
      startDate: makeDate(setup.year, 0),
      seed,
      choosingSeat: true,
      founding: true,
      playerCivId: setup.playerCivId,
      sheet,
      playerName,
    });
  };

  /** Free Play load: the slot browser hands back a verified state. */
  const openFreeSlots = () => {
    router.push('SaveSlotsScene', {
      mode: 'free',
      intent: 'load',
      onBack: () => router.back(),
      onLoadFree: (state: GameState) => {
        router.back();
        openMap({
          mode: state.mode,
          startDate: state.date,
          seed: state.seed,
          resumeState: state,
        });
      },
      onNewGame: () =>
        startFree({
          year: -334,
          win: { kind: 'survive', target: 50 },
          playerCivId: 'player',
          founding: true,
          civId: null,
        }),
    });
  };

  /** Write the live map into a manual slot without leaving the game. */
  const openFreeSaveSlots = () => {
    const scene = mapScene();
    if (!scene) return;
    router.push('SaveSlotsScene', {
      mode: 'free',
      intent: 'save',
      freeState: scene.liveState,
      onBack: () => router.back(),
    });
  };

  const openStory = (character?: string, snapshot?: StorySnapshot) => {
    router.push('StoryScene', {
      character,
      snapshot,
      onExit: () => router.back(),
      onAutosave: (snap: StorySnapshot) => {
        void saveStory(0, snap);
      },
    });
  };

  const openStorySlots = () => {
    router.push('SaveSlotsScene', {
      mode: 'story',
      intent: 'load',
      onBack: () => router.back(),
      onLoadStory: (snap: StorySnapshot) => {
        restoreStorySnapshot(snap);
        router.back();
        openStory(snap.lastCharacter ?? undefined, snap);
      },
      onNewGame: () => openStory(),
    });
  };

  /**
   * Resume labels are summaries, not booleans: the menu says which realm or
   * which life the player is about to walk back into.
   */
  const refreshResumeLabels = async () => {
    const freeSlots = await listSaves('free');
    const freeFilled = freeSlots.filter((s) => s.filled);
    const freeLatest = freeFilled.find((s) => s.slot === 0) ?? freeFilled[0];
    modeSelectParams.freeSaveLabel = freeLatest
      ? `${freeLatest.playerName || 'Your realm'} · turn ${freeLatest.turn}`
      : '';

    const storySlots = (await listStorySlots()).filter((s) => s.filled);
    const storyLatest = storySlots.find((s) => s.slot === 0) ?? storySlots[0];
    modeSelectParams.storySaveLabel = storyLatest
      ? `${storyLatest.title || 'A life'} · chapter ${storyLatest.chapter}`
      : '';
  };

  const modeSelectParams = {
    onFree: startFree,
    onStory: () => openStory(),
    onLoadFree: openFreeSlots,
    onLoadStory: openStorySlots,
    freeSaveLabel: '',
    storySaveLabel: '',
    onSettings: () => {
      router.push('SettingsScene', {
        onBack: () => router.back(),
        onChanged: () => {
          // The map picks the new values up when it next opens; nothing on the
          // settings screen needs a live simulation behind it.
        },
      });
    },
    onLoadError: (message: string) => {
      console.warn('Empire Ledger save error:', message);
      alert(message);
    },
    playerCivName: 'Your Realm',
  };

  void refreshResumeLabels();

  router.replace('ModeSelect', modeSelectParams);

  const loop = new GameLoop({
    update: (dt) => router.update(dt),
    render: () => {
      viewport.beginFrame();
      router.render(0);
      // Debug HUD stays hidden in a normal session; the small corner chip or
      // the backtick key reveals it for layout work.
      hud.renderHandle(ctx);
      if (hud.visible) {
        hud.render(ctx, {
          scene: router.currentName,
          fps: loop.fps,
          dpr: viewport.metrics.deviceScale,
          viewScale: viewport.metrics.viewScale,
          fit: 'fill',
          insets: viewport.safeInsetsLogical(),
        });
      }
    },
  });

  const input = new InputManager(viewport, canvas, (ev) => router.handlePointer(ev));
  input.setTapHandler((x, y) => {
    // Every completed tap is a press somewhere; the engine decides whether it
    // is audible from the interface-ticks and effects settings.
    audio.sfx('tap');
    if (hud.toggleAt(x, y)) hud.visible = !hud.visible;
  });
  input.attach();

  const reflow = () => {
    layout.refresh();
    syncLayoutTokens();
    viewport.resize();
    // Map the CSS safe-area inset into design units so the tab tray clears the
    // gesture bar. Probe with a throwaway element reading env().
    const probe = document.createElement('div');
    probe.style.cssText =
      'position:fixed;bottom:0;height:env(safe-area-inset-bottom,0px);width:0;pointer-events:none;';
    document.body.appendChild(probe);
    const insetPx = probe.getBoundingClientRect().height;
    probe.remove();
    setBottomSafe(Math.round(insetPx * (LOGICAL_WIDTH / Math.max(1, window.innerWidth))));
    router.reflow();
  };
  window.addEventListener('resize', reflow);
  window.addEventListener('orientationchange', () => setTimeout(reflow, 60));
  // Entering/leaving fullscreen and the URL bar sliding away both change the
  // real viewport height; visualViewport reports those more reliably.
  window.visualViewport?.addEventListener('resize', reflow);
  layout.onChange(reflow);
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' || e.key === 'Backspace') {
      if (router.handleBack()) e.preventDefault();
    }
    if (e.key === '`') hud.visible = !hud.visible;
  });

  // Capacitor hardware back button, if running in the Android shell.
  const cap = (window as unknown as { Capacitor?: { isNative?: boolean } }).Capacitor;
  if (cap?.isNative) {
    document.addEventListener('backbutton', (e) => {
      if (router.handleBack()) e.preventDefault();
    });
  }

  loop.start();

  // Keep the resume slot in sync when returning to Mode Select.
  router.listeners.push((change) => {
    if (change.to === 'ModeSelect') void refreshResumeLabels();
  });

  // Music follows the screen: menu, campaign or map.
  installAudio(() => router.currentName);
  router.listeners.push((change) => audio.setScene(change.to));
  // The opening screen is pushed through a fade, so it may not exist yet when
  // the listeners are attached. Sync once it has settled.
  setTimeout(() => audio.setScene(router.currentName), 260);
  router.listeners.push((change) => {
    if (change.to === 'ModeSelect') setTimeout(() => audio.setScene(router.currentName), 60);
  });

  // Dev-only QA handle (stripped from production builds).
  if (import.meta.env.DEV) {
    (window as unknown as { __EMPIRE__: unknown }).__EMPIRE__ = {
      router,
      data,
      viewport,
      canvas,
      loop,
      openCity,
      openMap,
      mapScene,
      openStory,
      storyScene: () => router.currentScene as unknown as StoryScene | null,
      audio,
    };
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot, { once: true });
} else {
  boot();
}
