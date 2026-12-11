/**
 * CityScene — the interactive isometric builder.
 *
 * Input model:
 *  - one finger drag on the map pans (unless a build tool is armed, in which
 *    case drag paints roads)
 *  - two fingers pinch-zoom around the midpoint
 *  - tap a placed building -> inspection sheet
 *  - tap the palette -> arm a building, then tap a tile to place it
 */

import type { Scene, SceneHost } from '../core/router';
import { COLORS, FONTS, LOGICAL_HEIGHT, LOGICAL_WIDTH, TOP_SAFE_PX } from '../core/theme';
import { drawText, fillRoundRect, rectContains } from '../ui/draw';
import { DebugHud } from '../ui/hud';
import { audio } from '../audio/engine';
import { CityCamera } from '../city/camera';
import { drawCity, pickTile } from '../city/renderer';
import { warmSprites, warmTextures } from '../city/textures';
import { CITY_SIZE, type CityMap } from '../game/cityMap';
import {
  canPlace,
  canPlaceRoad,
  computeEconomy,
  type BuildingDef,
  type CityEconomy,
} from '../game/cityEconomy';
import {
  drawTray,
  hitPaletteCard,
  hitResearchCard,
  hitTrayTab,
  hitZoneChip,
  hitCommanderRow,
  hitCraftRecipe,
  craftQtyButton,
  peopleButtons,
  armyPayButton,
  trayTop,
  tabHeight,
  visibleResearch,
  type CityTab,
  type TrayView,
} from '../ui/cityTray';
import { BuildingSheet } from '../ui/buildingSheet';
import { cityHudBackHit, drawCityHud } from '../ui/cityHud';
import type { GameState, ResourcePool } from '../game/state';
import type { BuildingsData, ErasData, RecipesData, ResearchData, WorldData } from '../data/schemas';
import { startResearch } from '../game/rules';
import { paintZone, ZONES, type ZoneType } from '../game/zones';
import {
  advanceCrafting,
  queueSummary,
  formatDuration,
  recipeById,
  placeOrder,
} from '../game/crafting';
import { addMaterials } from '../game/materials';
import {
  advanceGrowth,
  anchorOf,
  clearBuilding,
  computeDemand,
  houseCapacity,
  stampBuilding,
  type Demand,
  type GrowthEvent,
} from '../game/growth';
import { landValueMap, landValueBreakdown, MAX_BUILDING_LEVEL, UPGRADE_LAND_REQUIRED } from '../game/landValue';
import {
  armyView,
  distributePay,
  groupAt,
  ignoreProblem,
  societyView,
  type ArmyView,
  type PopGroup,
  type SocietyView,
} from '../game/society';
import { pickTile as pickTileAt } from '../city/renderer';
import {
  MATERIAL_ORDER,
  materialGapText,
  materialMeta,
  normalizeStore,
  subtractMaterials,
  type MaterialMeta,
} from '../game/materials';
import { format } from '../core/histDate';

const MAP_TOP = TOP_SAFE_PX + 92;

export interface CitySceneParams {
  cityId: string;
  state: GameState;
  onBack(state: GameState): void;
  onStateChange(state: GameState): void;
  /** Tab to open on, so the map's tabs can land on the view they name. */
  tab?: CityTab;
}

interface PointerTrack {
  startX: number;
  startY: number;
  lastX: number;
  lastY: number;
  moved: boolean;
  startTime: number;
}

export class CityScene implements Scene {
  readonly name = 'CityScene';
  private data: {
    world: WorldData;
    buildings: BuildingsData;
    eras: ErasData;
    research: ResearchData;
    materials: RecipesData;
  };
  private params: CitySceneParams | null = null;
  private camera: CityCamera;
  private tab: CityTab = 'build';
  private selectedBuildingId: string | null = null;
  private tiles: CityMap | null = null;
  private sheet = new BuildingSheet();
  private pointers = new Map<number, PointerTrack>();
  private pinchDist = 0;
  private pinchZoom = 1;
  private pinchMid: { x: number; y: number } | null = null;
  private hover: { x: number; y: number } | null = null;
  private pressed: string | null = null;
  private roadDragMode = false;
  private economy: CityEconomy = {
    production: { food: 0, coin: 0, manpower: 0, influence: 0 },
    byBuilding: [],
    employed: 0,
    idle: 0,
    workerSlots: 0,
    happiness: 60,
    foodSurplus: 0,
    templeCoverage: 0,
    unrest: 0,
    landValue: 0,
    taxBonus: 0,
    levels: { one: 0, two: 0, three: 0 },
    researchPoints: 0,
    stations: [],
    scholars: 0,
  };
  private toast = '';
  private toastTimer = 0;
  private selectedZone: ZoneType | null = null;
  private selectedGroup: PopGroup | null = null;
  private selectedCommander: number | null = null;
  private armyMorale = 62;
  private armySupply = 70;
  private paused = false;
  /** Latest demand snapshot, refreshed on the sim tick. */
  private demand: Demand = { residential: 0, commercial: 0, industrial: 0 };
  /** Tile indices that just spawned/upgraded, with a fading badge. */
  private badges = new Map<number, { until: number; level: number; kind: 'spawn' | 'upgrade' }>();
  private simClock = 0;
  private pauseRect = { x: 0, y: 0, w: 0, h: 0 };
  private speedRect = { x: 0, y: 0, w: 0, h: 0 };
  private speed = 1;
  private lastGrowthToast = 0;
  /** Cached per-tile land value, rebuilt when the map changes. */
  private landCache: Uint8Array | null = null;
  private showLandValue = false;
  private landRect = { x: 0, y: 0, w: 0, h: 0 };
  private needsEconomy = true;
  /** Craft orders are paid once; the scene owns the queue, the state saves it. */
  private craftClock = 0;
  private hudBack = { x: 0, y: 0, w: 0, h: 0 };
  /** Material names/colours for this scene's data, resolved once. */
  private meta: Record<string, MaterialMeta> = {};

