/**
 * StrategicMapScene — real geography, camera gestures, region inspection,
 * founding, armies, battles, diplomacy, and a real-time clock.
 *
 * The map is not turn-based any more. A fixed-size season elapses on a wall
 * clock, the date at the top advances by itself, and the player controls time
 * the way they control a recording: pause, play, 2×. Armies and the AI resolve
 * on each season boundary, so nothing about the simulation changed — only who
 * decides when a season ends.
 */

import type { Scene, SceneHost } from '../core/router';
import { COLORS, FONTS, LOGICAL_HEIGHT, LOGICAL_WIDTH, TOP_SAFE_PX } from '../core/theme';
import { drawText, fillRoundRect, wrapText } from '../ui/draw';
import { endingFor, type FreeEnding } from '../game/talents';
import { loadSettings, type SettingsValues } from '../game/settings';
import { audio } from '../audio/engine';
import { DebugHud } from '../ui/hud';
import { RegionSheet } from '../ui/regionSheet';
import {
  CLOCK_SPEEDS,
  drawMapHud,
  hudHit,
  mapHudLayout,
  type ClockSpeed,
  type ClockView,
  type MapHudLayout,
  type MapTab,
} from '../ui/mapHud';
import { PauseMenu, type PauseMenuSettings } from '../ui/pauseMenu';
import { ArmyPanel } from '../ui/armyPanel';
import { WorldModel } from '../world/worldModel';
import { Camera } from '../world/camera';
import { hitTestRegions } from '../world/projection';
import { MapGestures } from '../world/gestures';
import { drawMap, hitTestPins, hitTestStacks } from '../world/mapRenderer';
import {
  advanceTurn,
  claimSeat,
  foundCapital,
  createGame,
  declareWar,
  foundCity,
  makePeace,
  mergeStacks,
  moveStack,
  ownerColor,
  ownerName,
  raiseUnits,
  recomputeIncome,
  relationOf,
  splitStack,
  startResearch,
  winProgress,
  type RulesData,
} from '../game/rules';
import { resolveBattle, type WarDetail } from '../game/war';
import { runAiTurn, offeredPeaces } from '../game/ai';
import { saveGame } from '../game/save';
import { historicalMap } from '../game/history';
import type { GameMode, GameState } from '../game/state';
import type { GameData } from '../data/schemas';
import type { HistDate } from '../core/histDate';

/** Map band, recomputed from the HUD layout on every resize. */
let MAP_TOP = 260;
let MAP_BOTTOM = LOGICAL_HEIGHT - 190;

/** Real seconds per season at 1×. Slow enough to read, fast enough to progress. */
export const SEASON_SECONDS = 9;

export interface StrategicParams {
  mode: GameMode;
  startDate: HistDate;
  seed: string;
  /** Full data bundle; the router passes it in from main.ts. */
  data?: GameData;
  /** Continue an existing save instead of creating a new game. */
  resumeState?: GameState;
  /** The player's chosen homeland; claimed at start. */
  startedRegionId?: string;
  /** Open on the map and ask the player to tap their starting country. */
  choosingSeat?: boolean;
  /** Founding mode: start with nothing and travel to recruit a people. */
  founding?: boolean;
  /** An inherited people, whose era strength becomes the opening stock. */
  playerCivId?: string;
  /** The Free Play founder's full name; overrides the inherited people's name. */
  playerName?: string;
  startResources?: { food: number; coin: number; manpower: number; influence: number };
  /** Opens the slot browser so a manual save picks its own slot. */
  onOpenSaves?: () => void;
  sheet?: import('../game/talents').CharacterSheet;
  onBack(): void;
  onOpenCity(cityId: string, tab?: 'build' | 'people' | 'army' | 'craft' | 'research' | 'city'): void;
  /** Pushes the battle report screen so a resolved fight can be read. */
  onBattle?(detail: WarDetail): void;
}

export class StrategicMapScene implements Scene {
  readonly name = 'StrategicMapScene';
  private data: GameData;
  private rules: RulesData;
  private model: WorldModel;
  private camera: Camera;
  private gestures: MapGestures;
  private sheet = new RegionSheet();
  private army = new ArmyPanel();
  private menu = new PauseMenu();
  private state: GameState;

  /** Read-only view for the save browser; the map keeps ownership. */
  get liveState(): GameState {
    return this.state;
  }
  private params: StrategicParams;
  private touched = false;
  private pressed: string | null = null;
  private layout: MapHudLayout;
  private toast = '';
  private toastTimer = 0;
  private needsIncomeRefresh = false;
  private orderingStack: string | null = null;
  private saveTimer = 0;
  private saveStatus = '';
  private victoryChimed = false;

  // --- clock
  private playing = true;
  private speed: ClockSpeed = 1;
  private seasonElapsed = 0;
  private settings: PauseMenuSettings = { labels: true, hints: true };
  /** Mirror of the global settings that change how the map behaves. */
  private autoFrame = true;
  private cityPins = true;

