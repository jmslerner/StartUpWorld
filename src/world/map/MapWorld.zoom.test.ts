/**
 * The map world's nearest zoom, in node: the GPU's lifetime and the render loop are faked (no WebGL), as in
 * MapWorld.units.test.ts; the camera rig, the interaction layer and the map are real. The wheel is the player's: its
 * events reach the interaction layer, which zooms the world's own rig, read here through the loop it was handed to.
 */
import { describe, expect, it, vi } from "vitest";
import type { InteractableHit, MapWorldHandle, ScreenPoint } from "../types";
import { handScene } from "./testKit";

interface FakeLoop {
  deps: {
    rig: { readonly zoom: number; setViewport(w: number, h: number): void };
    interaction: { update(dt: number, elapsed: number): void };
  };
}

const fakes = vi.hoisted(() => {
  const loops: FakeLoop[] = [];
  class GpuLifetime {
    readonly renderer = {
      info: { render: { calls: 0, triangles: 0 }, memory: { geometries: 0, textures: 0 } },
    };
    loseContext(): void {}
    restoreContext(): void {}
    disposeStage(_scene: unknown, stopSystems: () => void): void {
      stopSystems();
    }
    release(): void {}
  }
  class WorldUnsupportedError extends Error {}
  class RenderLoop {
    readonly deps: FakeLoop["deps"];
    framesDrawn = 0;
    constructor(deps: FakeLoop["deps"]) {
      this.deps = deps;
      loops.push(this);
    }
    listen(): void {}
    applySize(width: number, height: number): void {
      this.deps.rig.setViewport(width, height);
    }
    start(): void {}
    wake(): void {}
    setPaused(): void {}
    onFrame(): () => void {
      return () => undefined;
    }
    dispose(): void {}
  }
  return { loops, GpuLifetime, WorldUnsupportedError, RenderLoop };
});

vi.mock("../core/GpuLifetime", () => ({ GpuLifetime: fakes.GpuLifetime, WorldUnsupportedError: fakes.WorldUnsupportedError }));
vi.mock("../core/RenderLoop", () => ({ RenderLoop: fakes.RenderLoop, qualityGovernor: () => ({}) }));

const { createMapWorld } = await import("./MapWorld");
const { MAP_ZOOM_MAX } = await import("./mapLayout");
const { ZOOM_MAX, ZOOM_MIN } = await import("../core/CameraRig");

/** A career's map (src/config.ts, MAP_CAREER.map.grid). */
const WIDTH = 36;
const HEIGHT = 25;
/** A tile in the middle of the map: the pan limit is far from it at any zoom. */
const MIDDLE = 12 * WIDTH + 18;
const CANVAS = { width: 1280, height: 800 };
/** More wheel events than the whole way in takes: each brings the camera 1.47 times nearer, or as much farther. */
const MANY = 12;

const setup = () => {
  const listeners = new Map<string, (event: unknown) => void>();
  const canvas = {
    style: { touchAction: "", cursor: "" },
    clientWidth: CANVAS.width,
    clientHeight: CANVAS.height,
    width: CANVAS.width,
    height: CANVAS.height,
    addEventListener: (type: string, listener: (event: unknown) => void) => listeners.set(type, listener),
    removeEventListener: (type: string) => listeners.delete(type),
    getBoundingClientRect: () => ({ left: 0, top: 0, width: CANVAS.width, height: CANVAS.height }),
    setPointerCapture: () => undefined,
  } as unknown as HTMLCanvasElement;
  const hovers: (InteractableHit | null)[] = [];
  const zooms: number[] = [];
  const handle = createMapWorld(
    canvas,
    { onHover: (hit) => hovers.push(hit), onSelect: () => undefined, onZoom: (factor) => zooms.push(factor) },
    { quality: "low", reducedMotion: true }
  );
  const loop = fakes.loops.at(-1);
  if (!loop) throw new Error("no render loop was made");
  handle.resize(CANVAS.width, CANVAS.height);
  handle.setMap(handScene({ width: WIDTH, height: HEIGHT }));
  /** Wheel events over a point: toward the camera (`deltaY` < 0) or away from it. */
  const wheel = (at: ScreenPoint, deltaY: number, times: number): void => {
    for (let n = 0; n < times; n++) listeners.get("wheel")?.({ deltaY, deltaMode: 0, ctrlKey: false, clientX: at.x, clientY: at.y, preventDefault: () => undefined });
  };
  let elapsed = 0;
  /** The pointer brought to a point, and the frame that asks what lies under it. */
  const hoverAt = (at: ScreenPoint): InteractableHit | null => {
    listeners.get("pointermove")?.({ pointerId: 1, pointerType: "mouse", button: 0, clientX: at.x, clientY: at.y });
    elapsed += 0.016;
    loop.deps.interaction.update(0.016, elapsed);
    return hovers.at(-1) ?? null;
  };
  return { handle, rig: loop.deps.rig, zooms, wheel, hoverAt };
};