  constructor(
    _host: SceneHost,
    data: { world: WorldData; buildings: BuildingsData; eras: ErasData; research: ResearchData; materials: RecipesData },
  ) {
    this.data = data;
    this.meta = materialMeta(data.materials);
    this.camera = new CityCamera(LOGICAL_WIDTH, trayTop() - MAP_TOP);
    warmTextures();
    warmSprites();
  }

  enter(params?: unknown): void {
    this.params = (params as CitySceneParams) ?? null;
    this.tab = this.params?.tab ?? 'build';
    this.selectedBuildingId = null;
    this.sheet.hide();
    this.sheet.onAssign = (i, d) => this.assignWorker(i, d);
    this.sheet.onDemolish = (i) => this.demolish(i);
    this.sheet.onUpgrade = () => {
      if (!this.paused) {
        this.showToast('Growth happens over time — watch the tile');
        return;
      }
      this.showToast('City is paused. Press play to let it grow.');
    };
    this.sheet.onClose = () => this.sheet.hide();
    this.pointers.clear();
    const city = this.city();
    this.tiles = city?.map ?? null;
    const viewH = trayTop() - MAP_TOP;
    this.camera = new CityCamera(LOGICAL_WIDTH, viewH);
    this.camera.centerOnGrid();
    this.needsEconomy = true;
    this.toast = '';
    this.badges.clear();
    this.landCache = null;
    this.simClock = 0;
    this.demand = computeDemand(this.tiles ?? { size: CITY_SIZE, tiles: [] });
  }

  exit(): void {
    this.sheet.hide();
  }

  // ---- state helpers
  private city() {
    if (!this.params) return null;
    return this.params.state.cities[this.params.cityId] ?? null;
  }

  private commit(): void {
    if (!this.params) return;
    this.params.onStateChange(this.params.state);
  }

  private refreshEconomy(): void {
    if (!this.tiles) return;
    this.economy = computeEconomy(this.tiles, this.data.buildings);
    this.landCache = null;
    this.needsEconomy = false;
  }

  private population(): number {
    const city = this.city();
    if (!city) return 0;
    return city.population + this.houseBonus();
  }

  /** Population added by houses; level 2/3 houses hold more people. */
  private houseBonus(): number {
    if (!this.tiles) return 0;
    return houseCapacity(this.tiles);
  }

  private society(): SocietyView {
    return societyView(this.tiles ?? { size: CITY_SIZE, tiles: [] }, {
      population: this.population(),
      baseHappiness: this.economy.happiness,
      seed: this.params?.cityId.length ?? 1,
    });
  }

  private army(): ArmyView {
    return armyView(this.tiles ?? { size: CITY_SIZE, tiles: [] }, {
      morale: this.armyMorale,
      supply: this.armySupply,
      seed: this.params?.cityId.length ?? 1,
    });
  }

  /** Paint a zone with the armed brush, dropping any building requirement. */
  private applyZone(x: number, y: number): boolean {
    if (!this.tiles || !this.selectedZone) return false;
    if (!paintZone(this.tiles, x, y, this.selectedZone)) return false;
    const city = this.city();
    if (city) this.params!.state.cities[city.id] = { ...city, map: this.tiles };
    this.needsEconomy = true;
    return true;
  }

