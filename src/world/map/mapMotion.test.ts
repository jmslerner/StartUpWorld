import { describe, expect, it } from "vitest";
import type { MapChange, MapScene } from "../types";
import { GLIDE_SECONDS, MIN_SCALE, easeInOut, planMotion, progressOf } from "./mapMotion";
import { handScene } from "./testKit";

// The tiles of a 9 × 9 map: column + 9 × row. Every tile is in view.
const T = (col: number, row = 4): number => col + 9 * row;

/** A map with a city on tile (4, 4) and these vans, by seat and tile, and these offices. */
const scene = (
  units: readonly { seat: number; tile: number }[],
  offices: readonly { seat: number; cityId: number; hq: boolean }[] = [],
  extra: Partial<Parameters<typeof handScene>[0]> = {},
): MapScene =>
  handScene({
    width: 9,
    height: 9,
    cities: [
      { type: "techValley", col: 4, row: 4 },
      { type: "financeHub", col: 6, row: 2 },
      { type: "techValley", col: 1, row: 1 },
    ],
    offices,
    units,
    ...extra,
  });

const NONE: MapChange = { glides: [], pulses: [] };

const unitMoves = (from: MapScene, to: MapScene, change: MapChange) => planMotion(from, to, change)?.pieces.filter((piece) => piece.mesh === "units") ?? [];

