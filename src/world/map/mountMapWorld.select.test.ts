import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { InteractableHit, InteractableTarget, MapScene, WorldCallbacks } from "../types";
import { handScene } from "./testKit";

/**
 * The map view's selection, as a page hears it and sets it (Phase 4's home-city choice: the player clicks one of the
 * nearby cities). watchMapSelection tells a listener each change of the stage's selection, whoever made it: a tap in
 * the world, the page through the stage's select, a new map clearing it, the view going. MapWorldView's `onSelect`
 * is this, with the stage's select beside each target as the office's `onTap` has it. Found missing in the final
 * review of Phase 3.
 *
 * In node, with the fakes of mountMapWorld.test.ts: the world (WebGL) is faked and the DOM pieces the mount touches
 * are stubbed.
 */
const fakes = vi.hoisted(() => {
  const handle = {
    setMap: vi.fn<(scene: unknown) => void>(),
    resize: vi.fn(),
    setSelected: vi.fn<(target: unknown) => void>(),
    project: vi.fn(() => null),
    projectPoint: vi.fn(() => null),
    mapMarks: vi.fn(() => null),
    resetCamera: vi.fn(),
    setPaused: vi.fn(),
    stats: vi.fn(() => ({ quality: "high", shadows: true, drawCalls: 0, triangles: 0, geometries: 0, textures: 0, framesDrawn: 0, tiles: 0 })),
    loseContext: vi.fn(),
    restoreContext: vi.fn(),
    onFrame: vi.fn(() => () => undefined),
    dispose: vi.fn(),
  };
  class WorldUnsupportedError extends Error {}
  const createMapWorld = vi.fn<(...args: unknown[]) => unknown>(() => handle);
  const environment = {
    detectQuality: vi.fn(() => "high"),
    prefersReducedMotion: vi.fn(() => false),
    hasFinePointer: vi.fn(() => true),
  };
  return { handle, createMapWorld, WorldUnsupportedError, environment };
});

vi.mock("./MapWorld", () => ({ createMapWorld: fakes.createMapWorld, WorldUnsupportedError: fakes.WorldUnsupportedError }));
vi.mock("../ui/environment", () => fakes.environment);

const { createMapStage, mountMapWorld, watchMapSelection } = await import("./mountMapWorld");
type MapStage = import("./mountMapWorld").MapStage;

class Inert {
  observe(): void {}
  disconnect(): void {}
}

const map = (runId: string): MapScene => handScene({ width: 9, height: 9, runId, cities: [{ type: "powerTown", col: 4, row: 4 }] });

const sourceOf = (first: MapScene) => {
  let current = first;
  const listeners = new Set<() => void>();
  return {
    get: () => current,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    set: (next: MapScene) => {
      current = next;
      for (const listener of [...listeners]) listener();
    },
  };
};

const city = (tile: number): InteractableTarget => ({ kind: "tile", tile });
/** What the world reports for a tap on `tile`: a new target object each time, as the picker makes them. */
const tapHit = (tile: number): InteractableHit => ({ target: city(tile), label: `City at ${tile}`, screen: { x: 1, y: 2 } });

let stage: MapStage;
let source: ReturnType<typeof sourceOf>;
let told: (InteractableTarget | null)[];

const mount = (): (() => void) => mountMapWorld({} as HTMLCanvasElement, { clientWidth: 800, clientHeight: 600 } as HTMLElement, stage, source);
const callbacks = (): WorldCallbacks => fakes.createMapWorld.mock.calls.at(-1)?.[1] as WorldCallbacks;

beforeEach(() => {
  vi.stubGlobal("window", {});
  vi.stubGlobal("document", { hidden: false, addEventListener: () => undefined, removeEventListener: () => undefined });
  vi.stubGlobal("ResizeObserver", Inert);
  vi.stubGlobal("IntersectionObserver", Inert);
  vi.clearAllMocks();
  stage = createMapStage();
  source = sourceOf(map("1:9x9"));
  told = [];
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("watchMapSelection", () => {
  it("tells each change of what a tap in the world selected, and not the same target tapped again", () => {
    const teardown = mount();
    const stop = watchMapSelection(stage, (target) => told.push(target));
    expect(told).toEqual([]);
    callbacks().onSelect(tapHit(40));
    expect(told).toEqual([city(40)]);
    // The same city again: no change of selection, nothing told.
    callbacks().onSelect(tapHit(40));
    expect(told).toEqual([city(40)]);
    callbacks().onSelect(tapHit(13));
    callbacks().onSelect(null);
    expect(told).toEqual([city(40), city(13), null]);
    stop();
    teardown();
  });

  it("tells what the page selects through the stage, and the world highlights it", () => {
    const teardown = mount();
    const stop = watchMapSelection(stage, (target) => told.push(target));
    stage.select(city(22));
    expect(fakes.handle.setSelected).toHaveBeenLastCalledWith(city(22));
    expect(told).toEqual([city(22)]);
    stage.select(null);
    expect(fakes.handle.setSelected).toHaveBeenLastCalledWith(null);
    expect(told).toEqual([city(22), null]);
    stop();
    teardown();
  });

  it("a listener that selects from inside its call is told that too, after", () => {
    const teardown = mount();
    // A page that turns any tap into its own choice.
    const stop = watchMapSelection(stage, (target) => {
      told.push(target);
      if (target !== null && target.kind === "tile" && target.tile !== 4) stage.select(city(4));
    });
    callbacks().onSelect(tapHit(40));
    expect(told).toEqual([city(40), city(4)]);
    expect(stage.store.getState().selected).toEqual(city(4));
    stop();
    teardown();
  });

  it("tells null when another map clears the selection", () => {
    const teardown = mount();
    const stop = watchMapSelection(stage, (target) => told.push(target));
    callbacks().onSelect(tapHit(40));
    source.set(map("2:9x9"));
    expect(told).toEqual([city(40), null]);
    stop();
    teardown();
  });

  it("tells null once when the view goes holding a selection, and nothing when it held none", () => {
    const teardown = mount();
    const stop = watchMapSelection(stage, (target) => told.push(target));
    callbacks().onSelect(tapHit(40));
    teardown();
    stop();
    stop();
    expect(told).toEqual([city(40), null]);

    // Stopped before the view goes: the listener is told null by the stop, and nothing after.
    told = [];
    const again = mount();
    const stopAgain = watchMapSelection(stage, (target) => told.push(target));
    callbacks().onSelect(tapHit(13));
    stopAgain();
    again();
    expect(told).toEqual([city(13), null]);

    // Nothing selected: nothing to say.
    told = [];
    const quiet = mount();
    const stopQuiet = watchMapSelection(stage, (target) => told.push(target));
    stopQuiet();
    quiet();
    expect(told).toEqual([]);
  });

  it("starts from what the stage holds: a selection made before the listener came is told at once", () => {
    const teardown = mount();
    stage.select(city(9));
    const stop = watchMapSelection(stage, (target) => told.push(target));
    expect(told).toEqual([city(9)]);
    stop();
    expect(told).toEqual([city(9), null]);
    teardown();
  });
});