  /** Tap in the city view: zone brush first, else inspect a building/zone. */
  private handleCityTap(x: number, y: number): void {
    const tile = pickTileAt(this.camera, x, y - MAP_TOP);
    if (!tile || !this.tiles) {
      this.selectedGroup = null;
      return;
    }
    if (this.selectedZone) {
      if (this.applyZone(tile.x, tile.y)) this.commit();
      return;
    }
    if (this.selectedBuildingId === 'road') {
      this.paintRoad(tile.x, tile.y);
      this.commit();
      return;
    }
    if (this.selectedBuildingId) {
      this.placeBuilding(tile.x, tile.y);
      return;
    }
    const t = this.tiles.tiles[tile.y * CITY_SIZE + tile.x];
    if (!t) return;
    if (t.zone === 'residential' || (this.tab === 'people' && t.zone)) {
      const view = this.society();
      const g = groupAt(view, tile.x, tile.y) ?? view.groups[0] ?? null;
      this.selectedGroup = g;
      this.tab = 'people';
      return;
    }
    if (t.buildingId === 'barracks') {
      this.selectedCommander = 0;
      this.tab = 'army';
      return;
    }
    if (t.buildingId) {
      this.refreshEconomy();
      this.openSheetFor(t.i);
      return;
    }
    this.selectedGroup = null;
    this.sheet.hide();
  }

  /**
   * Donate to a district. Two kinds of help, both paid from the city's stores:
   * food from the granary, or coin from the treasury. Coin cannot build or
   * research, but it can buy goodwill — this is the clearest of its three uses.
   */
  private doDonate(kind: 'food' | 'coin'): void {
    const g = this.selectedGroup;
    const state = this.params?.state;
    const city = this.city();
    if (!g || !state || !city) return;

    const foodNeed = Math.max(6, g.problem.cost.food || 0);
    const coinNeed = Math.max(4, g.problem.cost.coin || 0);
    if (kind === 'food') {
      if (state.resources.food < foodNeed) {
        this.showToast(`Granary short: need ${foodNeed} food`);
        return;
      }
      state.resources = { ...state.resources, food: state.resources.food - foodNeed };
    } else {
      if (state.resources.coin < coinNeed) {
        this.showToast(`Treasury short: need ${coinNeed} coin`);
        return;
      }
      state.resources = { ...state.resources, coin: state.resources.coin - coinNeed };
    }

    const lift = Math.max(6, Math.round(g.problem.happiness * 0.8));
    const calm = Math.max(3, Math.round(g.problem.unrest * 0.5));
    this.economy = {
      ...this.economy,
      happiness: Math.min(100, this.economy.happiness + Math.round(lift / 2)),
      unrest: Math.max(0, this.economy.unrest - calm),
    };
    this.selectedGroup = {
      ...g,
      problem: {
        ...g.problem,
        kind: 'none',
        title: 'Content, for now',
        detail:
          kind === 'food'
            ? 'The grain carts reached the quarter before dusk. The children eat tonight.'
            : 'Coin changed hands quietly. Grumbling turned to talk of better days.',
        cost: { coin: 0, food: 0 },
        happiness: 0,
        unrest: 0,
      },
    };
    this.showToast(kind === 'food' ? 'Food donated' : 'Coin donated');
    this.commit();
  }

  private doIgnore(): void {
    const g = this.selectedGroup;
    if (!g) return;
    const result = ignoreProblem(g);
    this.economy = {
      ...this.economy,
      happiness: Math.max(0, this.economy.happiness + result.happiness),
      unrest: Math.min(100, this.economy.unrest + result.unrest),
    };
    this.showToast(result.message);
    this.selectedGroup = null;
    this.commit();
  }

  private doPayArmy(): void {
    const state = this.params?.state;
    if (!state) return;
    const view = this.army();
    const result = distributePay(view, state);
    if (!result.ok) {
      this.showToast(result.reason ?? 'Cannot pay the men');
      return;
    }
    state.resources = { ...state.resources, coin: state.resources.coin - result.spend };
    this.armyMorale = Math.min(100, this.armyMorale + result.morale);
    this.armySupply = Math.min(100, this.armySupply + 6);
    this.showToast(result.message);
    this.commit();
  }

  /** One-line craft chip for the HUD, or null when the line is empty. */
  private craftLabel(): string | null {
    const queue = this.params?.state.craftQueue ?? [];
    const head = queue[0];
    if (!head) return null;
    const summary = queueSummary(queue);
    const name = head.goodName;
    return `${head.done}/${head.qty} ${name}${summary.orders > 1 ? ` +${summary.orders - 1}` : ''} · ${formatDuration(summary.seconds)}`;
  }

