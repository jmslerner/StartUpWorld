/**
 * The map's own 3D world on a canvas: a second, smaller world built from the career's parts (the GPU's lifetime, the
 * camera rig, the lighting, the interaction layer, the system runner and the render loop) with no office, people,
 * effects, market or sound. It draws one HexMapSystem and implements the MapWorldHandle the map view drives it
 * through. World.ts, which today's career draws with, is left as it is.
 *
 * The lighting is never handed a frame, so it stays at its morning key, where colours are drawn as authored. A tile
 * is no registered object: the interaction layer asks the map's ground picker wherever nothing else is under the
 * pointer, and rings the tile itself.
 */
import * as THREE from "three";
import { CameraRig } from "../core/CameraRig";
import { GpuLifetime } from "../core/GpuLifetime";
import { Lighting } from "../core/Lighting";
import { qualityGovernor, RenderLoop } from "../core/RenderLoop";
import { SystemRunner } from "../core/SystemRunner";
import { Interaction } from "../interaction/Interaction";
import type {
  InteractableTarget,
  MapChange,
  MapMotion,
  MapScene,
  MapScreenMarks,
  MapWorldHandle,
  MapWorldStats,
  QualityLevel,
  ScreenPoint,
  Vec2,
  Vec3Like,
  WorldCallbacks,
  WorldOptions,
} from "../types";
import { detectQuality, prefersReducedMotion } from "../ui/environment";
import { HexMapSystem } from "./HexMapSystem";
import { MAP_FRAME_FILL, MAP_PAN_MARGIN, MAP_ZOOM_MAX, mapFrame, type MapLayout } from "./mapLayout";

export { WorldUnsupportedError } from "../core/GpuLifetime";

/** showTile leaves the camera alone while the tile's footing is drawn at least this far inside the canvas, in CSS px. */
const SHOW_TILE_MARGIN = 48;

/** The render loop's layout before any map: one object for good, so the first map is a new layout to it. */
const NO_MAP: object = Object.freeze({});

class MapWorld {
  readonly handle: MapWorldHandle;

  /** The canvas's WebGL 2 context and the renderer on it, from their making to their release. */
  private readonly gpu: GpuLifetime;
  private readonly scene = new THREE.Scene();
  private readonly rig: CameraRig;
  private readonly interaction: Interaction;
  private readonly lighting: Lighting;
  private readonly map = new HexMapSystem();
  private readonly runner = new SystemRunner();
  /** When frames are drawn, what each one does, and at what size and quality. Everything that changes what is on screen wakes it. */
  private readonly loop: RenderLoop;
  private readonly quality: QualityLevel;
  /** Whether the sun still casts: Lighting keeps its own note private. True on "high" until the governor sheds the shadows. */
  private shadows: boolean;
  /** The layout the camera was last framed on: another one is framed whole, at once. */
  private framed: MapLayout | null = null;
  /** Scratch for the ground point under the pointer. */
  private readonly groundPoint: Vec2 = { x: 0, z: 0 };
  private disposed = false;