  /** Applies the forty-option sheet to the live map without a reload. */
  applySettings(values: SettingsValues): void {
    this.settings = {
      labels: values.mapLabels !== false,
      hints: values.hints !== false,
    };
    this.autoFrame = values.autoFrame !== false;
    this.cityPins = values.cityPins !== false;
  }

  private activeTab: MapTab | null = 'army';
  private choosingSeat = false;
  private founding = false;

  private log: string[] = [];
  private readonly aiData;
  private readonly battleData;

  /** Adopt a state produced elsewhere (city scene edits) and refresh the HUD. */
  adoptState(next: GameState): void {
    this.state = recomputeIncome(next, this.rules);
    this.sheet.updateState(this.state);
    this.army.updateState(this.state);
    this.needsIncomeRefresh = false;
  }

  /** Read-only access for the shell when entering the city scene. */
  get currentState(): GameState {
    return this.state;
  }

  constructor(_host: SceneHost, data: GameData) {
    this.data = data;
    this.rules = {
      world: data.world,
      places: data.places,
      civs: data.civs,
      units: data.units,
      research: data.research,
      eras: data.eras,
      buildings: data.buildings,
      adjacency: data.adjacency,
      materials: data.materials,
      historical_borders: data.historical_borders,
    };
    this.aiData = {
      world: data.world,
      units: data.units,
      research: data.research,
      civs: data.civs,
      adjacency: data.adjacency.adjacency,
      borders: data.historical_borders,
    };
    this.battleData = {
      world: data.world,
      units: data.units,
      research: data.research,
      civs: data.civs.civs,
    };
    this.model = new WorldModel(data.world, data.places);
    this.camera = new Camera(LOGICAL_WIDTH, MAP_BOTTOM - MAP_TOP, this.model.width, this.model.height);
    this.layout = mapHudLayout();
    this.state = createGame(this.rules, {
      seed: 'temp',
      startDate: { year: -336, season: 0 },
    });
    this.params = {
      mode: 'free',
      startDate: { year: -336, season: 0 },
      seed: 'temp',
      onBack: () => {},
      onOpenCity: () => {},
    };
    this.gestures = new MapGestures(this.camera, {
      onTap: (x, y) => this.handleTap(x, y),
      onPointerDown: (x, y) => this.handleDown(x, y),
    });
    this.army.onMoveRequest = (stackId) => this.beginMove(stackId);
  }

  enter(params?: unknown): void {
    if (!params) return;
    this.params = params as StrategicParams;
    this.state =
      this.params.resumeState ??
      createGame(this.rules, {
        seed: this.params.seed,
        mode: this.params.mode,
        startDate: this.params.startDate,
        startedRegionId: this.params.startedRegionId,
        playerCivId: this.params.playerCivId,
        founding: this.params.founding,
        startResources: this.params.startResources,
        sheet: this.params.sheet,
        playerName:
          this.params.playerName ??
          (this.params.playerCivId
            ? this.data.civs.civs.find((c) => c.id === this.params.playerCivId)?.name
            : undefined),
      });
    this.camera.reset();
    this.camera.centerY = this.model.height * 0.42;
    this.camera.clamp();
    this.sheet.hide();
    this.army.hide();
    this.menu.hide();
    this.touched = false;
    this.toast = '';
    this.log = [];
    this.orderingStack = null;
    this.relayout();
    this.applySettings(loadSettings());
    this.frameStart();
    this.choosingSeat = this.params.choosingSeat === true;
    this.founding = this.params.founding === true;
    // While choosing a seat the clock is frozen; the world should not move
    // under the player's finger before they own anything.
    this.playing = !this.choosingSeat;
    this.speed = 1;
    this.seasonElapsed = 0;
  }

  /**
   * Opening framing. Contain-at-zoom-1 leaves the world as a small strip in
   * the middle of a tall phone band, which reads as a squashed map even with a
   * correct projection. Start on the largest region the player owns, at the
   * zoom where the band is mostly water and land rather than empty navy.
   */
  private frameStart(): void {
    if (!this.autoFrame) return;
    const owned = Object.entries(this.state.regions).filter(
      ([, r]) => r.owner === this.state.player.civId,
    );
    if (owned.length === 0) return;
    const region = owned
      .map(([id]) => this.model.region(id))
      .filter((r): r is NonNullable<typeof r> => Boolean(r))
      .sort((a, b) => b.weight - a.weight)[0];
    if (!region) return;
    const band = Math.max(200, MAP_BOTTOM - MAP_TOP);
    const cover = band / Math.max(1, this.model.height * this.camera.scale);
    this.camera.zoom = Math.max(1.6, Math.min(2.8, cover));
    this.camera.centerX = region.label.x;
    this.camera.centerY = region.label.y;
    this.camera.clamp();
  }

