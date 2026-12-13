/**
 * The map world's tileAt, in node: the GPU's lifetime and the render loop are faked (no WebGL), as in
 * MapWorld.units.test.ts; the camera rig, the interaction layer and the map are real. tileAt is how a dev team's chip
 * dragged over the page learns which tile is under the pointer: it must read the picture and nothing else.
 */
import { describe, expect, it, vi } from "vitest";
import type { MapWorldHandle, ScreenPoint } from "../types";
import { handScene } from "./testKit";

const fakes = vi.hoisted(() => {
  const loops: { wakes: number; deps: { rig: { setViewport(w: number, h: number): void } } }[] = [];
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
    wakes = 0;
    constructor(deps: (typeof loops)[number]["deps"]) {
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

const WIDTH = 36;
const HEIGHT = 25;
const TILES = WIDTH * HEIGHT;
const CANVAS = { width: 800, height: 600 };

const setup = (withMap = true) => {
  const canvas = {
    style: { touchAction: "", cursor: "" },
    clientWidth: CANVAS.width,
    clientHeight: CANVAS.height,
    width: CANVAS.width,
    height: CANVAS.height,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: CANVAS.width, height: CANVAS.height }),
    setPointerCapture: () => undefined,
  } as unknown as HTMLCanvasElement;
  const handle = createMapWorld(canvas, { onHover: () => undefined, onSelect: () => undefined }, { quality: "low", reducedMotion: true });
  const loop = fakes.loops.at(-1);
  if (!loop) throw new Error("no render loop was made");
  handle.resize(CANVAS.width, CANVAS.height);
  if (withMap) handle.setMap(handScene({ width: WIDTH, height: HEIGHT }));
  return { handle, loop };
};

const at = (handle: MapWorldHandle, tile: number): ScreenPoint => {
  const point = handle.project({ kind: "tile", tile });
  if (point === null) throw new Error(`tile ${tile} is not on the map`);
  return { x: point.x, y: point.y };
};

describe("MapWorld: the tile under a point", () => {
  it("a tile's own footing, as the map draws it, gives that tile back", () => {
    const { handle } = setup();
    let found = 0;
    for (let tile = 0; tile < TILES; tile++) {
      // The footing's centre is a little above the tile's middle on the canvas, so it is inside the tile it is the footing of.
      expect(handle.tileAt(at(handle, tile)), `tile ${tile}`).toBe(tile);
      found += 1;
    }
    expect(found).toBe(TILES);
    handle.dispose();
  });

  it("a point off the canvas, a point that is no number, no map and a world taken down have no tile", () => {
    const { handle } = setup();
    for (const off of [
      { x: -1, y: 300 },
      { x: 400, y: -1 },
      { x: CANVAS.width + 1, y: 300 },
      { x: 400, y: CANVAS.height + 1 },
      { x: Number.NaN, y: 300 },
      { x: 400, y: Infinity },
    ]) {
      expect(handle.tileAt(off), JSON.stringify(off)).toBeNull();
    }
    const bare = setup(false);
    expect(bare.handle.tileAt({ x: 400, y: 300 })).toBeNull();
    bare.handle.dispose();
    handle.dispose();
    expect(handle.tileAt({ x: 400, y: 300 })).toBeNull();
  });

  it("a point past the map's edge, where the canvas shows no tile, has none", () => {
    const { handle } = setup();
    // The camera frames the whole map with room round it: the canvas's corners are the sky of nothing.
    const corners = [
      { x: 0, y: 0 },
      { x: CANVAS.width, y: 0 },
      { x: 0, y: CANVAS.height },
      { x: CANVAS.width, y: CANVAS.height },
    ];
    expect(corners.filter((corner) => handle.tileAt(corner) === null).length).toBeGreaterThan(0);
    handle.dispose();
  });

  it("reading a tile changes nothing: the camera stays where it is and no frame is asked for", () => {
    const { handle, loop } = setup();
    const probes = [0, 17, 417, TILES - 1].map((tile) => at(handle, tile));
    const wakes = loop.wakes;
    for (let n = 0; n < 200; n++) handle.tileAt({ x: (n * 37) % CANVAS.width, y: (n * 91) % CANVAS.height });
    expect([0, 17, 417, TILES - 1].map((tile) => at(handle, tile))).toEqual(probes);
    expect(loop.wakes).toBe(wakes);
    handle.dispose();
  });
});