  constructor(canvas: HTMLCanvasElement, callbacks: WorldCallbacks, options: Pick<WorldOptions, "quality" | "reducedMotion">) {
    const quality = options.quality ?? detectQuality();
    const governor = qualityGovernor(quality);
    const reducedMotion = options.reducedMotion ?? prefersReducedMotion();
    this.quality = quality;
    this.shadows = quality === "high";

    // Everything that can fail for lack of WebGL happens before anything else
    // is built, so an unsupported device leaves nothing half-initialised behind.
    this.gpu = new GpuLifetime(canvas, quality);
    const { renderer } = this.gpu;
    const { scene, map } = this;
    map.setReducedMotion(reducedMotion);

    this.rig = new CameraRig({ reducedMotion, zoomMax: MAP_ZOOM_MAX });
    this.lighting = new Lighting({ scene, quality, reducedMotion });
    this.interaction = new Interaction({ canvas, scene, rig: this.rig, callbacks, reducedMotion });
    this.interaction.setGroundPicker({
      pick: (screen) => map.hitAt(this.rig.screenToGround(screen, this.groundPoint)),
      locate: (target) => map.locate(target),
    });
    scene.add(map.root);

    this.runner.register("lighting", () => this.lighting);
    this.runner.register("map", () => map);
    this.runner.start();

    this.loop = new RenderLoop({
      canvas,
      renderer,
      scene,
      rig: this.rig,
      runner: this.runner,
      interaction: this.interaction,
      lighting: {
        setShadowsEnabled: (on) => {
          this.shadows = this.shadows && on;
          this.lighting.setShadowsEnabled(on);
        },
      },
      governor,
      // A new map is a new layout: the quality governor warms up again while its shaders compile.
      frames: {
        get layout(): object {
          return map.layout() ?? NO_MAP;
        },
      },
      afterUpdate: () => {},
      callbacks,
    });
    this.loop.listen();
    // Until the shell reports a size, go by the canvas's own CSS box.
    this.loop.applySize(canvas.clientWidth || canvas.width, canvas.clientHeight || canvas.height);

    this.handle = {
      setMap: (next, change) => this.setMap(next, change),
      snap: () => this.snap(),
      motion: () => this.motion(),
      resize: (width, height) => this.resize(width, height),
      setSelected: (target) => this.setSelected(target),
      project: (target) => this.project(target),
      projectPoint: (point) => this.projectPoint(point),
      tileAt: (screen) => this.tileAt(screen),
      mapMarks: () => this.mapMarks(),
      resetCamera: () => this.resetCamera(),
      showTile: (tile) => this.showTile(tile),
      setPath: (tiles) => this.setPath(tiles),
      setPaused: (paused) => this.setPaused(paused),
      stats: () => this.stats(),
      loseContext: () => this.loseContext(),
      restoreContext: () => this.restoreContext(),
      onFrame: (listener) => this.onFrame(listener),
      dispose: () => this.dispose(),
    };
    this.loop.start();
  }

  // ── MapWorldHandle ────────────────────────────────────────────────────────

  private setMap(scene: MapScene, change?: MapChange): void {
    if (this.disposed) return;
    this.map.show(scene, change);
    const layout = this.map.layout();
    if (layout !== null && layout !== this.framed) {
      // Another map: framed whole, at once. Bounds first, so the framing's target is clamped against them; the
      // shadow frustum covers the same. A selection on the last map means nothing on this one.
      this.framed = layout;
      this.rig.setBounds(layout.bounds, MAP_PAN_MARGIN);
      this.lighting.setBounds(layout.bounds);
      const frame = mapFrame(layout);
      this.rig.setFraming(frame.target, frame.height, { instant: true, fitWidth: frame.width, fill: MAP_FRAME_FILL });
      this.interaction.setSelected(null);
    }
    // What lies under a resting pointer may have changed with the map (a tile explored now, other ground, another
    // seed's map of the same size): asked again on the next frame, so its word and ring are the new map's.
    this.interaction.refreshHover();
    this.loop.wake();
  }

  /** Whatever moves ends at once, and the map is drawn at rest. */
  private snap(): void {
    if (this.disposed) return;
    this.map.snap();
    this.loop.wake();
  }

  private motion(): MapMotion {
    return this.disposed ? { active: false, shifts: null } : { active: this.map.busy(), shifts: this.map.vanShifts() };
  }

  private resize(width: number, height: number): void {
    if (this.disposed) return;
    this.loop.applySize(width, height);
    this.loop.wake();
  }

  private setSelected(target: InteractableTarget | null): void {
    if (this.disposed) return;
    this.interaction.setSelected(target);
    this.loop.wake();
  }

  private project(target: InteractableTarget): ScreenPoint | null {
    return this.disposed ? null : this.interaction.project(target);
  }

  private projectPoint(point: Vec3Like): ScreenPoint | null {
    return this.disposed ? null : this.rig.project(point);
  }