  /** Recompute the map band from the HUD, then refit the camera to it. */
  private relayout(): void {
    this.layout = mapHudLayout();
    MAP_TOP = this.layout.mapTop;
    MAP_BOTTOM = this.layout.mapBottom;
    this.camera.resize(LOGICAL_WIDTH, Math.max(200, MAP_BOTTOM - MAP_TOP));
    this.camera.clamp();
  }

  exit(): void {}

  update(dtMs: number): void {
    this.sheet.update(dtMs);
    this.army.update(dtMs);
    this.menu.update(dtMs);
    if (this.toastTimer > 0) {
      this.toastTimer -= dtMs;
      if (this.toastTimer <= 0) this.toast = '';
    }
    if (this.needsIncomeRefresh) {
      this.state = recomputeIncome(this.state, this.rules);
      this.needsIncomeRefresh = false;
    }
    this.tickClock(dtMs);
    // Debounced autosave: every season and every city edit lands here.
    if (this.saveTimer > 0) {
      this.saveTimer -= dtMs;
      if (this.saveTimer <= 0) void this.persist();
    }
  }

  /**
   * The real-time clock. A modal, a pending move order, or victory stops the
   * map from advancing: time only passes while the player is playing.
   */
  private tickClock(dtMs: number): void {
    if (!this.playing) return;
    if (this.menu.isOpen || this.army.isOpen) return;
    if (this.state.winAchievedTurn !== null) return;

    this.seasonElapsed += (dtMs / 1000) * this.speed;
    let guard = 0;
    while (this.seasonElapsed >= SEASON_SECONDS && guard < 4) {
      this.seasonElapsed -= SEASON_SECONDS;
      this.endSeason();
      guard++;
    }
    if (guard >= 4) this.seasonElapsed = 0;
  }

  private clockView(): ClockView {
    return {
      playing: this.playing,
      speed: this.speed,
      progress: Math.max(0, Math.min(1, this.seasonElapsed / SEASON_SECONDS)),
    };
  }

  private requestSave(): void {
    this.saveTimer = 1200;
  }

  private async persist(): Promise<void> {
    try {
      await saveGame(this.state, this.state.mode);
      this.saveStatus = 'Saved';
    } catch {
      this.saveStatus = 'Save failed';
    }
  }

  private showToast(text: string): void {
    this.toast = text;
    this.toastTimer = 2400;
  }

  private civName(civId: string): string {
    return ownerName(this.state, this.rules, civId);
  }

  private civColor(civId: string): string {
    return ownerColor(this.state, this.rules, civId);
  }

  // --------------------------------------------------------------- pointer

  private toMapY(y: number): number {
    return y - MAP_TOP;
  }

  /** Gesture callbacks arrive in map-local coordinates (y already rebased). */
  private handleDown(_x: number, y: number): void {
    if (y < 0 || y > MAP_BOTTOM - MAP_TOP) return;
    this.touched = true;
  }

  private handleTap(x: number, y: number): void {
    if (this.menu.isOpen) return;
    if (this.army.isOpen) return;
    // Gestures rebase y already, so this is map-local, not screen space.
    if (y < 0 || y > MAP_BOTTOM - MAP_TOP) return;
    if (this.sheet.isOpen && this.sheet.rect.y - MAP_TOP <= y) return;

    const localY = y;

    // A stack tap while a move order is pending resolves the destination.
    if (this.orderingStack) return;

    const stackId = hitTestStacks(this.model, this.camera, this.state, x, localY);
    if (stackId) {
      const stack = this.state.stacks.find((s) => s.id === stackId);
      if (stack?.owner === this.state.player.civId) {
        audio.sfx('select');
        this.openArmy(stack.regionId, stackId);
        return;
      }
    }

    const pinId = hitTestPins(this.model, this.camera, this.state, x, localY);
    if (pinId) {
      this.params.onOpenCity(pinId);
      return;
    }
    const world = this.camera.screenToWorld(x, localY);
    const hitRegion = hitTestRegions(this.model.regions, world.x, world.y);
    if (!hitRegion) {
      this.sheet.hide();
      return;
    }

    // Founding mode, band at home: a tap on a bordering region sends it out.
    if (this.founding && !this.choosingSeat) {
      const j = this.state.journey;
      if (j && !j.toRegionId && this.beginJourney(hitRegion.id)) return;
    }

    // Seat selection: the first tap on unclaimed land becomes your country.
    if (this.choosingSeat) {
      const claimed = claimSeat(this.state, hitRegion.id);
      if (!claimed.ok) {
        this.showToast(claimed.reason ?? 'Choose another region');
        return;
      }
      this.state = recomputeIncome(claimed.state, this.rules);
      this.choosingSeat = false;
      this.playing = true;
      this.seasonElapsed = 0;
      // The player's own country is now the subject: fill the band with it
      // and its neighbours, which also puts its cities on the map.
      this.frameStart();
      this.requestSave();
      if (this.founding) {
        // Nothing is built yet: the band must walk to a neighbouring people
        // and bring recruits home before a city can exist.
        this.showToast(`${hitRegion.name} is yours — send your band to a neighbour`);
        return;
      }
      const found = foundCapital(this.state, this.rules, hitRegion.id);
      if (found.ok) this.state = found.state;
      this.showToast(`${hitRegion.name} is yours — found your first city`);
      return;
    }

    // A pending move turns any region tap into a march order.
    if (this.orderingStack) {
      this.orderMove(hitRegion.id);
      return;
    }

    audio.sfx('select');
    this.sheet.show(hitRegion, this.state, {
      onFound: (id) => this.found(id),
      onClose: () => this.sheet.hide(),
      onOpenArmy: (regionId) => this.openArmy(regionId, null),
      onResearch: () => {
        const city = this.playerCapital();
        if (city) this.params.onOpenCity(city);
      },
    });
  }