describe("how the map's pieces move from one scene to the next", () => {
  it("a glide takes the van that stood at its start to the van that stands at its end", () => {
    const before = scene([
      { seat: 1, tile: T(2) },
      { seat: 3, tile: T(5) },
    ]);
    const after = scene([
      { seat: 1, tile: T(3) },
      { seat: 3, tile: T(5) },
    ]);
    const plan = planMotion(before, after, { glides: [{ seat: 1, from: T(2), to: T(3) }], pulses: [] });
    // Only the van that walked moves: the other stands where it stood.
    expect(plan?.pieces).toEqual([{ mesh: "units", kind: "glide", index: 0, was: 0, delay: 0, seconds: GLIDE_SECONDS }]);
    expect(plan?.leaving).toEqual({ units: 0, banners: 0 });
  });

  it("a van with no glide to it comes up where it stands, a little after the others begin", () => {
    // A hire in view, or a walk from out of view: the scene before holds no van of it.
    const before = scene([{ seat: 3, tile: T(5) }]);
    const after = scene([
      { seat: 1, tile: T(3) },
      { seat: 3, tile: T(5) },
    ]);
    const pieces = unitMoves(before, after, NONE);
    expect(pieces).toHaveLength(1);
    expect(pieces[0]).toMatchObject({ kind: "grow", index: 0, was: null });
    expect(pieces[0].delay).toBeGreaterThan(0);
  });

  it("a van that leaves view is drawn past the scene's list, at the instance it had, and shrinks where it stood", () => {
    const before = scene([
      { seat: 1, tile: T(3) },
      { seat: 3, tile: T(5) },
    ]);
    const after = scene([{ seat: 3, tile: T(5) }]);
    const plan = planMotion(before, after, NONE);
    expect(plan?.leaving).toEqual({ units: 1, banners: 0 });
    expect(plan?.pieces).toEqual([expect.objectContaining({ mesh: "units", kind: "shrink", index: 1, was: 0 })]);
  });

  it("a walk from view to out of view is no glide: the van shrinks at its start and nothing is drawn at the end", () => {
    const before = scene([{ seat: 1, tile: T(3) }]);
    const after = scene([]);
    // The glide that would have been given, if the scene had held the end's van: none is made for a scene that does not.
    const pieces = unitMoves(before, after, { glides: [{ seat: 1, from: T(3), to: T(7) }], pulses: [] });
    expect(pieces.map((piece) => [piece.kind, piece.was])).toEqual([["shrink", 0]]);
  });

  it("a glide the scenes do not bear out is not played", () => {
    const before = scene([{ seat: 1, tile: T(3) }]);
    const after = scene([{ seat: 1, tile: T(3) }]);
    expect(planMotion(before, after, { glides: [{ seat: 1, from: T(3), to: T(6) }], pulses: [] })).toBeNull();
    expect(planMotion(before, after, { glides: [{ seat: 2, from: T(3), to: T(3) }], pulses: [] })).toBeNull();
  });

  it("the van that walked glides and a van that arrived on its tile comes up", () => {
    // The rival's team 1 walks off tile 3; its team 2 arrives from out of view: the tile holds a van of it before and after.
    const before = scene([{ seat: 1, tile: T(3) }]);
    const after = scene([
      { seat: 1, tile: T(3) },
      { seat: 1, tile: T(6) },
    ]);
    const pieces = unitMoves(before, after, { glides: [{ seat: 1, from: T(3), to: T(6) }], pulses: [] });
    expect(pieces.map((piece) => [piece.index, piece.kind, piece.was])).toEqual([
      [1, "glide", 0],
      [0, "grow", null],
    ]);
  });

  it("vans that keep their tile and change their place on it slide", () => {
    // The rival of seat 1 arrives on a tile where seat 3 stood: by seat, seat 3's van takes the second place.
    const before = scene([{ seat: 3, tile: T(5) }]);
    const after = scene([
      { seat: 1, tile: T(5) },
      { seat: 3, tile: T(5) },
    ]);
    const pieces = unitMoves(before, after, NONE);
    expect(pieces.map((piece) => [piece.index, piece.kind, piece.was])).toEqual([
      [1, "slide", 0],
      [0, "grow", null],
    ]);
  });

  it("two vans of a seat on a tile: the one that walked is the one that glides", () => {
    const before = scene([
      { seat: 1, tile: T(3) },
      { seat: 1, tile: T(3) },
    ]);
    const after = scene([
      { seat: 1, tile: T(3) },
      { seat: 1, tile: T(4) },
    ]);
    const plan = planMotion(before, after, { glides: [{ seat: 1, from: T(3), to: T(4) }], pulses: [] });
    // The one at the second place leaves; the one at the first stays.
    expect(plan?.pieces).toEqual([expect.objectContaining({ kind: "glide", was: 1, index: 1 })]);
  });

  it("an office opened comes up and one closed shrinks away, each drawn as its mesh's instance", () => {
    const opened = scene([], [{ seat: 3, cityId: 0, hq: true }]);
    const both = scene(
      [],
      [
        { seat: 1, cityId: 0, hq: false },
        { seat: 3, cityId: 0, hq: true },
      ],
    );
    // Seat 1's banner takes the first place on the city by seat, and seat 3's moves to the second.
    const added = planMotion(opened, both, NONE)?.pieces ?? [];
    expect(added.map((piece) => [piece.mesh, piece.index, piece.kind, piece.was])).toEqual([
      ["banners", 1, "slide", 0],
      ["banners", 0, "grow", null],
    ]);
    const closed = planMotion(both, opened, NONE);
    expect(closed?.leaving).toEqual({ units: 0, banners: 1 });
    expect(closed?.pieces.map((piece) => [piece.index, piece.kind, piece.was])).toEqual([
      [0, "slide", 1],
      [1, "shrink", 0],
    ]);
  });

  it("a pulse names its tile's mesh and instance, and its city's", () => {
    const before = scene([]);
    // Cities in order: a tech valley, a finance hub, a tech valley: the third is the second tech valley.
    const plan = planMotion(before, { ...before }, {
      glides: [],
      pulses: [
        { tile: T(1, 1), kind: "campaign" },
        { tile: T(6, 2), kind: "office" },
      ],
    });
    expect(plan?.pulses).toEqual([
      expect.objectContaining({ tile: T(1, 1), kind: "campaign", terrain: 1, city: { type: "techValley", index: 1 } }),
      expect.objectContaining({ tile: T(6, 2), kind: "office", terrain: 1, city: { type: "financeHub", index: 0 } }),
    ]);
  });

  it("a pulse on water or hills names that mesh, and one with no city has none to bounce; one off the map is not played", () => {
    const before = scene([], [], { ground: (tile) => (tile === T(1, 1) ? 2 : tile === T(0, 0) ? 0 : 1) });
    const plan = planMotion(before, { ...before }, {
      glides: [],
      pulses: [
        { tile: T(1, 1), kind: "office" },
        { tile: T(0, 0), kind: "campaign" },
        { tile: 9 * 9 + 3, kind: "campaign" },
        { tile: -1, kind: "campaign" },
      ],
    });
    expect(plan?.pulses.map((pulse) => [pulse.tile, pulse.terrain])).toEqual([
      [T(1, 1), 2],
      [T(0, 0), 0],
    ]);
    expect(plan?.pulses[1].city).toBeNull();
  });

  it("all of it is over in half a second: well inside a rival's strip of 0.9", () => {
    const before = scene([{ seat: 1, tile: T(3) }]);
    const after = scene([
      { seat: 1, tile: T(6) },
      { seat: 2, tile: T(2) },
    ], [{ seat: 3, cityId: 0, hq: true }]);
    const plan = planMotion(before, after, { glides: [{ seat: 1, from: T(3), to: T(6) }], pulses: [{ tile: T(4), kind: "office" }] });
    expect(plan?.seconds).toBeGreaterThan(GLIDE_SECONDS - 1e-9);
    expect(plan?.seconds).toBeLessThanOrEqual(0.5);
    for (const piece of plan?.pieces ?? []) expect(piece.delay + piece.seconds).toBeLessThanOrEqual(plan?.seconds ?? 0);
  });

  it("nothing to move, or another map, gives no plan", () => {
    const one = scene([{ seat: 1, tile: T(3) }]);
    expect(planMotion(one, one, NONE)).toBeNull();
    expect(planMotion(one, { ...one }, NONE)).toBeNull();
    const other = scene([{ seat: 1, tile: T(4) }], [], { runId: "another" });
    expect(planMotion(one, other, { glides: [{ seat: 1, from: T(3), to: T(4) }], pulses: [] })).toBeNull();
    expect(planMotion(one, scene([], [], { width: 8, height: 9 }), NONE)).toBeNull();
  });

  it("it is the same plan every time, and the scenes are left as they were", () => {
    const before = scene([{ seat: 1, tile: T(3) }]);
    const after = scene([{ seat: 1, tile: T(4) }, { seat: 2, tile: T(1) }]);
    const change: MapChange = { glides: [{ seat: 1, from: T(3), to: T(4) }], pulses: [{ tile: T(4), kind: "campaign" }] };
    const kept = JSON.stringify([before.units, after.units, change]);
    const first = planMotion(before, after, change);
    expect(planMotion(before, after, change)).toEqual(first);
    expect(JSON.stringify([before.units, after.units, change])).toBe(kept);
  });
});

describe("the timing of a piece", () => {
  it("progress runs 0 to 1 over its seconds after its delay, and holds at both ends", () => {
    expect(progressOf(0, 0.1, 0.2)).toBe(0);
    expect(progressOf(0.1, 0.1, 0.2)).toBe(0);
    expect(progressOf(0.2, 0.1, 0.2)).toBeCloseTo(0.5, 12);
    expect(progressOf(0.4, 0.1, 0.2)).toBe(1);
    expect(progressOf(9, 0.1, 0.2)).toBe(1);
  });

  it("the ease starts and ends at rest and is the middle at the middle", () => {
    expect(easeInOut(0)).toBe(0);
    expect(easeInOut(1)).toBe(1);
    expect(easeInOut(0.5)).toBe(0.5);
    expect(easeInOut(0.25)).toBeLessThan(0.25);
    expect(easeInOut(0.75)).toBeGreaterThan(0.75);
  });

  it("a piece never shrinks to nothing: a matrix of no size cannot be lit", () => {
    expect(MIN_SCALE).toBeGreaterThan(0);
    expect(MIN_SCALE).toBeLessThan(0.1);
  });
});