  /** The tile drawn at a canvas point, found as a hover finds it; null off the canvas, with no map, or once disposed. */
  private tileAt(screen: ScreenPoint): number | null {
    if (this.disposed) return null;
    const { width, height } = this.rig.viewport;
    if (!(screen.x >= 0 && screen.y >= 0 && screen.x <= width && screen.y <= height)) return null;
    const hit = this.map.hitAt(this.rig.screenToGround(screen, this.groundPoint));
    return hit !== null && hit.target.kind === "tile" ? hit.target.tile : null;
  }

  /** The cities' label points projected with the camera as it stands now, those on the canvas only; null before a map. */
  private mapMarks(): MapScreenMarks | null {
    if (this.disposed) return null;
    const marks = this.map.marks();
    if (marks === null) return null;
    const { width, height } = this.rig.viewport;
    const cities: { id: number; at: ScreenPoint }[] = [];
    for (const city of marks.cities) {
      const at = this.rig.project(city.at);
      if (at.x >= 0 && at.x <= width && at.y >= 0 && at.y <= height) cities.push({ id: city.id, at });
    }
    return { cities };
  }

  private resetCamera(): void {
    if (this.disposed) return;
    this.rig.reset();
    this.loop.wake();
  }

  /**
   * A tile brought into view: the camera glides to it, its zoom kept, only when the tile's footing is drawn off the
   * canvas or within SHOW_TILE_MARGIN of its edge. A tile the map lacks, or no map yet: nothing.
   */
  private showTile(tile: number): void {
    if (this.disposed) return;
    const hit = this.map.locate({ kind: "tile", tile });
    if (hit === null) return;
    const at = this.rig.project(hit.at);
    const { width, height } = this.rig.viewport;
    const inside = at.x >= SHOW_TILE_MARGIN && at.x <= width - SHOW_TILE_MARGIN && at.y >= SHOW_TILE_MARGIN && at.y <= height - SHOW_TILE_MARGIN;
    if (inside) return;
    this.rig.focus({ x: hit.at.x, z: hit.at.z });
    this.loop.wake();
  }

  private setPath(tiles: readonly number[] | null): void {
    if (this.disposed) return;
    if (this.map.setPath(tiles)) this.loop.wake();
  }

  private setPaused(paused: boolean): void {
    if (this.disposed) return;
    this.loop.setPaused(paused);
  }

  private stats(): MapWorldStats {
    // The renderer's counts stay readable once it is disposed: that is how a check sees that nothing was left.
    const { render, memory } = this.gpu.renderer.info;
    return {
      quality: this.quality,
      shadows: this.shadows,
      drawCalls: render.calls,
      triangles: render.triangles,
      geometries: memory.geometries,
      textures: memory.textures,
      framesDrawn: this.loop.framesDrawn,
      tiles: this.disposed ? 0 : this.map.tileCount(),
    };
  }

  private loseContext(): void {
    if (this.disposed) return;
    this.gpu.loseContext();
  }

  private restoreContext(): void {
    if (this.disposed) return;
    this.gpu.restoreContext();
  }

  private onFrame(listener: () => void): () => void {
    if (this.disposed) return () => {};
    return this.loop.onFrame(listener);
  }

  private dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    // No frame is requested from here on, nothing can start the loop again, and the canvas is no longer listened to.
    this.loop.dispose();
    this.gpu.disposeStage(this.scene, () => {
      this.runner.stop();
      this.interaction.dispose();
    });
    this.framed = null;
    this.gpu.release();
  }
}

/**
 * Build the map's 3D world on a canvas. The caller owns the canvas element and its CSS size, reports size changes
 * through `resize`, and must call `dispose`. Creating a new world on the same canvas after disposing the old one is
 * supported.
 *
 * Only one world may live at a time, this or the office's: the art kit's caches belong to the module, and disposing
 * a world empties them. The map's mount sees to it for map worlds, by taking the earlier one down first.
 *
 * @throws WorldUnsupportedError when a WebGL 2 context cannot be created.
 */
export const createMapWorld = (
  canvas: HTMLCanvasElement,
  callbacks: WorldCallbacks,
  options: Pick<WorldOptions, "quality" | "reducedMotion"> = {}
): MapWorldHandle => new MapWorld(canvas, callbacks, options).handle;