  onPointer(ev: { type: string; id: number; x: number; y: number }): void {
    // The pause menu owns every pointer while it is open.
    if (this.menu.isOpen) {
      if (ev.type === 'down' || ev.type === 'up') {
        this.menu.handlePointer(ev.type, ev.x, ev.y, this.state);
      }
      return;
    }
    if (this.army.isOpen) {
      if (ev.type === 'down' || ev.type === 'up') {
        if (this.army.handlePointer(ev.type, ev.x, ev.y)) return;
      }
    }
    if (this.sheet.isOpen) {
      if (ev.type === 'down' || ev.type === 'up') {
        if (this.sheet.handlePointer(ev.type, ev.x, ev.y)) return;
      }
    }

    const hud = hudHit(this.layout, ev.x, ev.y);
    if (ev.type === 'down') {
      if (hud) {
        this.pressed = hud;
        return;
      }
      if (ev.y >= MAP_TOP && ev.y <= MAP_BOTTOM) this.gestures.down(ev.id, ev.x, this.toMapY(ev.y));
      return;
    }
    if (ev.type === 'move') {
      this.gestures.move(ev.id, ev.x, this.toMapY(ev.y));
      return;
    }
    if (ev.type === 'up') {
      this.gestures.up(ev.id, ev.x, this.toMapY(ev.y));
      const pressed = this.pressed;
      this.pressed = null;
      if (pressed && hud === pressed) {
        if (pressed === 'menu') this.openMenu();
        else if (pressed === 'play') this.togglePlay();
        else if (pressed.startsWith('tab:')) this.selectTab(pressed.slice(4) as MapTab);
        else if (pressed === 'speed1') this.setSpeed(1);
        else if (pressed === 'speed2') this.setSpeed(2);
      }
      return;
    }
    this.gestures.cancel(ev.id);
  }

  // ---------------------------------------------------------------- clock

  private togglePlay(): void {
    this.playing = !this.playing;
  }

  private setSpeed(speed: ClockSpeed): void {
    this.speed = CLOCK_SPEEDS.includes(speed) ? speed : 1;
    // Choosing a speed is also an intent to play.
    this.playing = true;
  }

  /**
   * Bottom tabs. Each one opens the thing it names, without covering the map
   * for longer than the sheet itself: Army and City open their panels, Research
   * and People go to the capital where those live.
   */
  private selectTab(tab: MapTab): void {
    this.activeTab = tab;
    const capital = this.playerCapital();
    if (tab === 'army') {
      const region = this.playerHome();
      if (region) this.openArmy(region, null);
      else this.showToast('Found a city to raise an army');
      return;
    }
    if (tab === 'city' || tab === 'research' || tab === 'people') {
      if (capital) {
        const cityTab = tab === 'city' ? 'build' : tab;
        this.params.onOpenCity(capital, cityTab);
        return;
      }
      this.showToast('Found a city first');
    }
  }

  /**
   * Founding mode: walk the band to a bordering region. It takes two seasons
   * of real time and one unit of supplies; the recruits it brings back are what
   * lets a new people exist at all.
   */
  private beginJourney(toRegionId: string): boolean {
    const j = this.state.journey;
    if (!j || j.toRegionId) return false;
    const home = this.playerHome();
    if (!home) return false;
    if (toRegionId === home) return false;
    const neighbours = this.data.adjacency.adjacency[home] ?? [];
    if (!neighbours.includes(toRegionId)) {
      this.showToast('Only a bordering region is within reach');
      return false;
    }
    if (j.supplies <= 0) {
      this.showToast('No supplies left — settle where you stand');
      return false;
    }
    this.state = { ...this.state, journey: { ...j, toRegionId, seasonsLeft: 2 } };
    this.playing = true;
    this.showToast('On the road — two seasons, food counting down');
    this.requestSave();
    return true;
  }

