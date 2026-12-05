/**
 * The map world's setPath, in node: the GPU's lifetime and the render loop are faked (no WebGL), as in
 * MapWorld.units.test.ts; the camera rig, the interaction layer and the map are real.
 */
import { describe, expect, it, vi } from "vitest";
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

const setup = () => {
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
  const handle = createMapWorld(canvas, { onHover: () => undefined, onSelect: () => undefined }, { quality: "low", reducedMotion: true });
  const loop = fakes.loops.at(-1);
  if (!loop) throw new Error("no render loop was made");
  handle.resize(800, 600);
  handle.setMap(handScene({ width: 20, height: 12 }));
  return { handle, loop };
};

describe("MapWorld: the path", () => {
  it("a path asks for a frame, once for each change, and a path unchanged asks for none", () => {
    const { handle, loop } = setup();
    const wakes = loop.wakes;
    handle.setPath([22, 23, 24]);
    expect(loop.wakes).toBe(wakes + 1);
    // The same path again, and one with nothing new: no frame is drawn for it.
    handle.setPath([22, 23, 24]);
    expect(loop.wakes).toBe(wakes + 1);
    handle.setPath([22, 23]);
    expect(loop.wakes).toBe(wakes + 2);
    handle.setPath(null);
    expect(loop.wakes).toBe(wakes + 3);
    handle.setPath(null);
    handle.setPath([]);
    expect(loop.wakes).toBe(wakes + 3);
    handle.dispose();
  });

  it("a path set on a world taken down does nothing and throws nothing", () => {
    const { handle, loop } = setup();
    handle.dispose();
    const wakes = loop.wakes;
    expect(() => handle.setPath([22, 23])).not.toThrow();
    expect(() => handle.setPath(null)).not.toThrow();
    expect(loop.wakes).toBe(wakes);
  });
});
