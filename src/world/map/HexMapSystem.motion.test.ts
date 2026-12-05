import * as THREE from "three";
import { describe, expect, it, vi } from "vitest";
import type { MapChange, MapScene } from "../types";
import { HexMapSystem } from "./HexMapSystem";
import { HexMotion } from "./HexMotion";
import { TILE_TOP, UNIT_SLOTS, mapLayout, tileAtPoint, tileCentre } from "./mapLayout";
import { GLIDE_HOP, GLIDE_SECONDS, MIN_SCALE, MOTION_SECONDS, PULSE_BOUNCE } from "./mapMotion";
import { drawingOf as drawing } from "./motionKit";
import { handScene } from "./testKit";

// A 12 × 8 map: columns 0 to 8 are in view and columns 9 to 11 are not (unexplored), on every row. A tech valley stands
// on (4, 3) and a finance hub on (6, 1).
const W = 12;
const H = 8;
const T = (col: number, row = 3): number => col + W * row;
const CITY_TILE = T(4, 3);

const LAYOUT = mapLayout(W, H);

interface Spec {
  readonly units?: readonly { seat: number; tile: number }[];
  readonly offices?: readonly { seat: number; cityId: number; hq: boolean }[];
  readonly runId?: string;
}

const scene = ({ units = [], offices = [], runId }: Spec = {}): MapScene =>
  handScene({
    width: W,
    height: H,
    fog: (tile) => (tile % W < 9 ? 2 : 0),
    cities: [
      { type: "techValley", col: 4, row: 3 },
      { type: "financeHub", col: 6, row: 1 },
    ],
    offices,
    units,
    runId,
  });

const NONE: MapChange = { glides: [], pulses: [] };

const shown = (first: MapScene): HexMapSystem => {
  const map = new HexMapSystem();
  map.show(first);
  return map;
};

const meshNamed = (map: HexMapSystem, name: string): THREE.InstancedMesh => {
  const mesh = map.root.getObjectByName(name);
  if (!(mesh instanceof THREE.InstancedMesh)) throw new Error(`no instanced mesh named ${name}`);
  return mesh;
};

const UNITS = "map:units";
const BANNERS = "map:banners";

interface Pose {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** The length of the matrix's first column: how large the piece is drawn. */
  readonly size: number;
}

const poseAt = (mesh: THREE.InstancedMesh, index: number): Pose => {
  const matrix = new THREE.Matrix4();
  mesh.getMatrixAt(index, matrix);
  const e = matrix.elements;
  return { x: e[12], y: e[13], z: e[14], size: Math.hypot(e[0], e[1], e[2]) };
};

/** Where a van stands at a tile's place, as the map draws it at rest. */
const placeOf = (tile: number, slot = 0): { x: number; y: number; z: number } => {
  const c = tileCentre(LAYOUT, tile);
  return { x: c.x + UNIT_SLOTS[slot].x, y: TILE_TOP, z: c.z + UNIT_SLOTS[slot].z };
};

/** The pose is where the tile's place is, to float32's accuracy, at this size. */
const expectPose = (pose: Pose, place: { x: number; y: number; z: number }, size = 1): void => {
  expect(pose.x).toBeCloseTo(place.x, 5);
  expect(pose.y).toBeCloseTo(place.y, 5);
  expect(pose.z).toBeCloseTo(place.z, 5);
  expect(pose.size).toBeCloseTo(size, 5);
};

/** Frames of 1/60 s until the map says it is no longer busy; the seconds played. Fails if it never ends. */
const play = (map: HexMapSystem): number => {
  let seconds = 0;
  for (let frame = 0; frame < 600 && map.busy(); frame++) {
    map.update(1 / 60, seconds);
    seconds += 1 / 60;
  }
  expect(map.busy()).toBe(false);
  return seconds;
};

const casters = (map: HexMapSystem): number => {
  let count = 0;
  map.root.traverseVisible((node) => {
    if ((node as THREE.Mesh).isMesh && node.castShadow) count += 1;
  });
  return count;
};