  /** Advance the production line by real seconds, scaled by sim speed. */
  private stepCrafting(dtMs: number): void {
    const state = this.params?.state;
    if (!state) return;
    this.craftClock += dtMs * this.speed;
    // Small quanta keep the progress bar smooth without per-frame churn.
    if (this.craftClock < 250) return;
    const dtSec = this.craftClock / 1000;
    this.craftClock = 0;
    const result = advanceCrafting(state.craftQueue, dtSec);
    if (result.queue.length === state.craftQueue.length && Object.keys(result.produced).length === 0) {
      state.craftQueue = result.queue;
      return;
    }
    state.craftQueue = result.queue;
    const city = this.city();
    if (city) {
      let store = normalizeStore(city.materials);
      for (const [goodId, n] of Object.entries(result.produced)) store = addMaterials(store, { [goodId]: n });
      state.cities[city.id] = { ...city, materials: store };
    }
    for (const done of result.completed) this.showToast(`Finished ${done.qty} ${done.goodName}`);
    this.commit();
  }

  /** Queue a craft order from the tray, paying its materials up front. */
  private queueCraft(recipeId: string, qty: number): void {
    const state = this.params?.state;
    const city = this.city();
    const recipe = recipeById(this.data.materials, recipeId);
    if (!state || !city || !recipe) return;
    const store = normalizeStore(city.materials);
    const result = placeOrder(
      state.craftQueue,
      store,
      recipe,
      city.deposits ?? {},
      qty,
      `craft_${state.turn}_${state.craftQueue.length}_${recipe.id}`,
    );
    if (!result.ok) {
      this.showToast(result.reason ?? 'Cannot queue that order');
      return;
    }
    state.craftQueue = result.queue;
    state.cities[city.id] = { ...city, materials: result.store };
    this.showToast(`Queued ${qty} ${recipe.goodName}`);
    this.commit();
  }

  private idle(): number {
    return Math.max(0, this.population() - this.economy.employed);
  }

  private showToast(text: string): void {
    this.toast = text;
    this.toastTimer = 2400;
  }


  // ---- era + research helpers

  /** Buildings the player's era has unlocked and research has not gated out. */
  private availableBuildings(): BuildingDef[] {
    const state = this.params?.state;
    if (!state) return this.data.buildings.buildings;
    const era = this.data.eras.eras.find((e) => e.id === state.eraId);
    if (!era) return this.data.buildings.buildings;
    const allowed = new Set(era.buildings);
    return this.data.buildings.buildings.filter((b) => allowed.has(b.id));
  }

  private researchIds(): string[] {
    return visibleResearch({ research: this.data.research, state: this.params?.state });
  }

  private learnResearch(nodeId: string): void {
    const state = this.params?.state;
    if (!state) return;
    const rules = {
      world: this.data.world,
      places: { version: 1 as const, places: [] },
      civs: { version: 2 as const, civs: [] },
      units: { version: 2 as const, units: [] },
      research: this.data.research,
      eras: this.data.eras,
      buildings: this.data.buildings,
      adjacency: { adjacency: {} },
      materials: this.data.materials,
    };
    // startResearch only reads research/completion, but it is typed against the
    // full rules bundle; the empty stubs above are never touched.
    const result = startResearch(state, rules as never, nodeId);
    if (!result.ok) {
      this.showToast(result.reason ?? 'Cannot research that yet');
      return;
    }
    this.params!.state = result.state;
    const node = this.data.research.research.find((n) => n.id === nodeId);
    this.showToast(`Learned ${node?.name ?? nodeId}`);
    this.needsEconomy = true;
    this.commit();
  }

  // ---- actions
  private placeBuilding(x: number, y: number): void {
    const city = this.city();
    if (!city || !this.tiles || !this.selectedBuildingId) return;
    const def = this.data.buildings.buildings.find((b) => b.id === this.selectedBuildingId);
    if (!def) return;
    const check = canPlace(this.tiles, this.data.buildings, def.id, x, y);
    if (!check.ok) {
      audio.sfx('deny');
      this.showToast(check.reason ?? 'Cannot build here');
      return;
    }
    const state = this.params!.state;
    const store = normalizeStore(city.materials);
    const missing = materialGapText(store, def.cost.materials, this.meta);
    if (missing) {
      audio.sfx('deny');
      this.showToast(`Need ${missing} — buy the gap from a caravan`);
      return;
    }
    stampBuilding(this.tiles, check.cells, def.id, def.workers);
    audio.sfx('build');
    state.cities[city.id] = {
      ...city,
      map: this.tiles,
      materials: subtractMaterials(normalizeStore(store), def.cost.materials),
    };
    this.needsEconomy = true;
    this.commit();
  }

  private paintRoad(x: number, y: number): boolean {
    if (!this.tiles) return false;
    const check = canPlaceRoad(this.tiles, x, y);
    if (!check.ok) return false;
    const t = this.tiles.tiles[check.cells[0]!];
    if (!t) return false;
    t.road = true;
    if (this.params) {
      const city = this.city();
      if (city) this.params.state.cities[city.id] = { ...city, map: this.tiles };
    }
    this.needsEconomy = true;
    return true;
  }

