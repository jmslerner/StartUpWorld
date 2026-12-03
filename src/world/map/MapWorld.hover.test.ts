/**
 * The map world's hover across a new map, in node: the GPU's lifetime and the render loop are faked (no WebGL), the
 * rest is real (the camera rig, the lighting, the interaction layer, the map). The loop's frame is driven by hand
 * through the interaction it was given. A pointer resting on a tile whose word changes with the new map (explored
 * now, other ground, another seed's map of the same size) is told the new word on the very next frame.
 */
import { describe, expect, it, vi } from "vitest";
import type { InteractableHit, MapScene } from "../types";
import { MAP_WORDS } from "./mapWords";
import { handScene } from "./testKit";

const fakes = vi.hoisted(() => {
  const loops: { deps: { rig: { setViewport(w: number, h: number): void }; interaction: { update(dt: number, elapsed: number): void } } }[] = [];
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
    readonly deps: (typeof loops)[number]["deps"];
    framesDrawn = 0;
    constructor(deps: (typeof loops)[number]["deps"]) {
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

const SIZE = 9;
const TILE = 4 * SIZE + 4;
/** The same 9 × 9 map, run and layout: only what is known of tile 40, and its ground, differ. */
const scene = (fog: 0 | 2, ground: 1 | 2): MapScene =>
  handScene({ width: SIZE, height: SIZE, runId: "1:9x9", fog: (t) => (t === TILE ? fog : 2), ground: () => ground });

const setup = () => {
  const listeners = new Map<string, (event: unknown) => void>();
  const canvas = {
    style: { touchAction: "", cursor: "" },
    clientWidth: 800,
    clientHeight: 600,
    width: 800,
    height: 600,
    addEventListener: (type: string, listener: (event: unknown) => void) => listeners.set(type, listener),
    removeEventListener: (type: string) => listeners.delete(type),
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }),
    setPointerCapture: () => undefined,
  } as unknown as HTMLCanvasElement;
  const hovers: (InteractableHit | null)[] = [];
  const handle = createMapWorld(canvas, { onHover: (hit) => hovers.push(hit), onSelect: () => undefined }, { quality: "low", reducedMotion: true });
  const loop = fakes.loops.at(-1);
  if (!loop) throw new Error("no render loop was made");
  let elapsed = 0;
  const frame = (dt = 0.016): void => {
    elapsed += dt;
    loop.deps.interaction.update(dt, elapsed);
  };
  const move = (x: number, y: number): void =>
    listeners.get("pointermove")?.({ pointerId: 1, pointerType: "mouse", button: 0, clientX: x, clientY: y });
  return { handle, hovers, frame, move };
};

describe("MapWorld: a resting pointer across a new map", () => {
  it("is told the tile's new word on the next frame", () => {
    const { handle, hovers, frame, move } = setup();
    handle.resize(800, 600);
    handle.setMap(scene(0, 1));
    const at = handle.project({ kind: "tile", tile: TILE });
    if (!at) throw new Error("tile 40 is not on the map");
    move(at.x, at.y);
    frame();
    expect(hovers.at(-1)?.target).toEqual({ kind: "tile", tile: TILE });
    expect(hovers.at(-1)?.label).toBe(MAP_WORDS.ground[3]);
    const told = hovers.length;

    // The next year: tile 40 is explored, and hills.
    handle.setMap(scene(2, 2));
    frame();
    expect(hovers).toHaveLength(told + 1);
    expect(hovers.at(-1)?.target).toEqual({ kind: "tile", tile: TILE });
    expect(hovers.at(-1)?.label).toBe(MAP_WORDS.ground[2]);

    // The same map again: nothing new to tell.
    frame();
    frame(0.3);
    expect(hovers).toHaveLength(told + 1);
    handle.dispose();
  });
});