const at = (handle: MapWorldHandle, tile: number): ScreenPoint => {
  const point = handle.project({ kind: "tile", tile });
  if (point === null) throw new Error(`tile ${tile} is not on the map`);
  return { x: point.x, y: point.y };
};

/** The map's scale on the canvas: how far apart two tiles side by side are drawn, in CSS px. */
const apart = (handle: MapWorldHandle): number => {
  const a = at(handle, MIDDLE);
  const b = at(handle, MIDDLE + 1);
  return Math.hypot(b.x - a.x, b.y - a.y);
};

describe("MapWorld: the map's nearest zoom", () => {
  it("is the map's own, nearer than the office's: a van is small beside a desk", () => {
    expect(MAP_ZOOM_MAX).toBe(8);
    expect(MAP_ZOOM_MAX).toBeGreaterThan(ZOOM_MAX);
  });

  it("the wheel brings the camera MAP_ZOOM_MAX times nearer than the map's frame, and no nearer", () => {
    const { handle, rig, zooms, wheel } = setup();
    expect(rig.zoom).toBe(1);
    const whole = apart(handle);
    const pointer = at(handle, MIDDLE);
    wheel(pointer, -240, MANY);
    expect(rig.zoom).toBe(MAP_ZOOM_MAX);
    expect(apart(handle) / whole).toBeCloseTo(MAP_ZOOM_MAX, 9);
    // What the world told of it: every step that moved the camera, and together the whole way in.
    expect(zooms.reduce((all, factor) => all * factor, 1)).toBeCloseTo(MAP_ZOOM_MAX, 9);
    expect(zooms.length).toBeLessThan(MANY);
    // The tile the wheel turned over is still under the pointer.
    const after = at(handle, MIDDLE);
    expect(after.x).toBeCloseTo(pointer.x, 6);
    expect(after.y).toBeCloseTo(pointer.y, 6);
    // At the limit, one more changes nothing and tells nothing.
    const told = zooms.length;
    wheel(pointer, -240, 1);
    expect(rig.zoom).toBe(MAP_ZOOM_MAX);
    expect(zooms).toHaveLength(told);
    handle.dispose();
  });

  it("from its nearest the wheel brings it back out, as far as any world's camera goes", () => {
    const { handle, rig, wheel } = setup();
    const whole = apart(handle);
    wheel(at(handle, MIDDLE), -240, MANY);
    wheel(at(handle, MIDDLE), 240, MANY * 2);
    expect(rig.zoom).toBe(ZOOM_MIN);
    expect(apart(handle) / whole).toBeCloseTo(ZOOM_MIN, 9);
    handle.resetCamera();
    expect(rig.zoom).toBe(1);
    expect(apart(handle)).toBeCloseTo(whole, 9);
    handle.dispose();
  });

  it("at its nearest a tile is still picked where it is drawn, and its neighbour beside it", () => {
    const { handle, rig, wheel, hoverAt } = setup();
    wheel(at(handle, MIDDLE), -240, MANY);
    expect(rig.zoom).toBe(MAP_ZOOM_MAX);
    for (const tile of [MIDDLE, MIDDLE + 1, MIDDLE - WIDTH]) {
      expect(hoverAt(at(handle, tile))?.target, `tile ${tile}`).toEqual({ kind: "tile", tile });
    }
    handle.dispose();
  });

  it("a tile shown from the nearest zoom keeps it", () => {
    const { handle, rig, wheel } = setup();
    wheel(at(handle, 0), -240, MANY);
    expect(rig.zoom).toBe(MAP_ZOOM_MAX);
    // The far corner is off the canvas from here.
    const corner = WIDTH * HEIGHT - 1;
    const before = at(handle, corner);
    expect(before.x > CANVAS.width || before.y > CANVAS.height).toBe(true);
    handle.showTile(corner);
    expect(rig.zoom).toBe(MAP_ZOOM_MAX);
    expect(Math.abs(at(handle, corner).x - CANVAS.width / 2)).toBeLessThan(1);
    handle.dispose();
  });
});