  private assignWorker(tileIndex: number, delta: number): void {
    if (!this.tiles) return;
    const anchor = anchorOf(this.tiles, tileIndex);
    if (!anchor?.buildingId) return;
    tileIndex = anchor.i;
    const t = anchor;
    const def = this.data.buildings.buildings.find((b) => b.id === t.buildingId);
    if (!def || def.workers === 0) return;
    if (delta > 0) {
      if (this.idle() <= 0) {
        this.showToast('No idle workers — build houses or free up slots');
        return;
      }
      if (t.workers >= def.workers) return;
      t.workers += 1;
    } else {
      if (t.workers <= 0) return;
      t.workers -= 1;
    }
    const city = this.city();
    if (city) this.params!.state.cities[city.id] = { ...city, map: this.tiles };
    this.needsEconomy = true;
    this.refreshEconomy();
    this.openSheetFor(tileIndex);
    this.commit();
  }

  private demolish(tileIndex: number): void {
    if (!this.tiles) return;
    const anchor = anchorOf(this.tiles, tileIndex);
    if (!anchor?.buildingId) return;
    clearBuilding(this.tiles, anchor.i);
    this.sheet.hide();
    const city = this.city();
    if (city) this.params!.state.cities[city.id] = { ...city, map: this.tiles };
    this.needsEconomy = true;
    this.commit();
    this.showToast('Demolished');
  }

  private openSheetFor(tileIndex: number): void {
    if (!this.tiles) return;
    const t = anchorOf(this.tiles, tileIndex);
    if (!t?.buildingId) return;
    tileIndex = t.i;
    const x = tileIndex % CITY_SIZE;
    const y = Math.floor(tileIndex / CITY_SIZE);
    const land = landValueBreakdown(this.tiles, x, y);
    const nextLevelAt = t.level < MAX_BUILDING_LEVEL ? UPGRADE_LAND_REQUIRED[t.level + 1] : undefined;
    const def = this.data.buildings.buildings.find((b) => b.id === t.buildingId);
    if (!def) return;
    const entry = this.economy.byBuilding.find((b) => b.tileIndex === tileIndex);
    this.sheet.show({
      tile: t,
      def,
      output: entry?.output ?? def.effects,
      adjacency: entry?.adjacencyBonus ?? { food: 0, coin: 0, manpower: 0, influence: 0 },
      employed: t.workers,
      idle: this.idle(),
      land,
      nextLevelAt,
      growth: t.growth ?? 0,
    });
  }

  // ---- loop
  update(dtMs: number): void {
    this.sheet.update(dtMs);
    if (this.needsEconomy) this.refreshEconomy();

    if (this.tiles && !this.paused && !this.sheet.open) {
      this.stepCrafting(dtMs);
      this.simClock += dtMs;
      // Ten sim steps a second is plenty for growth and keeps the frame cheap.
      const step = 100 * this.speed;
      while (this.simClock >= step) {
        this.simClock -= step;
        this.stepGrowth(step);
      }
    }

    // Expire growth badges.
    if (this.badges.size > 0) {
      for (const [i, b] of this.badges) if (performance.now() > b.until) this.badges.delete(i);
    }

    if (this.toastTimer > 0) {
      this.toastTimer -= dtMs;
      if (this.toastTimer <= 0) this.toast = '';
    }
  }

  /** One growth tick: spawn/upgrade, then surface the news. */
  private stepGrowth(dtMs: number): void {
    if (!this.tiles) return;
    this.demand = computeDemand(this.tiles);
    const supply = Math.max(0, Math.min(1, this.economy.foodSurplus >= 0 ? 0.9 : 0.45));
    const result = advanceGrowth(this.tiles, dtMs, {
      demand: this.demand,
      supply,
      maxEvents: 2,
    });
    if (result.events.length === 0) return;

    const now = performance.now();
    for (const ev of result.events) {
      this.badges.set(ev.tileIndex, { until: now + 2600, level: ev.level, kind: ev.kind });
    }
    this.announce(now, result.events);
    this.persistMap();
    this.needsEconomy = true;
  }

  /** One short toast for growth news, without flooding the screen. */
  private announce(now: number, events: GrowthEvent[]): void {
    if (now - this.lastGrowthToast < 4000) return;
    this.lastGrowthToast = now;
    const first = events[0];
    if (!first) return;
    const name =
      first.buildingId === 'house'
        ? 'A new house'
        : first.buildingId === 'market'
          ? 'A market'
          : first.buildingId === 'workshop'
            ? 'A workshop'
            : `A ${first.buildingId}`;
    this.showToast(
      first.kind === 'spawn'
        ? `${name} rose in the ${first.zone ?? 'city'} quarter`
        : `${name} reached level ${first.level}`,
    );
  }