  /** Advance the band one season; on arrival, recruit the neighbours. */
  private tickJourney(): void {
    const j = this.state.journey;
    if (!j || !j.toRegionId) return;
    const left = j.seasonsLeft - 1;
    if (left > 0) {
      this.state = { ...this.state, journey: { ...j, seasonsLeft: left } };
      return;
    }
    const target = this.state.regions[j.toRegionId];
    const claimed = claimSeat(this.state, j.toRegionId);
    let next = claimed.ok ? claimed.state : this.state;
    next = {
      ...next,
      // The recruits arrive with their own stores.
      resources: {
        ...next.resources,
        manpower: next.resources.manpower + 25,
        food: next.resources.food + 30,
        coin: next.resources.coin + 15,
      },
      journey: { toRegionId: '', seasonsLeft: 0, supplies: j.supplies - 1 },
    };
    if (!Object.values(next.cities).some((c) => c.owner === next.player.civId)) {
      const found = foundCapital(next, this.rules, j.toRegionId, { free: true });
      if (found.ok) next = found.state;
    }
    this.state = recomputeIncome(next, this.rules);
    this.sheet.updateState(this.state);
    this.army.updateState(this.state);
    this.showToast(`Recruits from ${target?.owner ? 'the road' : 'the land'} join you at ${j.toRegionId}`);
    this.requestSave();
  }

  /** The player's current seat: the region holding their capital, else any held. */
  private playerHome(): string | null {
    const city = Object.values(this.state.cities).find((c) => c.owner === this.state.player.civId);
    if (city) return city.regionId;
    const held = Object.entries(this.state.regions).find(([, r]) => r.owner === this.state.player.civId);
    return held?.[0] ?? null;
  }

  private openMenu(): void {
    this.playing = false;
    this.menu.show(this.state, {
      onSave: () => {
        // Slot choice belongs to the player: open the browser rather than
        // silently overwriting the autosave.
        this.menu.hide();
        this.params.onOpenSaves?.();
      },
      onQuit: () => {
        this.requestSave();
        this.params.onBack();
      },
      onClose: () => {
        this.playing = true;
      },
      onToggleSetting: (key, value) => {
        this.settings = { ...this.settings, [key]: value };
      },
    }, this.settings);
  }

  // ---------------------------------------------------------------- actions

  private found(regionId: string): void {
    const result = foundCity(this.state, this.rules, regionId);
    if (!result.ok) {
      this.showToast(result.reason ?? 'Cannot found here');
      return;
    }
    const name = result.state.cities[result.state.regions[regionId]?.cityId ?? '']?.name ?? 'city';
    this.state = result.state;
    this.needsIncomeRefresh = true;
    this.requestSave();
    this.showToast(`${name} founded`);
  }

  private openArmy(regionId: string, stackId: string | null): void {
    this.army.show(regionId, this.state, this.rules, {
      onRaise: (rid, unitId, count) => this.raise(rid, unitId, count),
      onMove: (sid) => this.beginMove(sid),
      onSplit: (sid) => this.split(sid),
      onMerge: (aId, bId) => this.merge(aId, bId),
      onDeclareWar: (civId) => this.war(civId),
      onMakePeace: (civId) => this.peace(civId),
      onClose: () => this.army.hide(),
    }, stackId);
  }

  private raise(regionId: string, unitId: string, count: number): void {
    const result = raiseUnits(this.state, this.rules, regionId, unitId, count);
    if (!result.ok) {
      this.showToast(result.reason ?? 'Cannot raise troops');
      return;
    }
    this.state = result.state;
    this.army.updateState(this.state);
    this.needsIncomeRefresh = true;
    this.requestSave();
  }

  private beginMove(stackId: string): void {
    this.orderingStack = stackId;
    this.army.hide();
    this.sheet.hide();
    this.showToast('Tap an adjacent region to march there');
  }

  private orderMove(toRegionId: string): void {
    const stackId = this.orderingStack;
    this.orderingStack = null;
    if (!stackId) return;

    const res = moveStack(this.state, this.data.adjacency.adjacency, stackId, toRegionId);
    if (!res.ok) {
      this.showToast(res.reason ?? 'Cannot move there');
      return;
    }
    this.state = res.state;
    this.requestSave();

    if (res.battle) {
      this.fight(res.battle.attackerId, res.battle.defenderId);
      return;
    }
    this.showToast(`Marched to ${this.regionLabel(toRegionId)}`);
  }

  private fight(attackerId: string, defenderId: string): void {
    const result = resolveBattle(this.state, this.battleData, {
      attackerId,
      defenderId,
      rng: this.state.rng,
    });
    this.state = recomputeIncome({ ...result.state, rng: result.rng }, this.rules);
    this.log.push(...result.events);
    this.requestSave();
    if (this.params.onBattle) {
      this.params.onBattle(result.detail);
    } else {
      this.showToast(result.detail.summary);
    }
  }

  private split(stackId: string): void {
    const stack = this.state.stacks.find((s) => s.id === stackId);
    if (!stack) return;
    const first = Object.entries(stack.units).find(([, n]) => n > 1);
    if (!first) {
      this.showToast('Nothing to split off');
      return;
    }
    const result = splitStack(this.state, this.rules, stackId, { [first[0]]: 1 });
    if (!result.ok) {
      this.showToast(result.reason ?? 'Cannot split');
      return;
    }
    this.state = result.state;
    this.army.updateState(this.state);
    this.requestSave();
  }

