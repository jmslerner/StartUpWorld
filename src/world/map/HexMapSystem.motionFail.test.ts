import { afterEach, describe, expect, it, vi } from "vitest";
import type { MapChange, MapScene } from "../types";
import { HexMapSystem } from "./HexMapSystem";
import { HexMotion } from "./HexMotion";
import { drawingOf as drawing } from "./motionKit";
import { handScene } from "./testKit";

// A 12 × 8 map in view from column 0 to 8, a tech valley on (4, 3).
const W = 12;
const H = 8;
const T = (col: number, row = 3): number => col + W * row;

const scene = (units: readonly { seat: number; tile: number }[]): MapScene =>
  handScene({
    width: W,
    height: H,
    fog: (tile) => (tile % W < 9 ? 2 : 0),
    cities: [{ type: "techValley", col: 4, row: 3 }],
    units,
  });

afterEach(() => {
  vi.restoreAllMocks();
});

describe("a rival's move that fails part-way", () => {
  it("is ended where the scene puts it: no van left half drawn, no count left raised, until another scene comes", () => {
    // Two vans before, one after: the second shrinks away as the move plays, drawn past the scene's list.
    const before = scene([
      { seat: 1, tile: T(2) },
      { seat: 2, tile: T(6) },
    ]);
    const after = scene([{ seat: 1, tile: T(3) }]);
    const change: MapChange = { glides: [{ seat: 1, from: T(2), to: T(3) }], pulses: [{ tile: T(4), kind: "campaign" }] };
    const map = new HexMapSystem();
    map.show(before);
    map.show(after, change);
    expect(map.busy()).toBe(true);

    // A frame that writes and then fails: what it wrote is on the meshes, and the system is told.
    const real = HexMotion.prototype.step;
    vi.spyOn(HexMotion.prototype, "step").mockImplementation(function (this: HexMotion, dt: number): boolean {
      real.call(this, dt);
      throw new Error("a frame failed");
    });
    expect(() => map.update(0.1, 0)).toThrow("a frame failed");
    vi.restoreAllMocks();

    // The loop rests, and what it draws is the scene shown, not a frame of the move.
    expect(map.busy()).toBe(false);
    expect(map.vanShifts()).toBeNull();
    const fresh = new HexMapSystem();
    fresh.show(after);
    expect(drawing(map)).toEqual(drawing(fresh));
    map.dispose();
    fresh.dispose();
  });
});