  private persistMap(): void {
    const city = this.city();
    if (city && this.tiles) this.params!.state.cities[city.id] = { ...city, map: this.tiles };
  }

  private togglePause(): void {
    this.paused = !this.paused;
    this.showToast(this.paused ? 'City paused' : 'City running');
  }

  private cycleSpeed(): void {
    this.speed = this.speed >= 4 ? 1 : this.speed * 2;
    this.showToast(`Speed ×${this.speed}`);
  }

  private cityViewRect(): { top: number; bottom: number } {
    return { top: MAP_TOP, bottom: trayTop() };
  }

  onPointer(ev: { type: string; id: number; x: number; y: number }): void {
    const view = this.cityViewRect();
    if (this.sheet.open && (ev.type === 'down' || ev.type === 'up')) {
      if (this.sheet.handlePointer(ev.type, ev.x, ev.y)) return;
    }

    if (ev.type === 'down') {
      if (cityHudBackHit(this.hudBack, ev.x, ev.y)) {
        this.pressed = 'back';
        return;
      }
      if (rectContains(this.pauseRect, ev.x, ev.y)) {
        this.pressed = this.paused ? 'play' : 'pause';
        return;
      }
      if (rectContains(this.speedRect, ev.x, ev.y)) {
        this.pressed = 'speed';
        return;
      }
      if (rectContains(this.landRect, ev.x, ev.y)) {
        this.pressed = 'land';
        return;
      }
      if (ev.y >= LOGICAL_HEIGHT - 96) {
        const tab = hitTrayTab(ev.x, ev.y);
        if (tab) {
          this.pressed = `tab:${tab}`;
          return;
        }
      }
      if (ev.y >= trayTop() && ev.y < LOGICAL_HEIGHT - tabHeight() && this.tab === 'build') {
        const zi = hitZoneChip(ev.x, ev.y, ZONES.length);
        if (zi !== null) {
          const z = ZONES[zi]!;
          this.selectedZone = this.selectedZone === z ? null : z;
          this.selectedBuildingId = null;
          this.pressed = `zone:${z}`;
          return;
        }
        const list = this.availableBuildings();
        const idx = hitPaletteCard(ev.x, ev.y, list.length);
        if (idx !== null) {
          const def = list[idx];
          if (def) {
            this.selectedBuildingId = this.selectedBuildingId === def.id ? null : def.id;
            this.selectedZone = null;
            this.pressed = `card:${def.id}`;
          }
          return;
        }
      }
      if (this.tab === 'people' && this.selectedGroup) {
        const b = peopleButtons();
        if (rectContains(b.food, ev.x, ev.y)) {
          this.doDonate('food');
          return;
        }
        if (rectContains(b.coin, ev.x, ev.y)) {
          this.doDonate('coin');
          return;
        }
        if (rectContains(b.ignore, ev.x, ev.y)) {
          this.doIgnore();
          return;
        }
      }
      if (ev.y >= trayTop() && ev.y < LOGICAL_HEIGHT - tabHeight() && this.tab === 'craft') {
        const recipes = this.data.materials.recipes;
        const idx = hitCraftRecipe(ev.x, ev.y, recipes.length);
        if (idx !== null) {
          const recipe = recipes[idx];
          if (recipe) {
            // Which half of the button pair was tapped decides the batch size.
            const b5 = craftQtyButton(idx, 0);
            const b20 = craftQtyButton(idx, 1);
            const qty = rectContains(b20, ev.x, ev.y) ? 20 : rectContains(b5, ev.x, ev.y) ? 5 : 0;
            if (qty > 0) this.queueCraft(recipe.id, qty);
          }
          return;
        }
      }
      if (this.tab === 'army') {
        const pay = armyPayButton();
        if (rectContains(pay, ev.x, ev.y)) {
          this.doPayArmy();
          return;
        }
        const ci = hitCommanderRow(ev.x, ev.y, 3);
        if (ci !== null) {
          this.selectedCommander = ci;
          return;
        }
      }
      if (ev.y >= trayTop() && ev.y < LOGICAL_HEIGHT - tabHeight() && this.tab === 'research') {
        const count = this.researchIds().length;
        const idx = hitResearchCard(ev.x, ev.y, count);
        if (idx !== null) {
          this.learnResearch(this.researchIds()[idx]!);
          return;
        }
      }
      if (ev.y > view.top && ev.y < view.bottom) {
        const track: PointerTrack = {
          startX: ev.x,
          startY: ev.y,
          lastX: ev.x,
          lastY: ev.y,
          moved: false,
          startTime: performance.now(),
        };
        this.pointers.set(ev.id, track);
        if (this.pointers.size === 2) {
          const [a, b] = [...this.pointers.values()];
          if (a && b) {
            this.pinchDist = Math.hypot(a.lastX - b.lastX, a.lastY - b.lastY);
            this.pinchZoom = this.camera.zoom;
            this.pinchMid = { x: (a.lastX + b.lastX) / 2, y: (a.lastY + b.lastY) / 2 };
          }
        }
        this.roadDragMode = this.selectedBuildingId === 'road';
        if (this.roadDragMode) {
          const tile = pickTile(this.camera, ev.x, ev.y - view.top);
          if (tile && canPlaceRoad(this.tiles!, tile.x, tile.y).ok) {
            this.paintRoad(tile.x, tile.y);
          }
        } else if (this.selectedBuildingId) {
          // Armed building: show the ghost the instant a finger touches the
          // map, not only once the finger has dragged a little.
          this.hover = pickTile(this.camera, ev.x, ev.y - view.top);
        }
      }
      return;
    }

    if (ev.type === 'move') {
      const track = this.pointers.get(ev.id);
      if (!track) return;
      if (this.pointers.size === 2) {
        track.lastX = ev.x;
        track.lastY = ev.y;
        const [a, b] = [...this.pointers.values()];
        if (a && b) {
          const mid = { x: (a.lastX + b.lastX) / 2, y: (a.lastY + b.lastY) / 2 };
          const dist = Math.hypot(a.lastX - b.lastX, a.lastY - b.lastY);
          if (this.pinchMid && this.pinchDist > 10 && dist > 10) {
            this.camera.panByScreen(mid.x - this.pinchMid.x, mid.y - this.pinchMid.y);
            this.camera.setZoom((this.pinchZoom * dist) / this.pinchDist, mid.x, mid.y - view.top);
            this.pinchMid = mid;
          }
        }
        return;
      }
      const dx = ev.x - track.lastX;
      const dy = ev.y - track.lastY;
      if (Math.hypot(ev.x - track.startX, ev.y - track.startY) > 14) track.moved = true;
      track.lastX = ev.x;
      track.lastY = ev.y;

      if (this.roadDragMode) {
        const tile = pickTile(this.camera, ev.x, ev.y - view.top);
        if (tile) this.paintRoad(tile.x, tile.y);
        return;
      }
      if (track.moved) this.camera.panByScreen(dx, dy);
      else {
        const tile = pickTile(this.camera, ev.x, ev.y - view.top);
        this.hover = tile;
      }
      return;
    }

    if (ev.type === 'up') {
      const track = this.pointers.get(ev.id);
      this.pointers.delete(ev.id);
      if (this.pointers.size < 2) {
        this.pinchDist = 0;
        this.pinchMid = null;
      }
      const pressed = this.pressed;
      this.pressed = null;

      if (pressed === 'back' && cityHudBackHit(this.hudBack, ev.x, ev.y)) {
        this.exit();
        this.params?.onBack(this.params.state);
        return;
      }
      if (pressed === 'pause' || pressed === 'play') {
        if (rectContains(this.pauseRect, ev.x, ev.y)) this.togglePause();
        return;
      }
      if (pressed === 'speed') {
        if (rectContains(this.speedRect, ev.x, ev.y)) this.cycleSpeed();
        return;
      }
      if (pressed === 'land') {
        if (rectContains(this.landRect, ev.x, ev.y)) {
          this.showLandValue = !this.showLandValue;
          this.showToast(this.showLandValue ? 'Land value overlay' : 'Overlay off');
        }
        return;
      }
      if (pressed?.startsWith('tab:')) {
        const tab = pressed.slice(4) as CityTab;
        if (hitTrayTab(ev.x, ev.y) === tab) {
          this.tab = tab;
          this.selectedBuildingId = null;
          if (tab !== 'build') this.selectedZone = null;
          if (tab !== 'people') this.selectedGroup = null;
        }
        return;
      }
      if (pressed?.startsWith('card:')) {
        return;
      }
      if (!track) return;
      const dur = performance.now() - track.startTime;
      const movedDist = Math.hypot(ev.x - track.startX, ev.y - track.startY);
      const isTap = !track.moved && movedDist <= 14 && dur < 400;
      if (!isTap) {
        if (this.roadDragMode) this.commit();
        return;
      }

      this.handleCityTap(ev.x, ev.y);
    }
  }

