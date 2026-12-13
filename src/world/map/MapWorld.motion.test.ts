/**
 * The map world's motion, in node: the GPU's lifetime and the render loop are faked (no WebGL), as in
 * MapWorld.units.test.ts; the camera rig, the interaction layer and the map system are real.
 */
import { describe, expect, it, vi } from "vitest";
import type { MapChange, MapWorldHandle } from "../types";
import { handScene } from "./testKit";

const fakes = vi.hoisted(() => {
  const loops: { wakes: number }[] = [];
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
    framesDrawn = 0;
    wakes = 0;
    readonly deps: { rig: { setViewport(w: number, h: number): void } };
    constructor(deps: { rig: { setViewport(w: number, h: number): void } }) {
      this.deps = deps;
      loops.push(this);
    }
    listen(): void {}
    applySize(width: number, height: number): void {
      this.deps.rig.setViewport(width, height);
    }
    start(): void {}
    wake(): void {
      this.wakes += 1;
    }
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

const W = 12;
const H = 8;
const T = (col: number, row = 3): number => col + W * row;

const scene = (tile: number) => handScene({ width: W, height: H, cities: [{ type: "techValley", col: 4, row: 3 }], units: [{ seat: 1, tile }] });
const GLIDE: MapChange = { glides: [{ seat: 1, from: T(2), to: T(3) }], pulses: [] };

const setup = (reducedMotion = false) => {
  const canvas = {
    style: { touchAction: "", cursor: "" },
    clientWidth: 800,
    clientHeight: 600,
    width: 800,
    height: 600,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }),
    setPointerCapture: () => undefined,
  } as unknown as HTMLCanvasElement;
  const handle = createMapWorld(canvas, { onHover: () => undefined, onSelect: () => undefined }, { quality: "low", reducedMotion });
  const loop = fakes.loops.at(-1);
  if (!loop) throw new Error("no render loop was made");
  return { handle, loop };
};

const motion = (handle: MapWorldHandle) => handle.motion?.() ?? { active: false, shifts: null };

describe("MapWorld: motion", () => {
  it("a map shown with a change moves: the frame loop is asked for, and the motion reports it", () => {
    const { handle, loop } = setup();
    handle.setMap(scene(T(2)));
    expect(motion(handle)).toEqual({ active: false, shifts: null });
    const wakes = loop.wakes;
    handle.setMap(scene(T(3)), GLIDE);
    expect(loop.wakes).toBeGreaterThan(wakes);
    expect(motion(handle).active).toBe(true);
    expect(motion(handle).shifts).toHaveLength(1);
    handle.dispose();
  });

  it("snap() ends it at once and asks for the frame that draws the end", () => {
    const { handle, loop } = setup();
    handle.setMap(scene(T(2)));
    handle.setMap(scene(T(3)), GLIDE);
    const wakes = loop.wakes;
    handle.snap?.();
    expect(motion(handle)).toEqual({ active: false, shifts: null });
    expect(loop.wakes).toBeGreaterThan(wakes);
    handle.dispose();
  });

  it("a map with no change, the first map, and a world under reduced motion move nothing", () => {
    const plain = setup();
    plain.handle.setMap(scene(T(2)), GLIDE);
    expect(motion(plain.handle).active).toBe(false);
    plain.handle.setMap(scene(T(3)));
    expect(motion(plain.handle).active).toBe(false);
    plain.handle.dispose();

    const still = setup(true);
    still.handle.setMap(scene(T(2)));
    still.handle.setMap(scene(T(3)), GLIDE);
    expect(motion(still.handle).active).toBe(false);
    still.handle.dispose();
  });

  it("a disposed world has nothing moving, and snap() and setMap() do nothing", () => {
    const { handle, loop } = setup();
    handle.setMap(scene(T(2)));
    handle.setMap(scene(T(3)), GLIDE);
    handle.dispose();
    const wakes = loop.wakes;
    expect(motion(handle)).toEqual({ active: false, shifts: null });
    expect(() => handle.snap?.()).not.toThrow();
    expect(() => handle.setMap(scene(T(4)), GLIDE)).not.toThrow();
    expect(loop.wakes).toBe(wakes);
  });
});
