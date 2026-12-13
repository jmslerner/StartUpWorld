/**
 * The map world's showTile, in node: the GPU's lifetime and the render loop are faked (no WebGL), as in
 * MapWorld.hover.test.ts; the camera rig, the interaction layer and the map are real. Reduced motion is on, so a
 * glide the world asks for is over at once and the test reads where the camera stands after it: the glide itself is
 * the rig's, and is tested there.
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
/** showTile leaves the camera alone while a tile's footing is drawn this far inside the canvas (MapWorld.ts). */
const MARGIN = 48;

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
  const handle = createMapWorld(canvas, { onHover: () => undefined, onSelect: () => undefined }, { quality: "low", reducedMotion: true });
  const loop = fakes.loops.at(-1);
  if (!loop) throw new Error("no render loop was made");
  /** Six wheel events toward the camera over a point: the camera stops at its nearest. */
  const zoomIn = (at: ScreenPoint): void => {
    for (let n = 0; n < 6; n++) listeners.get("wheel")?.({ deltaY: -240, deltaMode: 0, ctrlKey: false, clientX: at.x, clientY: at.y, preventDefault: () => undefined });
  };
  return { handle, loop, zoomIn };
};

const at = (handle: MapWorldHandle, tile: number): ScreenPoint => {
  const point = handle.project({ kind: "tile", tile });
  if (point === null) throw new Error(`tile ${tile} is not on the map`);
  return { x: point.x, y: point.y };
};

/** How far inside the canvas a point is drawn: negative outside it. */
const inside = (point: ScreenPoint): number => Math.min(point.x, CANVAS.width - point.x, point.y, CANVAS.height - point.y);

/** A world zoomed in on the map's first tile, so that most of the map is off the canvas. */
const zoomed = () => {
  const made = setup();
  made.handle.resize(CANVAS.width, CANVAS.height);
  made.handle.setMap(handScene({ width: WIDTH, height: HEIGHT }));
  made.zoomIn(at(made.handle, 0));
  return made;
};

/** The first tile whose footing is drawn where `wanted` says. */
const tileWhere = (handle: MapWorldHandle, wanted: (depth: number) => boolean): number => {
  for (let tile = 0; tile < TILES; tile++) if (wanted(inside(at(handle, tile)))) return tile;
  throw new Error("no such tile on the canvas");
};

describe("MapWorld: a tile brought into view", () => {
  it("a tile well inside the canvas: nothing moves", () => {
    const { handle, loop } = zoomed();
    const tile = tileWhere(handle, (depth) => depth >= MARGIN + 20);
    const before = at(handle, tile);
    const wakes = loop.wakes;
    handle.showTile(tile);
    expect(at(handle, tile)).toEqual(before);
    expect(loop.wakes).toBe(wakes);
    // With the whole map in view, every tile is: no "Show" moves the camera.
    const whole = setup();
    whole.handle.resize(CANVAS.width, CANVAS.height);
    whole.handle.setMap(handScene({ width: WIDTH, height: HEIGHT }));
    const all = Array.from({ length: TILES }, (_, each) => at(whole.handle, each));
    expect(Math.min(...all.map(inside))).toBeGreaterThanOrEqual(MARGIN);
    for (const each of [0, WIDTH - 1, TILES - WIDTH, TILES - 1, 417]) whole.handle.showTile(each);
    expect(Array.from({ length: TILES }, (_, each) => at(whole.handle, each))).toEqual(all);
    handle.dispose();
    whole.handle.dispose();
  });

  it("a tile off the canvas: the camera goes to it, its zoom kept", () => {
    const { handle, loop } = zoomed();
    const tile = tileWhere(handle, (depth) => depth < -100);
    // The zoom, read as the distance on the canvas between two tiles side by side.
    const apart = (): number => Math.hypot(at(handle, 1).x - at(handle, 0).x, at(handle, 1).y - at(handle, 0).y);
    const zoom = apart();
    const wakes = loop.wakes;
    handle.showTile(tile);
    const after = at(handle, tile);
    // At the middle of the canvas: its footing a little above the ground point the camera looks at.
    expect(Math.abs(after.x - CANVAS.width / 2)).toBeLessThan(1);
    expect(Math.abs(after.y - CANVAS.height / 2)).toBeLessThan(10);
    expect(apart()).toBeCloseTo(zoom, 6);
    // A frame is asked for: the glide is drawn.
    expect(loop.wakes).toBeGreaterThan(wakes);
    // Shown again where it now stands: nothing more moves.
    handle.showTile(tile);
    expect(at(handle, tile)).toEqual(after);
    handle.dispose();
  });

  it("a tile on the canvas but near its edge is brought in too, and one just clear of the margin is not", () => {
    const { handle } = zoomed();
    const near = tileWhere(handle, (depth) => depth >= 0 && depth < MARGIN);
    handle.showTile(near);
    expect(inside(at(handle, near))).toBeGreaterThan(MARGIN + 100);
    // From here, a tile at least the margin inside stays where it is.
    const clear = tileWhere(handle, (depth) => depth >= MARGIN && depth < MARGIN + 40);
    const before = at(handle, clear);
    handle.showTile(clear);
    expect(at(handle, clear)).toEqual(before);
    handle.dispose();
  });

  it("a tile the map lacks, no map yet, or a world disposed: nothing, and no throw", () => {
    const bare = setup();
    bare.handle.resize(CANVAS.width, CANVAS.height);
    const asked = bare.loop.wakes;
    expect(() => bare.handle.showTile(0)).not.toThrow();
    expect(bare.loop.wakes).toBe(asked);
    bare.handle.dispose();

    const { handle, loop } = zoomed();
    const before = Array.from({ length: TILES }, (_, each) => at(handle, each));
    const wakes = loop.wakes;
    for (const odd of [-1, TILES, TILES + 5, 1.5, Number.NaN, Infinity]) expect(() => handle.showTile(odd), String(odd)).not.toThrow();
    expect(Array.from({ length: TILES }, (_, each) => at(handle, each))).toEqual(before);
    expect(loop.wakes).toBe(wakes);
    const far = tileWhere(handle, (depth) => depth < -100);
    handle.dispose();
    expect(() => handle.showTile(far)).not.toThrow();
    expect(loop.wakes).toBe(wakes);
  });
});
