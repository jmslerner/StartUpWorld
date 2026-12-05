import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { InteractableHit, MapScene, MapWorldHandle, WorldCallbacks, WorldOptions } from "../types";
import { SHELL_WORDS } from "../ui/shellWords";
import { MAP_WORDS } from "./mapWords";
import { handScene } from "./testKit";

/**
 * mountMapWorld in node, with the fakes of src/world/mountWorld.test.ts: the map's world (WebGL) is faked and the DOM
 * pieces the mount touches (observers, document, window) are stubbed, each keeping count of what is still alive. The
 * stage, the scene source and the device probe's answers are real values.
 */
const fakes = vi.hoisted(() => {
  const makeHandle = () => ({
    setMap: vi.fn<(scene: unknown) => void>(),
    resize: vi.fn(),
    setSelected: vi.fn(),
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
  });
  const handle = makeHandle();
  class WorldUnsupportedError extends Error {}
  const createMapWorld = vi.fn<(...args: unknown[]) => unknown>(() => handle);
  const environment = {
    detectQuality: vi.fn(() => "high"),
    prefersReducedMotion: vi.fn(() => false),
    hasFinePointer: vi.fn(() => true),
  };
  return { handle, makeHandle, createMapWorld, WorldUnsupportedError, environment };
});

vi.mock("./MapWorld", () => ({ createMapWorld: fakes.createMapWorld, WorldUnsupportedError: fakes.WorldUnsupportedError }));
vi.mock("../ui/environment", () => fakes.environment);

const { createMapStage, INITIAL_MAP_STAGE, mountMapWorld, watchMapStage } = await import("./mountMapWorld");
type MapSceneSource = import("./mountMapWorld").MapSceneSource;
type MapStage = import("./mountMapWorld").MapStage;

/** mountWorld.ts's words for a second world mounted while one is up: the map's mount says the same. */
const SECOND_WORLD =
  "[world] A 3D view was mounted while another was still up. Only one can exist at a time, so the earlier one was taken down.";

/** Live DOM resources, so a test can tell what was left behind. */
const live = {
  resizeObservers: new Set<FakeResizeObserver>(),
  intersectionObservers: new Set<FakeIntersectionObserver>(),
  listeners: new Map<string, Set<EventListenerOrEventListenerObject>>(),
  timers: 0,
  frameRequests: 0,
};

class FakeResizeObserver {
  private readonly callback: () => void;
  constructor(callback: () => void) {
    this.callback = callback;
  }
  observe(): void {
    live.resizeObservers.add(this);
  }
  disconnect(): void {
    live.resizeObservers.delete(this);
  }
  fire(): void {
    this.callback();
  }
}

class FakeIntersectionObserver {
  private readonly callback: (entries: Array<{ isIntersecting: boolean }>) => void;
  constructor(callback: (entries: Array<{ isIntersecting: boolean }>) => void) {
    this.callback = callback;
  }
  observe(): void {
    live.intersectionObservers.add(this);
  }
  disconnect(): void {
    live.intersectionObservers.delete(this);
  }
  fire(...visible: boolean[]): void {
    this.callback(visible.map((isIntersecting) => ({ isIntersecting })));
  }
}

const map = (runId = "1:9x9", width = 9): MapScene => handScene({ width, height: 9, runId, cities: [{ type: "powerTown", col: 4, row: 4 }] });

/** A tiny scene source: one value, and listeners that are told when it changes. */
interface Source extends MapSceneSource {
  set(next: MapScene): void;
  listeners: Set<() => void>;
}

const sourceOf = (first: MapScene): Source => {
  let current = first;
  const listeners = new Set<() => void>();
  return {
    listeners,
    get: () => current,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    set: (next) => {
      current = next;
      for (const listener of [...listeners]) listener();
    },
  };
};

const canvas = {} as HTMLCanvasElement;
const viewport = { clientWidth: 800, clientHeight: 600 };
let stage: MapStage;
let source: Source;
let consoleError: ReturnType<typeof vi.spyOn>;
let consoleWarn: ReturnType<typeof vi.spyOn>;

const mount = (): (() => void) => mountMapWorld(canvas, viewport as HTMLElement, stage, source);

