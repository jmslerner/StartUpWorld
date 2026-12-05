import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { holdWorld, releaseWorld, SECOND_WORLD, takeOverWorld } from "./oneWorld";

let consoleWarn: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  consoleWarn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
});

afterEach(() => {
  // Whatever a test left alive is taken down, so the next one starts with no world.
  takeOverWorld();
  consoleWarn.mockRestore();
});

describe("oneWorld", () => {
  it("taking over runs the live teardown once, with the warning", () => {
    const teardown = vi.fn();
    takeOverWorld();
    expect(consoleWarn).not.toHaveBeenCalled();
    holdWorld(teardown);
    takeOverWorld();
    expect(teardown).toHaveBeenCalledTimes(1);
    expect(consoleWarn.mock.calls).toEqual([[SECOND_WORLD]]);
    // The world taken down is no longer alive: taking over again finds nothing.
    takeOverWorld();
    expect(teardown).toHaveBeenCalledTimes(1);
    expect(consoleWarn).toHaveBeenCalledTimes(1);
  });

  it("a released world is not taken down again", () => {
    const teardown = vi.fn();
    holdWorld(teardown);
    releaseWorld(teardown);
    takeOverWorld();
    expect(teardown).not.toHaveBeenCalled();
    expect(consoleWarn).not.toHaveBeenCalled();
  });

  it("releasing another world's teardown changes nothing", () => {
    const first = vi.fn();
    const second = vi.fn();
    holdWorld(second);
    releaseWorld(first);
    takeOverWorld();
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
    expect(consoleWarn.mock.calls).toEqual([[SECOND_WORLD]]);
  });

  it("speaks mountWorld's words", () => {
    expect(SECOND_WORLD).toBe(
      "[world] A 3D view was mounted while another was still up. Only one can exist at a time, so the earlier one was taken down.",
    );
  });
});
