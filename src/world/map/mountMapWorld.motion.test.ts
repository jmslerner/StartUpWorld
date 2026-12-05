import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MapChange, MapScene } from "../types";
import { handScene } from "./testKit";

/** mountMapWorld in node with a faked world, as mountMapWorld.test.ts has it: only what the change's way through needs. */
const fakes = vi.hoisted(() => {
  const handle = {
    setMap: vi.fn<(scene: unknown, change?: unknown) => void>(),
    resize: vi.fn(),
    setSelected: vi.fn(),
    project: vi.fn(() => null),
    projectPoint: vi.fn(() => null),
    mapMarks: vi.fn(() => null),
    resetCamera: vi.fn(),
    setPaused: vi.fn(),
    stats: vi.fn(),
    loseContext: vi.fn(),
    restoreContext: vi.fn(),
    onFrame: vi.fn(() => () => undefined),
    dispose: vi.fn(),
  };
  class WorldUnsupportedError extends Error {}
  const environment = {
    detectQuality: vi.fn(() => "high"),
    prefersReducedMotion: vi.fn(() => false),
    hasFinePointer: vi.fn(() => true),
  };
  return { handle, createMapWorld: vi.fn(() => handle), WorldUnsupportedError, environment };
});

vi.mock("./MapWorld", () => ({ createMapWorld: fakes.createMapWorld, WorldUnsupportedError: fakes.WorldUnsupportedError }));
vi.mock("../ui/environment", () => fakes.environment);

const { createMapStage, mountMapWorld } = await import("./mountMapWorld");
type MapSceneSource = import("./mountMapWorld").MapSceneSource;

class FakeObserver {
  observe(): void {}
  disconnect(): void {}
}

const map = (runId = "1:9x9"): MapScene => handScene({ width: 9, height: 9, runId, units: [{ seat: 1, tile: 12 }] });
const CHANGE: MapChange = { glides: [{ seat: 1, from: 12, to: 13 }], pulses: [] };

/** A scene source that hands its change over once, as the screen's does. */
const sourceOf = (first: MapScene, firstChange?: MapChange) => {
  let current = first;
  let pending: MapChange | undefined = firstChange;
  const listeners = new Set<() => void>();
  const takes: number[] = [];
  const source: MapSceneSource = {
    get: () => current,
    change: () => {
      takes.push(1);
      const change = pending;
      pending = undefined;
      return change;
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
  return {
    source,
    takes,
    set: (next: MapScene, change?: MapChange) => {
      current = next;
      pending = change;
      for (const listener of [...listeners]) listener();
    },
  };
};

beforeEach(() => {
  vi.stubGlobal("window", {});
  vi.stubGlobal("document", { hidden: false, addEventListener: () => undefined, removeEventListener: () => undefined });
  vi.stubGlobal("ResizeObserver", FakeObserver);
  vi.stubGlobal("IntersectionObserver", FakeObserver);
  vi.clearAllMocks();
  fakes.createMapWorld.mockImplementation(() => fakes.handle);
});

afterEach(() => vi.unstubAllGlobals());

const mount = (source: MapSceneSource): (() => void) => mountMapWorld({} as HTMLCanvasElement, { clientWidth: 800, clientHeight: 600 } as HTMLElement, createMapStage(), source);

describe("mountMapWorld: a rival's move", () => {
  it("a change comes to the world with the map it came with, for the run the world is drawing", () => {
    const first = map();
    const { source, set } = sourceOf(first);
    const cleanup = mount(source);
    const second = map();
    set(second, CHANGE);
    expect(fakes.handle.setMap.mock.calls).toEqual([[first], [second, CHANGE]]);
    cleanup();
  });

  it("a map with no change, and another run's map, are drawn as they stand", () => {
    const first = map();
    const { source, set } = sourceOf(first);
    const cleanup = mount(source);
    const plain = map();
    set(plain);
    const other = map("2:9x9");
    set(other, CHANGE);
    expect(fakes.handle.setMap.mock.calls).toEqual([[first], [plain], [other]]);
    cleanup();
  });

  it("a world's first map is drawn as it stands, whatever the source holds: a reloaded view, or a resume", () => {
    const first = map();
    const { source, takes, set } = sourceOf(first, CHANGE);
    const cleanup = mount(source);
    expect(fakes.handle.setMap.mock.calls).toEqual([[first]]);
    // The change was taken, so it is not left to ride on the next map.
    expect(takes).toHaveLength(1);
    const next = map();
    set(next);
    expect(fakes.handle.setMap.mock.calls).toEqual([[first], [next]]);
    cleanup();
  });

  it("the change is asked for once for each map, and the same map again asks for none", () => {
    const first = map();
    const { source, takes, set } = sourceOf(first);
    const cleanup = mount(source);
    const second = map();
    set(second, CHANGE);
    expect(takes).toHaveLength(2);
    set(second, CHANGE);
    expect(takes).toHaveLength(2);
    cleanup();
  });

  it("a source with no change to give is a source as before", () => {
    let current = map();
    const listeners = new Set<() => void>();
    const source: MapSceneSource = {
      get: () => current,
      subscribe: (listener) => {
        listeners.add(listener);
        return () => listeners.delete(listener) && undefined;
      },
    };
    const cleanup = mount(source);
    current = map();
    for (const listener of listeners) listener();
    expect(fakes.handle.setMap).toHaveBeenCalledTimes(2);
    expect(fakes.handle.setMap.mock.calls[1]).toHaveLength(1);
    cleanup();
  });
});
