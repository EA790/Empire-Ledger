/**
 * StrategicMapScene — real geography, camera gestures, region inspection,
 * founding, and the season turn loop.
 */

import type { Scene, SceneHost } from '../core/router';
import { COLORS, FONTS, LOGICAL_HEIGHT, LOGICAL_WIDTH } from '../core/theme';
import { drawText, fillRoundRect } from '../ui/draw';
import { DebugHud } from '../ui/hud';
import { RegionSheet } from '../ui/regionSheet';
import { drawMapHud, hudHit, mapHudLayout, type MapHudLayout } from '../ui/mapHud';
import { WorldModel } from '../world/worldModel';
import { Camera } from '../world/camera';
import { hitTestRegions } from '../world/projection';
import { MapGestures } from '../world/gestures';
import { drawMap, hitTestPins } from '../world/mapRenderer';
import { advanceTurn, createGame, foundCity, recomputeIncome } from '../game/rules';
import type { GameMode, GameState } from '../game/state';
import type { GameData } from '../data/schemas';
import type { HistDate } from '../core/histDate';

const MAP_TOP = 190;
const MAP_BOTTOM = LOGICAL_HEIGHT - 210;

export interface StrategicParams {
  mode: GameMode;
  startDate: HistDate;
  seed: string;
  onBack(): void;
  onOpenCity(cityId: string): void;
}

export class StrategicMapScene implements Scene {
  readonly name = 'StrategicMapScene';
  private data: GameData;
  private model: WorldModel;
  private camera: Camera;
  private gestures: MapGestures;
  private sheet = new RegionSheet();
  private state: GameState;
  private params: StrategicParams;
  private touched = false;
  private pressed: string | null = null;
  private layout: MapHudLayout;
  private toast = '';
  private toastTimer = 0;
  private needsIncomeRefresh = false;

  /** Adopt a state produced elsewhere (city scene edits) and refresh the HUD. */
  adoptState(next: GameState): void {
    this.state = recomputeIncome(next, this.data.world);
    this.sheet.updateState(this.state);
  }

  /** Read-only access for the shell when entering the city scene. */
  get currentState(): GameState {
    return this.state;
  }