  private merge(aId: string, bId: string): void {
    const result = mergeStacks(this.state, this.rules, aId, bId);
    if (!result.ok) {
      this.showToast(result.reason ?? 'Cannot merge');
      return;
    }
    this.state = result.state;
    this.army.updateState(this.state);
    this.requestSave();
  }

  private war(civId: string): void {
    this.state = declareWar(this.state, civId);
    this.army.updateState(this.state);
    this.requestSave();
    this.showToast(`War declared on ${this.civName(civId)}`);
  }

  private peace(civId: string): void {
    this.state = makePeace(this.state, civId);
    this.army.updateState(this.state);
    this.requestSave();
    this.showToast(`Peace with ${this.civName(civId)}`);
  }

  private playerCapital(): string | null {
    const city = Object.values(this.state.cities).find((c) => c.owner === this.state.player.civId);
    return city?.id ?? null;
  }

  private regionLabel(regionId: string): string {
    return this.data.world.regions.find((r) => r.id === regionId)?.name ?? regionId;
  }

  /** One season: the AI acts, then the economy ticks, then time moves on. */
  private endSeason(): void {
    if (this.state.winAchievedTurn !== null) {
      this.playing = false;
      return;
    }

    // AI acts first, then the economy ticks, so the player sees the result.
    const ai = runAiTurn(this.state, this.aiData);
    this.state = ai.state;
    if (ai.events.length) this.log.push(...ai.events);

    this.state = advanceTurn(this.state, this.rules);
    if (this.state.journey) this.tickJourney();
    this.sheet.updateState(this.state);
    this.army.updateState(this.state);
    this.requestSave();

    if (this.state.winAchievedTurn !== null) {
      const p = winProgress(this.state);
      this.playing = false;
      const ending = this.freeEnding();
      this.showToast(ending ? `VICTORY — ${ending.title}` : `VICTORY — ${p.label}`);
      if (!this.victoryChimed) {
        this.victoryChimed = true;
        audio.sfx('victory');
      }
      return;
    }

    // Only narrate the notable: peace offers and new wars. Quiet seasons just
    // tick the date, which is the point of a clock.
    const peaces = offeredPeaces(this.state, this.aiData);
    const firstPeace = peaces[0];
    if (firstPeace) {
      this.showToast(`${this.civName(firstPeace)} offers peace — open the army panel`);
    }
  }

  // ---------------------------------------------------------------- render