/** The callbacks and options the mount handed to createMapWorld, for its latest call. */
const created = (): { callbacks: WorldCallbacks; options: Pick<WorldOptions, "quality" | "reducedMotion"> } => {
  const call = fakes.createMapWorld.mock.calls[fakes.createMapWorld.mock.calls.length - 1];
  return { callbacks: call[1] as WorldCallbacks, options: call[2] as Pick<WorldOptions, "quality" | "reducedMotion"> };
};

const listenerCount = (): number => [...live.listeners.values()].reduce((sum, set) => sum + set.size, 0);

/** Nothing of a mount is left on the page, and nothing reaches its world any more. */
const expectNothingLeft = (handle = fakes.handle): void => {
  expect(handle.dispose).toHaveBeenCalledTimes(1);
  expect([live.resizeObservers.size, live.intersectionObservers.size, listenerCount(), source.listeners.size]).toEqual([0, 0, 0, 0]);
  expect([live.timers, live.frameRequests]).toEqual([0, 0]);
  // No subscription survives: a later map reaches no world.
  const calls = handle.setMap.mock.calls.length;
  source.set(map("later"));
  expect(handle.setMap).toHaveBeenCalledTimes(calls);
  expect(stage.store.getState()).toEqual(INITIAL_MAP_STAGE);
};

beforeEach(() => {
  // The mount itself must set no timer and request no frame; these count any it does.
  vi.stubGlobal("window", {});
  vi.stubGlobal("setTimeout", () => {
    live.timers += 1;
    return 0;
  });
  vi.stubGlobal("setInterval", () => {
    live.timers += 1;
    return 0;
  });
  vi.stubGlobal("requestAnimationFrame", () => {
    live.frameRequests += 1;
    return 0;
  });
  vi.stubGlobal("document", {
    hidden: false,
    addEventListener: (type: string, listener: EventListenerOrEventListenerObject) => {
      if (!live.listeners.has(type)) live.listeners.set(type, new Set());
      live.listeners.get(type)?.add(listener);
    },
    removeEventListener: (type: string, listener: EventListenerOrEventListenerObject) => {
      live.listeners.get(type)?.delete(listener);
    },
  });
  vi.stubGlobal("ResizeObserver", FakeResizeObserver);
  vi.stubGlobal("IntersectionObserver", FakeIntersectionObserver);
  live.resizeObservers.clear();
  live.intersectionObservers.clear();
  live.listeners.clear();
  live.timers = 0;
  live.frameRequests = 0;
  vi.clearAllMocks();
  fakes.createMapWorld.mockImplementation(() => fakes.handle);
  fakes.handle.setMap.mockImplementation(() => undefined);
  fakes.handle.dispose.mockImplementation(() => undefined);
  fakes.environment.detectQuality.mockImplementation(() => "high");
  fakes.environment.prefersReducedMotion.mockImplementation(() => false);
  fakes.environment.hasFinePointer.mockImplementation(() => true);
  stage = createMapStage();
  source = sourceOf(map());
  consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
  consoleWarn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
});

afterEach(() => {
  consoleError.mockRestore();
  consoleWarn.mockRestore();
  vi.unstubAllGlobals();
});