describe("a rival's move on the hex map", () => {
  it("plain scenes keep busy() false: a scene alone, or with no change given, moves nothing", () => {
    const map = shown(scene({ units: [{ seat: 1, tile: T(2) }] }));
    expect(map.busy()).toBe(false);
    map.show(scene({ units: [{ seat: 1, tile: T(3) }] }));
    expect(map.busy()).toBe(false);
    expect(map.vanShifts()).toBeNull();
    // A change that moves nothing is none.
    map.show(scene({ units: [{ seat: 1, tile: T(3) }] }), NONE);
    expect(map.busy()).toBe(false);
    map.update(1 / 60, 0);
    expect(map.busy()).toBe(false);
    map.dispose();
  });

  it("a walk with both ends in view glides: from its start, by a hopping line, to its end", () => {
    const before = scene({ units: [{ seat: 1, tile: T(2) }] });
    const after = scene({ units: [{ seat: 1, tile: T(3) }] });
    const map = shown(before);
    map.show(after, { glides: [{ seat: 1, from: T(2), to: T(3) }], pulses: [] });
    const vans = meshNamed(map, UNITS);
    expect(map.busy()).toBe(true);
    // At the start it stands where it stood.
    expectPose(poseAt(vans, 0), placeOf(T(2)));
    // At the middle it is half way, a hop above the tile tops.
    map.update(GLIDE_SECONDS / 2, 0);
    const start = placeOf(T(2));
    const end = placeOf(T(3));
    const mid = poseAt(vans, 0);
    expect(mid.x).toBeCloseTo((start.x + end.x) / 2, 5);
    expect(mid.z).toBeCloseTo((start.z + end.z) / 2, 5);
    expect(mid.y).toBeCloseTo(TILE_TOP + GLIDE_HOP, 5);
    expect(mid.size).toBeCloseTo(1, 5);
    expect(map.busy()).toBe(true);
    // At the end it stands where the scene puts it.
    const seconds = play(map);
    expect(seconds).toBeGreaterThan(GLIDE_SECONDS / 2);
    expectPose(poseAt(vans, 0), end);
    map.dispose();
  });

  it("a walk into view starts at the destination: the van comes up in place, where the scene puts it", () => {
    const before = scene();
    const after = scene({ units: [{ seat: 1, tile: T(3) }] });
    const map = shown(before);
    // The walk began out of view: the change holds no glide for it, and no van was there to glide.
    map.show(after, NONE);
    const vans = meshNamed(map, UNITS);
    expect(map.busy()).toBe(true);
    const there = placeOf(T(3));
    expect(vans.count).toBe(1);
    expect(poseAt(vans, 0).x).toBeCloseTo(there.x, 6);
    expect(poseAt(vans, 0).z).toBeCloseTo(there.z, 6);
    expect(poseAt(vans, 0).size).toBeCloseTo(MIN_SCALE, 6);
    // Staying put the whole while, and growing.
    let last = MIN_SCALE;
    for (let frame = 0; frame < 40; frame++) {
      map.update(1 / 60, 0);
      const pose = poseAt(vans, 0);
      expect([pose.x, pose.z]).toEqual([expect.closeTo(there.x, 6), expect.closeTo(there.z, 6)]);
      expect(pose.size).toBeGreaterThanOrEqual(last - 1e-9);
      last = pose.size;
    }
    play(map);
    expectPose(poseAt(vans, 0), there);
    map.dispose();
  });

  it("a walk out of view shrinks the van where it stood and never points at the hidden tile", () => {
    const before = scene({ units: [{ seat: 1, tile: T(3) }] });
    const after = scene();
    const map = shown(before);
    // A glide to the hidden tile 10 is offered, as a change that believed an event alone would offer it: it is not played.
    map.show(after, { glides: [{ seat: 1, from: T(3), to: T(10) }], pulses: [] });
    const vans = meshNamed(map, UNITS);
    expect(map.busy()).toBe(true);
    expect(vans.count).toBe(1);
    expect(vans.visible).toBe(true);
    const there = placeOf(T(3));
    // At every frame the one van drawn stands on its own tile, and shrinks.
    let sized = 1;
    for (let frame = 0; frame < 60 && map.busy(); frame++) {
      const pose = poseAt(vans, 0);
      expect(tileAtPoint(LAYOUT, { x: pose.x, z: pose.z })).toBe(T(3));
      expect(pose.x).toBeCloseTo(there.x, 6);
      expect(pose.z).toBeCloseTo(there.z, 6);
      expect(pose.size).toBeLessThanOrEqual(sized + 1e-9);
      sized = pose.size;
      map.update(1 / 60, 0);
    }
    expect(sized).toBeLessThan(0.5);
    // Over: no van is drawn, as at rest.
    expect(vans.count).toBe(0);
    expect(vans.visible).toBe(false);
    map.dispose();
  });

  it("no frame draws a rival's van on a tile the player cannot see", () => {
    const before = scene({
      units: [
        { seat: 1, tile: T(8) },
        { seat: 2, tile: T(2) },
      ],
    });
    // Seat 1's team walked out of view, to column 10, and seat 2's from out of view to column 5.
    const after = scene({ units: [{ seat: 2, tile: T(5) }] });
    const map = shown(before);
    map.show(after, {
      glides: [
        { seat: 1, from: T(8), to: T(10) },
        { seat: 2, from: T(2), to: T(5) },
      ],
      pulses: [],
    });
    const vans = meshNamed(map, UNITS);
    for (let frame = 0; frame < 60; frame++) {
      for (let index = 0; index < vans.count; index++) {
        const pose = poseAt(vans, index);
        const tile = tileAtPoint(LAYOUT, { x: pose.x, z: pose.z });
        expect(tile % W).toBeLessThan(9);
      }
      map.update(1 / 60, 0);
    }
    map.dispose();
  });

  it("the last frame's matrices equal a fresh show() of the final scene, byte for byte", () => {
    const before = scene({
      units: [
        { seat: 1, tile: T(2) },
        { seat: 1, tile: T(2) },
        { seat: 2, tile: T(5) },
      ],
      offices: [{ seat: 3, cityId: 0, hq: true }],
    });
    const after = scene({
      units: [
        { seat: 1, tile: T(2) },
        { seat: 1, tile: T(3) },
        { seat: 3, tile: T(4) },
      ],
      offices: [
        { seat: 1, cityId: 0, hq: false },
        { seat: 3, cityId: 0, hq: true },
        { seat: 2, cityId: 1, hq: true },
      ],
    });
    const change: MapChange = {
      glides: [{ seat: 1, from: T(2), to: T(3) }],
      pulses: [
        { tile: CITY_TILE, kind: "office" },
        { tile: T(6, 1), kind: "campaign" },
      ],
    };
    const map = shown(before);
    map.show(after, change);
    expect(map.busy()).toBe(true);
    // Mid-way the picture is not the final one.
    map.update(0.1, 0);
    expect(drawing(map)).not.toEqual(drawing(shown(after)));
    const seconds = play(map);
    expect(seconds).toBeLessThanOrEqual(MOTION_SECONDS + 1 / 60 + 1e-9);
    const fresh = shown(after);
    expect(drawing(map)).toEqual(drawing(fresh));
    expect(Object.keys(drawing(map)).sort()).toEqual(Object.keys(drawing(fresh)).sort());
    map.dispose();
    fresh.dispose();
  });

  it("snap() ends it at once, and the map is the final scene at rest", () => {
    const before = scene({ units: [{ seat: 1, tile: T(2) }] });
    const after = scene({ units: [{ seat: 1, tile: T(3) }, { seat: 2, tile: T(1) }] });
    const map = shown(before);
    map.show(after, { glides: [{ seat: 1, from: T(2), to: T(3) }], pulses: [{ tile: CITY_TILE, kind: "campaign" }] });
    map.update(0.1, 0);
    expect(map.busy()).toBe(true);
    map.snap();
    expect(map.busy()).toBe(false);
    expect(map.vanShifts()).toBeNull();
    const fresh = shown(after);
    expect(drawing(map)).toEqual(drawing(fresh));
    // And again, or with nothing moving: no harm.
    map.snap();
    map.update(1 / 60, 0);
    expect(drawing(map)).toEqual(drawing(fresh));
    map.dispose();
    fresh.dispose();
  });

  it("a scene shown while it moves ends it, and is drawn as it stands", () => {
    const map = shown(scene({ units: [{ seat: 1, tile: T(2) }] }));
    map.show(scene({ units: [{ seat: 1, tile: T(3) }] }), { glides: [{ seat: 1, from: T(2), to: T(3) }], pulses: [] });
    map.update(0.1, 0);
    expect(map.busy()).toBe(true);
    const next = scene({ units: [{ seat: 1, tile: T(4) }], offices: [{ seat: 2, cityId: 0, hq: true }] });
    map.show(next);
    expect(map.busy()).toBe(false);
    const fresh = shown(next);
    expect(drawing(map)).toEqual(drawing(fresh));
    map.dispose();
    fresh.dispose();
  });

  it("a second change after the first is begun from the first one's end", () => {
    const first = scene({ units: [{ seat: 1, tile: T(3) }] });
    const second = scene({ units: [{ seat: 1, tile: T(4) }] });
    const map = shown(scene({ units: [{ seat: 1, tile: T(2) }] }));
    map.show(first, { glides: [{ seat: 1, from: T(2), to: T(3) }], pulses: [] });
    map.update(0.1, 0);
    // The next move comes before the last one ended: the van starts where the scene before put it.
    map.show(second, { glides: [{ seat: 1, from: T(3), to: T(4) }], pulses: [] });
    expectPose(poseAt(meshNamed(map, UNITS), 0), placeOf(T(3)));
    play(map);
    expectPose(poseAt(meshNamed(map, UNITS), 0), placeOf(T(4)));
    map.dispose();
  });

  it("reduced motion, another map and a first scene draw as they stand", () => {
    const before = scene({ units: [{ seat: 1, tile: T(2) }] });
    const after = scene({ units: [{ seat: 1, tile: T(3) }] });
    const change: MapChange = { glides: [{ seat: 1, from: T(2), to: T(3) }], pulses: [{ tile: CITY_TILE, kind: "office" }] };

    const still = shown(before);
    still.setReducedMotion(true);
    still.show(after, change);
    expect(still.busy()).toBe(false);
    expect(drawing(still)).toEqual(drawing(shown(after)));

    const other = shown(before);
    other.show(scene({ units: [{ seat: 1, tile: T(3) }], runId: "another map" }), change);
    expect(other.busy()).toBe(false);

    // The first scene of a world has no scene before it to move from.
    const first = new HexMapSystem();
    first.show(after, change);
    expect(first.busy()).toBe(false);
    still.dispose();
    other.dispose();
    first.dispose();
  });

  it("reduced motion switched on mid-motion ends it", () => {
    const map = shown(scene({ units: [{ seat: 1, tile: T(2) }] }));
    map.show(scene({ units: [{ seat: 1, tile: T(3) }] }), { glides: [{ seat: 1, from: T(2), to: T(3) }], pulses: [] });
    expect(map.busy()).toBe(true);
    map.setReducedMotion(true);
    expect(map.busy()).toBe(false);
    map.dispose();
  });

  it("adds no mesh and no caster while it moves: eleven meshes, 23 draw calls at most", () => {
    const before = scene({ units: [{ seat: 1, tile: T(2) }, { seat: 2, tile: T(5) }], offices: [{ seat: 3, cityId: 0, hq: true }] });
    const after = scene({ units: [{ seat: 1, tile: T(3) }, { seat: 3, tile: T(1) }], offices: [{ seat: 1, cityId: 0, hq: false }, { seat: 3, cityId: 0, hq: true }] });
    const map = shown(before);
    const atRest = { meshes: map.meshCount(), casters: casters(map) };
    map.show(after, { glides: [{ seat: 1, from: T(2), to: T(3) }], pulses: [{ tile: CITY_TILE, kind: "office" }] });
    for (let frame = 0; frame < 40; frame++) {
      expect(map.meshCount()).toBeLessThanOrEqual(11);
      expect(map.meshCount() + casters(map) + 4).toBeLessThanOrEqual(23);
      map.update(1 / 60, 0);
    }
    play(map);
    expect({ meshes: map.meshCount(), casters: casters(map) }).toEqual({ meshes: atRest.meshes, casters: atRest.casters });
    map.dispose();
  });

  it("a van that goes as another comes: the mesh holds both while one shrinks and one grows", () => {
    const before = scene({ units: [{ seat: 1, tile: T(3) }] });
    const after = scene({ units: [{ seat: 2, tile: T(4) }] });
    const map = shown(before);
    map.show(after, NONE);
    const vans = meshNamed(map, UNITS);
    expect(vans.count).toBe(2);
    expect(vans.instanceMatrix.count).toBeGreaterThanOrEqual(2);
    // The one drawn first is the scene's, coming up on its tile; the one after it is the one that goes, on its own.
    expect(poseAt(vans, 0).x).toBeCloseTo(placeOf(T(4)).x, 6);
    expect(poseAt(vans, 1).x).toBeCloseTo(placeOf(T(3)).x, 6);
    play(map);
    expect(vans.count).toBe(1);
    expect(drawing(map)).toEqual(drawing(shown(after)));
    map.dispose();
  });

  it("a campaign or an office pulses the city's tile and bounces its piece, then both are as they were", () => {
    const quiet = scene({ offices: [{ seat: 3, cityId: 0, hq: true }] });
    const after = scene({ offices: [{ seat: 3, cityId: 0, hq: true }, { seat: 1, cityId: 0, hq: false }] });
    const map = shown(quiet);
    const terrain = meshNamed(map, "map:land");
    const city = meshNamed(map, "map:city:techValley");
    // The tile's instance in the land mesh: every tile here is land, numbered in tile order.
    const instance = CITY_TILE;
    const read = (index: number): number[] => {
      const c = new THREE.Color();
      terrain.getColorAt(index, c);
      return [c.r, c.g, c.b];
    };
    const base = read(instance);
    const beside = read(instance + 1);
    const size = poseAt(city, 0).size;
    map.show(after, { glides: [], pulses: [{ tile: CITY_TILE, kind: "office" }] });
    // Half way through its time: lighter on every channel, and the piece larger by the bounce.
    map.update(0.04 + 0.23, 0);
    const lit = read(instance);
    expect(lit.every((value, channel) => value >= base[channel])).toBe(true);
    expect(lit.some((value, channel) => value > base[channel] + 0.05)).toBe(true);
    expect(poseAt(city, 0).size).toBeCloseTo(size * (1 + PULSE_BOUNCE), 3);
    // The tile beside it is left alone.
    expect(read(instance + 1)).toEqual(beside);
    play(map);
    expect(read(instance)).toEqual(base);
    expect(poseAt(city, 0).size).toBe(size);
    expect(drawing(map)).toEqual(drawing(shown(after)));
    map.dispose();
  });

  it("each van's shift from its mark, for the chips that hang under them: away while it glides, none after", () => {
    const before = scene({ units: [{ seat: 1, tile: T(2) }, { seat: 3, tile: T(5) }] });
    const after = scene({ units: [{ seat: 1, tile: T(3) }, { seat: 3, tile: T(5) }] });
    const map = shown(before);
    expect(map.vanShifts()).toBeNull();
    map.show(after, { glides: [{ seat: 1, from: T(2), to: T(3) }], pulses: [] });
    // At the start the first van is a whole tile's width behind its mark; the other has not moved.
    const start = placeOf(T(2));
    const end = placeOf(T(3));
    const shifts = map.vanShifts();
    expect(shifts).toHaveLength(2);
    expect(shifts?.[0].x).toBeCloseTo(start.x - end.x, 6);
    expect(shifts?.[0].z).toBeCloseTo(start.z - end.z, 6);
    expect(shifts?.[1]).toEqual({ x: 0, z: 0 });
    map.update(GLIDE_SECONDS / 2, 0);
    expect(map.vanShifts()?.[0].x).toBeCloseTo((start.x - end.x) / 2, 5);
    play(map);
    expect(map.vanShifts()).toBeNull();
    map.dispose();
  });

  it("offices open and close: a banner comes up, one goes, the others slide to their places", () => {
    const one = scene({ offices: [{ seat: 3, cityId: 0, hq: true }] });
    const two = scene({ offices: [{ seat: 1, cityId: 0, hq: false }, { seat: 3, cityId: 0, hq: true }] });
    const map = shown(one);
    map.show(two, NONE);
    const banners = (): THREE.InstancedMesh => meshNamed(map, BANNERS);
    expect(map.busy()).toBe(true);
    expect(banners().count).toBe(2);
    play(map);
    expect(drawing(map)).toEqual(drawing(shown(two)));
    // And back: one banner goes, shrinking; the other slides to the first place.
    map.show(one, NONE);
    expect(banners().count).toBe(2);
    expect(map.busy()).toBe(true);
    play(map);
    expect(banners().count).toBe(1);
    expect(drawing(map)).toEqual(drawing(shown(one)));
    map.dispose();
  });

  it("disposed while it moves: nothing left to play", () => {
    const map = shown(scene({ units: [{ seat: 1, tile: T(2) }] }));
    map.show(scene({ units: [{ seat: 1, tile: T(3) }] }), { glides: [{ seat: 1, from: T(2), to: T(3) }], pulses: [] });
    map.dispose();
    expect(map.busy()).toBe(false);
    expect(() => map.update(1 / 60, 0)).not.toThrow();
    expect(map.vanShifts()).toBeNull();
  });

  it("a motion that fails is dropped: the loop is not kept awake by it, and the next scene is drawn in full", () => {
    const map = shown(scene({ units: [{ seat: 1, tile: T(2) }] }));
    map.show(scene({ units: [{ seat: 1, tile: T(3) }] }), { glides: [{ seat: 1, from: T(2), to: T(3) }], pulses: [] });
    const failing = vi.spyOn(HexMotion.prototype, "step").mockImplementation(() => {
      throw new Error("a frame failed");
    });
    expect(() => map.update(1 / 60, 0)).toThrow("a frame failed");
    failing.mockRestore();
    expect(map.busy()).toBe(false);
    const next = scene({ units: [{ seat: 1, tile: T(4) }] });
    map.show(next);
    expect(drawing(map)).toEqual(drawing(shown(next)));
    map.dispose();
  });

  it("it ends in the frames of a half second at 60 per second, and in a few more at 20", () => {
    for (const step of [1 / 60, 1 / 20, 0.1]) {
      const map = shown(scene({ units: [{ seat: 1, tile: T(2) }] }));
      map.show(scene({ units: [{ seat: 1, tile: T(3) }] }), { glides: [{ seat: 1, from: T(2), to: T(3) }], pulses: [{ tile: CITY_TILE, kind: "campaign" }] });
      let frames = 0;
      while (map.busy() && frames < 100) {
        map.update(step, 0);
        frames += 1;
      }
      expect(map.busy()).toBe(false);
      expect(frames * step).toBeLessThanOrEqual(MOTION_SECONDS + step + 1e-9);
      map.dispose();
    }
  });
});