  render(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = COLORS.backdrop;
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    ctx.save();
    ctx.translate(0, MAP_TOP);
    ctx.beginPath();
    ctx.rect(0, 0, LOGICAL_WIDTH, MAP_BOTTOM - MAP_TOP);
    ctx.clip();
    drawMap(ctx, this.model, this.camera, this.state, {
      selectedRegionId: this.sheet.isOpen ? this.cityRegion() : null,
      showLabels: this.settings.labels,
      showCityPins: this.cityPins,
      civs: this.data.civs,
      borders: this.data.historical_borders,
      ownerColor: (civId) => this.civColor(civId),
    });
    ctx.restore();

    // Soft vignette so the HUD reads over the map.
    const vg = ctx.createLinearGradient(0, MAP_TOP, 0, MAP_TOP + 120);
    vg.addColorStop(0, 'rgba(8,7,10,0.5)');
    vg.addColorStop(1, 'rgba(8,7,10,0)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, MAP_TOP, LOGICAL_WIDTH, 120);

    this.sheet.render(ctx);
    this.army.render(ctx);

    const owned = Object.values(this.state.regions).filter(
      (r) => r.owner === this.state.player.civId,
    ).length;
    drawMapHud(
      ctx,
      this.state,
      this.pressed,
      owned,
      this.clockView(),
      this.eraLabel(),
      this.activeTab,
    );

    this.renderObjective(ctx);
    if (this.state.winAchievedTurn !== null) this.renderVictoryEnding(ctx);
    drawZoomBadge(ctx, this.camera);

    if (this.choosingSeat) this.renderSeatPrompt(ctx);
    else if (this.founding) this.renderJourneyPrompt(ctx);
    if (this.orderingStack) this.renderOrderHint(ctx);
    if (this.toast) drawToast(ctx, this.toast);
    else if (this.saveStatus) {
      drawText(ctx, this.saveStatus.toUpperCase(), LOGICAL_WIDTH - 44, MAP_BOTTOM + 30, {
        font: FONTS.mono(16, 600),
        color: 'rgba(160,141,120,0.55)',
        align: 'right',
        letterSpacing: 2,
      });
    }
    if (!this.sheet.isOpen && !this.army.isOpen && !this.touched && this.settings.hints) {
      drawHint(ctx);
    }

    this.menu.render(ctx, this.state);

    void DebugHud;
    void fillRoundRect;
    void relationOf;
    void startResearch;
    void TOP_SAFE_PX;
    void this.regionLabel;
  }

  /** Snapshot label for the current start year, e.g. "Alexander invades Asia". */
  private eraLabel(): string {
    const map = historicalMap(
      this.data.historical_borders,
      this.state.date.year,
      this.data.world.regions.map((r) => r.id),
    );
    return map.snapshot.label;
  }

  /** The Free Play ending earned by this sheet and realm, if this is Free Play. */
  private freeEnding(): FreeEnding | null {
    if (!this.state.sheet) return null;
    const regions = Object.values(this.state.regions).filter(
      (r) => r.owner === this.state.player.civId,
    ).length;
    const population = Object.values(this.state.cities)
      .filter((c) => c.owner === this.state.player.civId)
      .reduce((sum, c) => sum + c.population, 0);
    return endingFor(this.state.sheet, {
      winLabel: winProgress(this.state).label,
      coin: this.state.resources.coin,
      regions,
      population,
      turns: this.state.turn,
    });
  }

  /**
   * Victory plaque. In Free Play the life you built on the character sheet is
   * the headline, not the score: Philosopher King, The Iron Crown, and so on.
   */
  private renderVictoryEnding(ctx: CanvasRenderingContext2D): void {
    const ending = this.freeEnding();
    if (!ending) return;
    const r = { x: 26, y: MAP_TOP + 20, w: LOGICAL_WIDTH - 52, h: 186 };
    fillRoundRect(ctx, r, 20, 'rgba(12,18,36,0.97)');
    ctx.save();
    ctx.shadowColor = 'rgba(212,175,55,0.28)';
    ctx.shadowBlur = 26;
    ctx.strokeStyle = 'rgba(212,175,55,0.75)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(r.x, r.y, r.w, r.h, 20);
    ctx.stroke();
    ctx.restore();
    const who = this.state.player.name ? `${this.state.player.name.toUpperCase()} · ` : '';
    drawText(ctx, `${who}YOUR LIFE ENDS AS · ${ending.kind.toUpperCase()}`, r.x + 24, r.y + 28, {
      font: FONTS.body(13, 700),
      color: 'rgba(143,160,190,0.9)',
      letterSpacing: 1.8,
      maxWidth: r.w - 48,
    });
    drawText(ctx, ending.title, r.x + 24, r.y + 70, {
      font: FONTS.display(36, 700),
      color: COLORS.goldBright,
      maxWidth: r.w - 48,
    });
    const lines = wrapText(ctx, ending.text, r.w - 48, FONTS.body(17, 400)).slice(0, 3);
    lines.forEach((line, i) => {
      drawText(ctx, line, r.x + 24, r.y + 100 + i * 22, {
        font: FONTS.body(17, 400),
        color: 'rgba(214,205,188,0.88)',
      });
    });
  }

  private renderObjective(ctx: CanvasRenderingContext2D): void {
    const p = winProgress(this.state);
    const y = LOGICAL_HEIGHT - 340;
    const w = LOGICAL_WIDTH - 48;
    fillRoundRect(ctx, { x: 24, y, w, h: 66 }, 14, 'rgba(16,12,9,0.9)');
    ctx.strokeStyle = COLORS.hairline;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(24, y, w, 66, 14);
    ctx.stroke();

    const label = this.state.winAchievedTurn !== null ? `VICTORY · ${p.label}` : p.label.toUpperCase();
    drawText(ctx, label, 48, y + 30, {
      font: FONTS.mono(18, 600),
      color: this.state.winAchievedTurn !== null ? COLORS.goldBright : COLORS.textMuted,
      letterSpacing: 2,
      maxWidth: w - 160,
    });
    if (p.target > 0) {
      const frac = Math.max(0, Math.min(1, p.current / p.target));
      drawText(ctx, `${p.current} / ${p.target}`, LOGICAL_WIDTH - 48, y + 30, {
        font: FONTS.mono(18, 600),
        color: COLORS.text,
        align: 'right',
      });
      fillRoundRect(ctx, { x: 48, y: y + 44, w: w - 48, h: 8 }, 4, COLORS.panelRaised);
      fillRoundRect(ctx, { x: 48, y: y + 44, w: (w - 48) * frac, h: 8 }, 4, COLORS.gold);
    }
  }

  /** Founding-mode banner: supplies, or the road ahead. */
  private renderJourneyPrompt(ctx: CanvasRenderingContext2D): void {
    const j = this.state.journey;
    if (!j) return;
    const y = MAP_TOP + 24;
    const r = { x: 32, y, w: LOGICAL_WIDTH - 64, h: 118 };
    fillRoundRect(ctx, r, 18, 'rgba(14,11,8,0.96)');
    ctx.strokeStyle = j.toRegionId ? COLORS.gold : 'rgba(217,164,65,0.45)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.roundRect(r.x, r.y, r.w, r.h, 18);
    ctx.stroke();
    if (j.toRegionId) {
      drawText(ctx, `YOUR BAND IS ON THE ROAD · ${j.seasonsLeft} SEASON${j.seasonsLeft === 1 ? '' : 'S'}`, LOGICAL_WIDTH / 2, r.y + 50, {
        font: FONTS.display(30, 700),
        color: COLORS.goldBright,
        align: 'center',
        maxWidth: r.w - 48,
      });
      drawText(ctx, 'Supplies are being eaten. Tap nothing — time does the walking.', LOGICAL_WIDTH / 2, r.y + 86, {
        font: FONTS.body(19, 500),
        color: COLORS.textMuted,
        align: 'center',
        maxWidth: r.w - 48,
      });
    } else {
      drawText(ctx, `A NEW PEOPLE · ${j.supplies} JOURNEYS OF SUPPLIES LEFT`, LOGICAL_WIDTH / 2, r.y + 46, {
        font: FONTS.display(28, 700),
        color: COLORS.parchment,
        align: 'center',
        maxWidth: r.w - 48,
      });
      drawText(ctx, 'Tap a bordering region to send your band and recruit its people', LOGICAL_WIDTH / 2, r.y + 84, {
        font: FONTS.body(19, 500),
        color: COLORS.textMuted,
        align: 'center',
        maxWidth: r.w - 48,
      });
    }
  }

  /** "Pick your country" banner, drawn over the frozen map. */
  private renderSeatPrompt(ctx: CanvasRenderingContext2D): void {
    const y = MAP_TOP + 28;
    const r = { x: 32, y, w: LOGICAL_WIDTH - 64, h: 128 };
    fillRoundRect(ctx, r, 18, 'rgba(14,11,8,0.97)');
    ctx.strokeStyle = COLORS.gold;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(r.x, r.y, r.w, r.h, 18);
    ctx.stroke();
    drawText(ctx, 'CHOOSE YOUR COUNTRY', LOGICAL_WIDTH / 2, r.y + 52, {
      font: FONTS.display(36, 700),
      color: COLORS.parchment,
      align: 'center',
      letterSpacing: 1.4,
    });
    drawText(ctx, 'Tap unclaimed land — dark, unowned regions are free to settle', LOGICAL_WIDTH / 2, r.y + 96, {
      font: FONTS.body(21, 500),
      color: COLORS.textMuted,
      align: 'center',
      maxWidth: r.w - 56,
    });
  }

  private renderOrderHint(ctx: CanvasRenderingContext2D): void {
    fillRoundRect(ctx, { x: 24, y: MAP_TOP + 18, w: LOGICAL_WIDTH - 48, h: 76 }, 14, 'rgba(217,164,65,0.94)');
    drawText(ctx, 'TAP AN ADJACENT REGION TO MARCH', LOGICAL_WIDTH / 2, MAP_TOP + 66, {
      font: FONTS.mono(20, 700),
      color: COLORS.ink,
      align: 'center',
      letterSpacing: 1.6,
    });
  }

  onBack(): boolean {
    if (this.menu.isOpen) {
      this.menu.hide();
      this.playing = true;
      return true;
    }
    if (this.army.isOpen) {
      this.army.hide();
      return true;
    }
    if (this.sheet.isOpen) {
      this.sheet.hide();
      return true;
    }
    if (this.orderingStack) {
      this.orderingStack = null;
      return true;
    }
    return false;
  }

  private cityRegion(): string | null {
    const open = this.sheet as unknown as { region: { id: string } | null };
    return open.region?.id ?? null;
  }
}

function drawZoomBadge(ctx: CanvasRenderingContext2D, camera: Camera): void {
  const y = MAP_BOTTOM - 64;
  fillRoundRect(ctx, { x: 28, y, w: 150, h: 52 }, 12, 'rgba(12,10,9,0.82)');
  drawText(ctx, `${camera.zoom.toFixed(1)}× ZOOM`, 44, y + 34, {
    font: FONTS.mono(19, 600),
    color: COLORS.textMuted,
    letterSpacing: 2,
  });
}

function drawHint(ctx: CanvasRenderingContext2D): void {
  const y = MAP_TOP + 30;
  drawText(ctx, 'DRAG TO PAN · PINCH TO ZOOM · TAP A REGION', LOGICAL_WIDTH / 2, y, {
    font: FONTS.mono(18, 500),
    color: 'rgba(243,230,208,0.5)',
    align: 'center',
    letterSpacing: 1.4,
  });
}

function drawToast(ctx: CanvasRenderingContext2D, text: string): void {
  const w = LOGICAL_WIDTH - 120;
  const r = { x: 60, y: MAP_BOTTOM - 180, w, h: 74 };
  fillRoundRect(ctx, r, 14, 'rgba(20,16,12,0.95)');
  ctx.strokeStyle = COLORS.gold;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(r.x, r.y, r.w, r.h, 14);
  ctx.stroke();
  drawText(ctx, text, LOGICAL_WIDTH / 2, r.y + r.h / 2 + 2, {
    font: FONTS.body(25, 600),
    color: COLORS.parchment,
    align: 'center',
    baseline: 'middle',
    maxWidth: w - 40,
  });
}