describe("mountMapWorld", () => {
  it("feeds the world its first map, and every later one within the source's own call; the same map again is no change", () => {
    const first = source.get();
    const cleanup = mount();
    expect(stage.store.getState()).toMatchObject({ status: "running", handle: fakes.handle, size: { width: 800, height: 600 } });
    expect(fakes.createMapWorld.mock.calls[0][0]).toBe(canvas);
    expect(created().options).toEqual({ quality: "high", reducedMotion: false });
    expect(fakes.handle.resize).toHaveBeenCalledWith(800, 600);
    expect(fakes.handle.setMap.mock.calls).toEqual([[first]]);

    // Within the source's own call: by the time `set` returns, the world has the new map.
    const second = map("2:9x9");
    let during = -1;
    source.subscribe(() => {
      during = fakes.handle.setMap.mock.calls.length;
    });
    source.set(second);
    expect(fakes.handle.setMap.mock.calls).toEqual([[first], [second]]);
    expect(during).toBe(2);

    // Word of a change with the very same map object is no change.
    source.set(second);
    expect(fakes.handle.setMap).toHaveBeenCalledTimes(2);
    cleanup();
  });

  it("a map of another run clears the selection", () => {
    const cleanup = mount();
    stage.select({ kind: "tile", tile: 40 });
    expect(stage.store.getState().selected).toEqual({ kind: "tile", tile: 40 });
    expect(fakes.handle.setSelected).toHaveBeenLastCalledWith({ kind: "tile", tile: 40 });
    // Another map object of the same run keeps it.
    source.set(map());
    expect(stage.store.getState().selected).toEqual({ kind: "tile", tile: 40 });
    source.set(map("2:12x9", 12));
    expect(stage.store.getState().selected).toBeNull();
    expect(fakes.handle.setSelected).toHaveBeenLastCalledWith(null);
    // Cleared before the new map was handed over.
    const cleared = fakes.handle.setSelected.mock.invocationCallOrder.at(-1) ?? 0;
    const shown = fakes.handle.setMap.mock.invocationCallOrder.at(-1) ?? 0;
    expect(cleared).toBeLessThan(shown);
    cleanup();
  });

  it("a device without WebGL 2 is unsupported, with nothing to take down", () => {
    fakes.createMapWorld.mockImplementation(() => {
      throw new fakes.WorldUnsupportedError("no WebGL 2");
    });
    let cleanup: () => void = () => undefined;
    expect(() => {
      cleanup = mount();
    }).not.toThrow();
    expect(stage.store.getState()).toMatchObject({ status: "unsupported", handle: null });
    expect(consoleError).not.toHaveBeenCalled();
    expect(consoleWarn).not.toHaveBeenCalled();
    expect([live.resizeObservers.size, live.intersectionObservers.size, listenerCount(), source.listeners.size]).toEqual([0, 0, 0, 0]);
    expect(() => source.set(map("2:9x9"))).not.toThrow();
    cleanup();
    expect(stage.store.getState()).toEqual(INITIAL_MAP_STAGE);
    expect(fakes.handle.dispose).not.toHaveBeenCalled();

    // Any other failure to start is a bug worth a line, and still leaves the page standing.
    fakes.createMapWorld.mockImplementation(() => {
      throw new Error("a bug");
    });
    stage = createMapStage();
    const broken = mount();
    expect(stage.store.getState().status).toBe("unsupported");
    expect(consoleError).toHaveBeenCalledTimes(1);
    broken();
    expect(stage.store.getState()).toEqual(INITIAL_MAP_STAGE);
  });

  it("the teardown leaves no observer or listener and the stage at its start; a second call does nothing", () => {
    const cleanup = mount();
    expect([live.resizeObservers.size, live.intersectionObservers.size, listenerCount(), source.listeners.size]).toEqual([1, 1, 1, 1]);
    // While it runs it is sized with its viewport and paused when nobody can see it.
    viewport.clientWidth = 1000;
    [...live.resizeObservers][0].fire();
    expect(fakes.handle.resize).toHaveBeenLastCalledWith(1000, 600);
    [...live.intersectionObservers][0].fire(false);
    expect(fakes.handle.setPaused).toHaveBeenLastCalledWith(true);
    stage.select({ kind: "tile", tile: 3 });

    const { callbacks } = created();
    cleanup();
    expectNothingLeft();
    cleanup();
    cleanup();
    expect(fakes.handle.dispose).toHaveBeenCalledTimes(1);
    expect(consoleError).not.toHaveBeenCalled();
    // Whatever the old world still reports after it is gone changes nothing.
    callbacks.onHover({ target: { kind: "tile", tile: 1 }, label: "Open land", screen: { x: 1, y: 1 } });
    callbacks.onSelect({ target: { kind: "tile", tile: 1 }, label: "Open land", screen: { x: 1, y: 1 } });
    callbacks.onContextLost?.();
    expect(stage.store.getState()).toEqual(INITIAL_MAP_STAGE);
  });

  it("the pointer's hover reaches the stage only with a fine pointer", () => {
    const hit: InteractableHit = { target: { kind: "tile", tile: 12 }, label: "Open land", screen: { x: 10, y: 20 } };
    const cleanup = mount();
    const { callbacks } = created();
    callbacks.onHover(hit);
    expect(stage.store.getState().hover).toBe(hit);
    callbacks.onSelect(hit);
    expect(stage.store.getState().selected).toEqual({ kind: "tile", tile: 12 });
    // A lost context drops the hover, and says so; a restored one says it runs again.
    callbacks.onContextLost?.();
    expect(stage.store.getState()).toMatchObject({ status: "context-lost", hover: null, handle: fakes.handle });
    callbacks.onContextRestored?.();
    expect(stage.store.getState().status).toBe("running");
    cleanup();

    // A finger has no hover: the last thing touched must not stay marked as pointed at.
    fakes.environment.hasFinePointer.mockImplementation(() => false);
    stage = createMapStage();
    const touch = mount();
    created().callbacks.onHover(hit);
    expect(stage.store.getState().hover).toBeNull();
    created().callbacks.onSelect(hit);
    expect(stage.store.getState().selected).toEqual({ kind: "tile", tile: 12 });
    touch();
  });

  it("only one map view lives at a time: a second mount takes down the first", () => {
    const firstStage = stage;
    const firstSource = source;
    const firstCleanup = mount();

    const second = fakes.makeHandle();
    const order: string[] = [];
    fakes.handle.dispose.mockImplementation(() => order.push("first disposed"));
    fakes.createMapWorld.mockImplementation(() => {
      order.push("second created");
      return second;
    });
    stage = createMapStage();
    source = sourceOf(map("2:9x9"));
    const secondCleanup = mount();

    expect(order).toEqual(["first disposed", "second created"]);
    expect(firstStage.store.getState()).toEqual(INITIAL_MAP_STAGE);
    expect(firstSource.listeners.size).toBe(0);
    expect(stage.store.getState()).toMatchObject({ status: "running", handle: second });
    expect(consoleWarn).toHaveBeenCalledTimes(1);
    expect(consoleWarn).toHaveBeenCalledWith(SECOND_WORLD);

    // The first mount's own teardown, arriving late, touches nothing of the second.
    firstCleanup();
    expect(fakes.handle.dispose).toHaveBeenCalledTimes(1);
    expect(second.dispose).not.toHaveBeenCalled();
    expect(stage.store.getState().handle).toBe(second);
    expect([live.resizeObservers.size, live.intersectionObservers.size, listenerCount(), source.listeners.size]).toEqual([1, 1, 1, 1]);

    secondCleanup();
    expectNothingLeft(second as unknown as typeof fakes.handle);
    // With nothing living, a mount is just a mount again.
    consoleWarn.mockClear();
    stage = createMapStage();
    fakes.createMapWorld.mockImplementation(() => fakes.handle);
    mount()();
    expect(consoleWarn).not.toHaveBeenCalled();
  });

  it("the reload button reads as the office's", () => {
    expect(MAP_WORDS.reload).toBe(SHELL_WORDS.reload);
    expect(MAP_WORDS.reload).toBe("Reload 3D view");
  });
});

describe("watchMapStage", () => {
  it("tells of the world and its status as they change, and that it is gone when it stops", () => {
    const seen: Array<{ status: string; handle: MapWorldHandle | null }> = [];
    const stop = watchMapStage(stage, (state) => seen.push(state));
    expect(seen).toEqual([]);
    const cleanup = mount();
    // Hover, selection and size are not the listener's business.
    created().callbacks.onHover({ target: { kind: "tile", tile: 2 }, label: "Water", screen: { x: 0, y: 0 } });
    stage.select({ kind: "tile", tile: 2 });
    created().callbacks.onContextLost?.();
    expect(seen).toEqual([
      { status: "running", handle: fakes.handle },
      { status: "context-lost", handle: fakes.handle },
    ]);
    stop();
    expect(seen.at(-1)).toEqual({ status: "starting", handle: null });
    expect(seen).toHaveLength(3);
    stop();
    cleanup();
    expect(seen).toHaveLength(3);
  });
});