  constructor(_host: SceneHost, data: GameData) {
    this.data = data;
    this.model = new WorldModel(data.world, data.places);
    this.camera = new Camera(LOGICAL_WIDTH, MAP_BOTTOM - MAP_TOP, this.model.width, this.model.height);
    this.layout = mapHudLayout();
    this.state = createGame(data.world, {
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
  }

  enter(params?: unknown): void {
    if (!params) return;
    this.params = params as StrategicParams;
    this.state = createGame(this.data.world, {
      seed: this.params.seed,
      mode: this.params.mode,
      startDate: this.params.startDate,
    });
    this.camera.reset();
    this.camera.centerY = this.model.height * 0.42;
    this.camera.clamp();
    this.sheet.hide();
    this.touched = false;
    this.toast = '';
    this.layout = mapHudLayout();
  }

  exit(): void {}

  update(dtMs: number): void {
    this.sheet.update(dtMs);
    if (this.toastTimer > 0) {
      this.toastTimer -= dtMs;
      if (this.toastTimer <= 0) this.toast = '';
    }
    if (this.needsIncomeRefresh) {
      this.state = recomputeIncome(this.state, this.data.world);
      this.needsIncomeRefresh = false;
    }
  }

  private toMapY(y: number): number {
    return y - MAP_TOP;
  }

  private handleDown(x: number, y: number): void {
    if (y < MAP_TOP || y > MAP_BOTTOM) return;
    this.gestures.camera; // no-op, keeps gesture object warm
    this.touched = true;
    const hit = hudHit(this.layout, x, y);
    this.pressed = hit;
  }

  private handleTap(x: number, y: number): void {
    if (this.sheet.isOpen && this.sheet.rect.y <= y) return;
    if (y < MAP_TOP || y > MAP_BOTTOM) return;

    const localY = this.toMapY(y);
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
    this.sheet.show(hitRegion, this.state, {
      onFound: (id) => this.found(id),
      onClose: () => this.sheet.hide(),
    });
  }

  private found(regionId: string): void {
    const result = foundCity(this.state, this.data.world, this.data.places, regionId);
    if (!result.ok) {
      this.showToast(result.reason ?? 'Cannot found here');
      return;
    }
    const name = result.state.cities[result.state.regions[regionId]?.cityId ?? '']?.name ?? 'city';
    this.state = result.state;
    this.needsIncomeRefresh = true;
    this.showToast(`Founded ${name}`);
    this.sheet.hide();
  }

  private endTurn(): void {
    this.state = advanceTurn(this.state, this.data.world);
    this.sheet.updateState(this.state);
    this.showToast(`Turn ${this.state.turn} — income collected`);
  }

  private showToast(text: string): void {
    this.toast = text;
    this.toastTimer = 2200;
  }

  onPointer(ev: { type: string; id: number; x: number; y: number }): void {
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
        if (pressed === 'endTurn') this.endTurn();
        else if (pressed === 'home') this.params.onBack();
      }
      return;
    }
    this.gestures.cancel(ev.id);
  }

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
      showLabels: true,
    });
    ctx.restore();

    // Soft vignette so the HUD reads over the map
    const vg = ctx.createLinearGradient(0, MAP_TOP, 0, MAP_TOP + 140);
    vg.addColorStop(0, 'rgba(8,7,10,0.55)');
    vg.addColorStop(1, 'rgba(8,7,10,0)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, MAP_TOP, LOGICAL_WIDTH, 140);

    this.sheet.render(ctx);

    const owned = Object.values(this.state.regions).filter(
      (r) => r.owner === this.state.player.civId,
    ).length;
    drawMapHud(ctx, this.state, this.pressed, owned, this.sheet.isOpen);

    // Zoom badge (bottom-left above tray)
    drawZoomBadge(ctx, this.camera);

    if (this.toast) drawToast(ctx, this.toast);
    if (!this.sheet.isOpen && !this.touched) drawHint(ctx);

    void DebugHud;
    void fillRoundRect;
  }

  private cityRegion(): string | null {
    const open = this.sheet as unknown as { region: { id: string } | null };
    return open.region?.id ?? null;
  }
}

function drawZoomBadge(ctx: CanvasRenderingContext2D, camera: Camera): void {
  const y = MAP_BOTTOM - 72;
  fillRoundRect(ctx, { x: 28, y, w: 150, h: 56 }, 12, 'rgba(12,10,9,0.8)');
  drawText(ctx, `${camera.zoom.toFixed(1)}× ZOOM`, 44, y + 36, {
    font: FONTS.mono(20, 600),
    color: COLORS.textMuted,
    letterSpacing: 2,
  });
}

function drawHint(ctx: CanvasRenderingContext2D): void {
  const y = MAP_TOP + 30;
  drawText(ctx, 'DRAG TO PAN · PINCH OR SCROLL TO ZOOM · TAP A REGION', LOGICAL_WIDTH / 2, y, {
    font: FONTS.mono(19, 500),
    color: 'rgba(243,230,208,0.55)',
    align: 'center',
    letterSpacing: 1.5,
  });
}

function drawToast(ctx: CanvasRenderingContext2D, text: string): void {
  const w = LOGICAL_WIDTH - 120;
  const r = { x: 60, y: MAP_BOTTOM - 190, w, h: 78 };
  fillRoundRect(ctx, r, 14, 'rgba(20,16,12,0.94)');
  ctx.strokeStyle = COLORS.gold;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(r.x, r.y, r.w, r.h, 14);
  ctx.stroke();
  drawText(ctx, text, LOGICAL_WIDTH / 2, r.y + r.h / 2 + 2, {
    font: FONTS.body(26, 600),
    color: COLORS.parchment,
    align: 'center',
    baseline: 'middle',
    maxWidth: w - 40,
  });
}