  render(ctx: CanvasRenderingContext2D): void {
    const view = this.cityViewRect();
    const city = this.city();

    ctx.fillStyle = COLORS.backdrop;
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, view.top, LOGICAL_WIDTH, view.bottom - view.top);
    ctx.clip();
    ctx.translate(0, view.top);
    if (this.tiles) {
      const ghost = this.selectedBuildingId
        ? this.selectedBuildingId
        : null;
      let valid = false;
      if (ghost && this.hover) {
        const check =
          ghost === 'road'
            ? canPlaceRoad(this.tiles, this.hover.x, this.hover.y)
            : canPlace(this.tiles, this.data.buildings, ghost, this.hover.x, this.hover.y);
        valid = check.ok;
      }
      const now = performance.now();
      const badges = new Map<number, { level: number; kind: 'spawn' | 'upgrade'; remaining: number }>();
      for (const [i, b] of this.badges) {
        badges.set(i, { level: b.level, kind: b.kind, remaining: (b.until - now) / 2600 });
      }
      this.landCache = this.landCache && !this.needsEconomy ? this.landCache : landValueMap(this.tiles);
      drawCity(ctx, this.tiles, this.camera, {
        hoverTile: this.hover,
        ghostBuildingId: ghost && this.hover ? ghost : null,
        ghostValid: valid,
        selectedTile: this.sheet.open && this.sheet.data
          ? { x: this.sheet.data.tile.i % CITY_SIZE, y: Math.floor(this.sheet.data.tile.i / CITY_SIZE) }
          : null,
        showGrid: true,
        landValue: this.landCache,
        showLandValue: this.showLandValue,
        badges,
      });
    }
    ctx.restore();

