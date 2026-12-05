/**
 * The two mounts share one guard (core/oneWorld.ts): an office world and a map world are never alive together, since
 * the art kit's caches belong to the module and a world that is disposed empties them under any other. Both worlds are
 * faked and the DOM pieces the mounts touch are stubbed, with the fakes of mountWorld.test.ts and
 * map/mountMapWorld.test.ts.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { handScene } from "./map/testKit";
import type { MapScene, OfficeScene } from "./types";
import { createStage } from "./ui/stage";

const fakes = vi.hoisted(() => {
  const officeHandle = {
    setScene: vi.fn(),
    resize: vi.fn(),
    setPaused: vi.fn(),
    dispose: vi.fn(),
  };
  const mapHandle = {
    setMap: vi.fn(),
    resize: vi.fn(),
    setPaused: vi.fn(),
    dispose: vi.fn(),
  };
  class WorldUnsupportedError extends Error {}
  return {
    officeHandle,
    mapHandle,
    WorldUnsupportedError,
    createWorld: vi.fn(() => officeHandle),
    createMapWorld: vi.fn(() => mapHandle),
    environment: {
      detectQuality: vi.fn(() => "high"),
      prefersReducedMotion: vi.fn(() => false),
      hasFinePointer: vi.fn(() => true),
    },
  };
});

vi.mock("./core/World", () => ({
  createWorld: fakes.createWorld,
  inspectWorld: vi.fn(() => null),
  WorldUnsupportedError: fakes.WorldUnsupportedError,
}));
vi.mock("./map/MapWorld", () => ({ createMapWorld: fakes.createMapWorld, WorldUnsupportedError: fakes.WorldUnsupportedError }));
vi.mock("./ui/environment", () => fakes.environment);

const { mountWorld } = await import("./mountWorld");
const { createMapStage, mountMapWorld } = await import("./map/mountMapWorld");
const { SECOND_WORLD } = await import("./core/oneWorld");

class FakeObserver {
  observe(): void {}
  disconnect(): void {}
}

/** A source that holds one value and never changes. */
const still = <T>(value: T) => ({ get: () => value, subscribe: () => () => undefined });

const officeScene: OfficeScene = {
  runId: "run",
  seed: 7,
  year: 1990,
  office: 1,
  capacity: 9,
  era: "any",
  teams: { product: 3, growth: 2, recruiting: 1 },
  away: 0,
  leaving: 0,
  arriving: 0,
  ending: null,
};
const mapScene: MapScene = handScene({ width: 9, height: 9, runId: "1:9x9", cities: [{ type: "powerTown", col: 4, row: 4 }] });

const canvas = {} as HTMLCanvasElement;
const viewport = { clientWidth: 800, clientHeight: 600 } as HTMLElement;
const mountOffice = (): (() => void) => mountWorld(canvas, viewport, createStage(), still(officeScene));
const mountMap = (): (() => void) => mountMapWorld(canvas, viewport, createMapStage(), still(mapScene));

let consoleWarn: ReturnType<typeof vi.spyOn>;
let consoleError: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  vi.stubGlobal("window", {});
  vi.stubGlobal("document", { hidden: false, addEventListener: () => undefined, removeEventListener: () => undefined });
  vi.stubGlobal("ResizeObserver", FakeObserver);
  vi.stubGlobal("IntersectionObserver", FakeObserver);
  vi.clearAllMocks();
  consoleWarn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
  consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(() => {
  consoleWarn.mockRestore();
  consoleError.mockRestore();
  vi.unstubAllGlobals();
});

describe("one world at a time, office or map", () => {
  it("a map world mounted while an office world is up takes it down, and the other way round", () => {
    const office = mountOffice();
    expect(fakes.officeHandle.dispose).not.toHaveBeenCalled();
    const map = mountMap();
    expect(fakes.officeHandle.dispose).toHaveBeenCalledTimes(1);
    expect(fakes.mapHandle.dispose).not.toHaveBeenCalled();
    expect(consoleWarn.mock.calls).toEqual([[SECOND_WORLD]]);
    // The office's own teardown, called late (its view unmounting), does no harm and takes nothing else down.
    office();
    expect(fakes.officeHandle.dispose).toHaveBeenCalledTimes(1);
    expect(fakes.mapHandle.dispose).not.toHaveBeenCalled();

    const again = mountOffice();
    expect(fakes.mapHandle.dispose).toHaveBeenCalledTimes(1);
    expect(consoleWarn.mock.calls).toEqual([[SECOND_WORLD], [SECOND_WORLD]]);
    map();
    expect(fakes.mapHandle.dispose).toHaveBeenCalledTimes(1);
    again();
    expect(fakes.officeHandle.dispose).toHaveBeenCalledTimes(2);
    expect(consoleError).not.toHaveBeenCalled();
  });

  it("a world taken down by its own view leaves nothing for the next one to take down", () => {
    mountMap()();
    const office = mountOffice();
    expect(consoleWarn).not.toHaveBeenCalled();
    office();
    expect(fakes.mapHandle.dispose).toHaveBeenCalledTimes(1);
    expect(fakes.officeHandle.dispose).toHaveBeenCalledTimes(1);
  });
});
