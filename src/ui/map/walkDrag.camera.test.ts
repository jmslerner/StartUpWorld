/**
 * A dev team's chip dragged over the real map world, in node: the GPU's lifetime and the render loop are faked (no
 * WebGL), as in MapWorld.tileAt.test.ts; the camera rig, the interaction layer and the map are real. The drag reads the
 * world through `tileAt` and nothing else, so whatever the drag does, the camera is where it was.
 */
import { describe, expect, it, vi } from "vitest";
import { act, boardTile, TEAMS, teamBoard } from "../../map/testKit";
import type { MapWorldHandle, ScreenPoint } from "../../world/types";
import { handScene } from "../../world/map/testKit";
import { teamFocus } from "./teamFocus";
import { createWalkDrag, type MoveOrder } from "./walkDrag";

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

vi.mock("../../world/core/GpuLifetime", () => ({ GpuLifetime: fakes.GpuLifetime, WorldUnsupportedError: fakes.WorldUnsupportedError }));
vi.mock("../../world/core/RenderLoop", () => ({ RenderLoop: fakes.RenderLoop, qualityGovernor: () => ({}) }));

const { createMapWorld } = await import("../../world/map/MapWorld");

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


describe("MapWorld: a dev team's chip dragged over it", () => {
  const HQ = boardTile(6);
  const NEAR = boardTile(7, 11);
  const UNSEEN = boardTile(30);

  it("a whole drag, dropped, escaped or cancelled, reads this world and never moves its camera", () => {
    const { handle, loop } = setup();
    const board = act(teamBoard(), 0, { kind: "hireUnit", unitKind: "devTeam", cityId: 0 }, 1, TEAMS);
    expect(board.map.grid.width).toBe(WIDTH);
    expect(board.map.grid.height).toBe(HEIGHT);
    const focus = teamFocus(board, HQ, TEAMS);
    const sent: MoveOrder[] = [];
    const drag = createWalkDrag({
      focus: () => focus,
      allowed: () => true,
      tileAt: (x, y) => handle.tileAt({ x, y }),
      over: () => undefined,
      carry: () => undefined,
      send: (order) => void sent.push(order),
    });
    const tiles = [0, 17, 417, HQ, NEAR, TILES - 1];
    const before = tiles.map((tile) => at(handle, tile));
    const wakes = loop.wakes;
    const press = at(handle, HQ);
    const chip = { unit: 1, tile: HQ };
    const mouse = { id: 1, button: 0, kind: "mouse" } as const;

    // Dropped on a tile in reach: the one order, and the camera as it was.
    drag.press(chip, { ...mouse, ...press });
    for (const tile of [HQ + 1, NEAR, UNSEEN, NEAR]) drag.move({ id: 1, ...at(handle, tile) });
    drag.release({ id: 1, ...at(handle, NEAR) });
    expect(sent).toEqual([{ kind: "moveUnit", unit: 1, tile: NEAR }]);

    // Escaped, cancelled and dropped out of reach: no order, and the camera as it was.
    drag.press(chip, { ...mouse, ...press });
    drag.move({ id: 1, ...at(handle, NEAR) });
    drag.key("Escape");
    drag.press(chip, { ...mouse, ...press });
    drag.move({ id: 1, ...at(handle, NEAR) });
    drag.cancel(1);
    drag.press(chip, { ...mouse, ...press });
    drag.release({ id: 1, x: -20, y: -20 });
    drag.press(chip, { ...mouse, ...press });
    drag.release({ id: 1, ...at(handle, UNSEEN) });
    expect(sent).toHaveLength(1);

    expect(tiles.map((tile) => at(handle, tile))).toEqual(before);
    expect(loop.wakes).toBe(wakes);
    handle.dispose();
  });
});