    // Vignettes at the map edges so the tray reads cleanly.
    const vg = ctx.createLinearGradient(0, view.bottom - 90, 0, view.bottom);
    vg.addColorStop(0, 'rgba(8,7,10,0)');
    vg.addColorStop(1, 'rgba(8,7,10,0.8)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, view.bottom - 90, LOGICAL_WIDTH, 90);

    this.sheet.render(ctx);

    const state = this.params?.state;
    if (state && city) {
      const regionName = this.data.world.regions.find((r) => r.id === city.regionId)?.name ?? '';
      const hud = drawCityHud(
        ctx,
        {
          cityName: city.name,
          regionName,
          date: state.date,
          population: this.population(),
          employed: this.economy.employed,
          idle: this.idle(),
          income: this.economy.production,
          happiness: this.economy.happiness,
          landValue: this.economy.landValue,
          taxBonus: this.economy.taxBonus,
          paused: this.paused,
          speed: this.speed,
          levels: this.economy.levels,
          showLandValue: this.showLandValue,
          materials: city.materials ?? {},
          materialOrder: [...MATERIAL_ORDER],
          materialMeta: this.meta,
          researchPoints: state.researchPoints,
          researchIncome: state.researchIncome,
          craftLabel: this.craftLabel(),
        },
        this.pressed,
      );
      this.hudBack = hud.back;
      this.pauseRect = hud.pause;
      this.speedRect = hud.speed;
      this.landRect = hud.land;
    }

    const view2: TrayView = {
      tab: this.tab,
      buildings: this.availableBuildings(),
      selectedBuildingId: this.selectedBuildingId,
      resources: state?.resources ?? { food: 0, coin: 0, manpower: 0, influence: 0 },
      income: this.economy.production,
      employed: this.economy.employed,
      idle: this.idle(),
      happiness: this.economy.happiness,
      population: this.population(),
      state,
      eras: this.data.eras,
      research: this.data.research,
      allowedBuildings: this.availableBuildings().map((b) => b.id),
      selectedZone: this.selectedZone,
      society: this.tab === 'people' ? this.society() : undefined,
      selectedGroup: this.selectedGroup,
      army: this.tab === 'army' ? this.army() : undefined,
      selectedCommander: this.selectedCommander,
      demand: this.demand,
      paused: this.paused,
      materials: (city?.materials ?? {}) as Record<string, number>,
      materialMeta: this.meta,
      recipes: this.data.materials.recipes,
      craftQueue: state?.craftQueue,
    };
    drawTray(ctx, view2, this.pressed);

    if (this.toast) {
      fillRoundRect(ctx, { x: 60, y: trayTop() - 130, w: LOGICAL_WIDTH - 120, h: 76 }, 14, 'rgba(20,16,12,0.96)');
      drawText(ctx, this.toast, LOGICAL_WIDTH / 2, trayTop() - 92, {
        font: FONTS.body(24, 600),
        color: COLORS.parchment,
        align: 'center',
        maxWidth: LOGICAL_WIDTH - 160,
      });
    }

    if (!this.sheet.open) {
      drawText(ctx, `${this.tab.toUpperCase()}  ·  TAP TO ${this.selectedBuildingId ? 'PLACE' : 'INSPECT'}`, LOGICAL_WIDTH / 2, view.top + 24, {
        font: FONTS.mono(17, 600),
        color: 'rgba(243,230,208,0.5)',
        align: 'center',
        letterSpacing: 2,
      });
    }

    void DebugHud;
    void format;
    void ({} as ResourcePool);
    void (undefined as unknown as BuildingDef);
  }
}
