/** Application shell: boot, data validation, viewport, loop, router, HUD. */

import './styles.css';

import { GameLoop } from './core/loop';
import { Viewport } from './core/viewport';
import { SceneRouter, type SceneFactory, type SceneHost } from './core/router';
import { InputManager } from './core/input';
import { LOGICAL_HEIGHT, LOGICAL_WIDTH } from './core/theme';
import { DebugHud } from './ui/hud';
import { BootScreen } from './scenes/BootScreen';
import { ModeSelect } from './scenes/ModeSelect';
import { StrategicMapScene } from './scenes/StrategicMapScene';
import { CityScene } from './scenes/CityScene';
import { makeDate } from './core/histDate';
import { loadData, renderErrorCard } from './data/loader';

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

  const host: SceneHost = {
    width: LOGICAL_WIDTH,
    height: LOGICAL_HEIGHT,
    now: () => performance.now(),
  };

  let router: SceneRouter;
  const factories = new Map<string, SceneFactory>([
    ['BootScreen', () => new BootScreen(host, data)],
    ['ModeSelect', () => new ModeSelect(host, data)],
    ['StrategicMapScene', () => new StrategicMapScene(host, data)],
    ['CityScene', () => new CityScene(host, data)],
  ]);
  router = new SceneRouter(ctx, factories);

  const openFreeMap = () => {
    const seed = `free-${Date.now().toString(36)}`;
    router.push('StrategicMapScene', {
      mode: 'free',
      startDate: makeDate(-336, 0),
      seed,
      onBack: () => router.back(),
      onOpenCity: (cityId: string) => {
        const mapScene = router.currentScene as unknown as {
          state: import('./game/state').GameState;
          adoptState(s: import('./game/state').GameState): void;
        };
        router.push('CityScene', {
          cityId,
          state: mapScene.state,
          onStateChange: (s: import('./game/state').GameState) => mapScene.adoptState(s),
          onBack: (s: import('./game/state').GameState) => {
            mapScene.adoptState(s);
            router.back();
          },
        });
      },
    });
  };

  router.push('BootScreen', {
    onDone: () => {
      router.replace('ModeSelect', { onFree: () => openFreeMap() });
    },
  });

  const loop = new GameLoop({
    update: (dt) => router.update(dt),
    render: () => {
      viewport.beginFrame();
      router.render(0);
      hud.render(ctx, {
        scene: router.currentName,
        fps: loop.fps,
        dpr: viewport.metrics.deviceScale,
        viewScale: viewport.metrics.viewScale,
        fit: viewport.metrics.fit,
        insets: viewport.safeInsetsLogical(),
      });
    },
  });

  const input = new InputManager(viewport, canvas, (ev) => router.handlePointer(ev));
  input.setTapHandler((x, y) => {
    if (hud.toggleAt(x, y)) hud.visible = !hud.visible;
  });
  input.attach();

  window.addEventListener('resize', () => viewport.resize());
  window.addEventListener('orientationchange', () => viewport.resize());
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

  // Dev-only QA handle (stripped from production builds).
  if (import.meta.env.DEV) {
    (window as unknown as { __EMPIRE__: unknown }).__EMPIRE__ = {
      router,
      data,
      viewport,
      canvas,
      loop,
      openCity: (cityId: string) =>
        router.push('CityScene', {
          cityId,
          state: (router.currentScene as unknown as { state: import('./game/state').GameState }).state,
          onStateChange: () => {},
          onBack: () => router.back(),
        }),
    };
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot, { once: true });
} else {
  boot();
}
