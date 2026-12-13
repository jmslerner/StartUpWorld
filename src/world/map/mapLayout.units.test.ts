import { describe, expect, it } from "vitest";
import type { Vec2 } from "../types";
import { ISO_LEAN } from "./hexPicking";
import {
  CITY_RADIUS,
  FLAG_SIDE,
  HQ_SCALE,
  OFFICE_SLOTS,
  UNIT_LENGTH,
  UNIT_RADIUS,
  UNIT_SLOTS,
  UNIT_TOP,
  UNIT_WIDTH,
  mapLayout,
  tileAtPoint,
  tileCentre,
} from "./mapLayout";

/** A banner's foot disc (mapPieces.ts); an HQ's is HQ_SCALE times as wide. */
const FOOT_RADIUS = 0.04;

/** Toward the camera on the ground, (√½, √½): a van's width lies along it, and its length along FLAG_SIDE. */
const TOWARD: Vec2 = { x: -FLAG_SIDE.z, z: FLAG_SIDE.x };

/** A point as a van at `place` has it: along its length, and across it. */
const along = (place: Vec2, point: Vec2): { readonly length: number; readonly width: number } => ({
  length: (point.x - place.x) * FLAG_SIDE.x + (point.z - place.z) * FLAG_SIDE.z,
  width: (point.x - place.x) * TOWARD.x + (point.z - place.z) * TOWARD.z,
});

/** How far a point is from the footprint of a van at `place`: 0 on it. */
const clearOf = (place: Vec2, point: Vec2): number => {
  const at = along(place, point);
  return Math.hypot(Math.max(Math.abs(at.length) - UNIT_LENGTH / 2, 0), Math.max(Math.abs(at.width) - UNIT_WIDTH / 2, 0));
};

/** The four corners of the footprint of a van at `place`. */
const corners = (place: Vec2): Vec2[] =>
  [-1, 1].flatMap((a) =>
    [-1, 1].map((b) => ({
      x: place.x + (a * UNIT_LENGTH * FLAG_SIDE.x) / 2 + (b * UNIT_WIDTH * TOWARD.x) / 2,
      z: place.z + (a * UNIT_LENGTH * FLAG_SIDE.z) / 2 + (b * UNIT_WIDTH * TOWARD.z) / 2,
    })),
  );

describe("the dev teams' places on a tile", () => {
  it("a van's footprint: longer than it is wide, half as large again as the first vans were, and within UNIT_RADIUS of its place", () => {
    expect(UNIT_LENGTH).toBe(0.15);
    expect(UNIT_WIDTH).toBe(0.076);
    expect(UNIT_TOP).toBe(0.14);
    // The first vans were 0.108 long, 0.058 wide and 0.11 tall.
    expect(UNIT_LENGTH / 0.108).toBeGreaterThanOrEqual(1.35);
    expect(UNIT_WIDTH / 0.058).toBeGreaterThanOrEqual(1.3);
    expect(UNIT_TOP / 0.11).toBeGreaterThanOrEqual(1.25);
    // Every corner of the footprint is within UNIT_RADIUS of the place, and UNIT_RADIUS is no more than that asks.
    expect(Math.hypot(UNIT_LENGTH, UNIT_WIDTH) / 2).toBeLessThanOrEqual(UNIT_RADIUS);
    expect(UNIT_RADIUS).toBeLessThanOrEqual(Math.hypot(UNIT_LENGTH, UNIT_WIDTH) / 2 + 0.001);
    expect(TOWARD.x).toBeCloseTo(Math.SQRT1_2, 12);
    expect(TOWARD.z).toBeCloseTo(Math.SQRT1_2, 12);
  });

  it("four places, each in the front half, clear of the city, the banners' feet and one another", () => {
    expect(UNIT_SLOTS).toHaveLength(4);
    for (const [index, slot] of UNIT_SLOTS.entries()) {
      const where = `place ${index}`;
      // The whole van in the half of the tile toward the camera, which looks from (+x, +z).
      for (const corner of corners(slot)) expect(corner.x + corner.z, where).toBeGreaterThan(0);
      // Beside the banners, which stand 0.34 from the centre.
      expect(Math.abs(Math.hypot(slot.x, slot.z) - 0.34), where).toBeLessThanOrEqual(0.05);
      // The whole footprint clear of the city's piece and of every banner's foot, an HQ's too.
      expect(clearOf(slot, { x: 0, z: 0 }), where).toBeGreaterThanOrEqual(CITY_RADIUS);
      for (const office of OFFICE_SLOTS) expect(clearOf(slot, office), where).toBeGreaterThanOrEqual(FOOT_RADIUS * HQ_SCALE);
      // And of the other vans: all stand the same way round, so two are apart when their places are, along or across.
      for (const other of UNIT_SLOTS.slice(index + 1)) {
        const apart = along(slot, other);
        expect(Math.max(Math.abs(apart.length) - UNIT_LENGTH, Math.abs(apart.width) - UNIT_WIDTH), where).toBeGreaterThan(0);
      }
    }
  });

  it("every point of a van lies over its own tile as the ray leans, so the ground picker finds it", () => {
    // The picker finds the ground under a pixel at the land's top. A point of a van `h` above it is drawn at the pixel
    // whose ray meets the land's top ISO_LEAN × h behind the point, away from the camera.
    const layout = mapLayout(36, 25);
    const astray: string[] = [];
    let checked = 0;
    for (let tile = 0; tile < 36 * 25; tile++) {
      const c = tileCentre(layout, tile);
      for (const [index, slot] of UNIT_SLOTS.entries()) {
        for (const [which, corner] of corners(slot).entries()) {
          for (const h of [0, UNIT_TOP / 2, UNIT_TOP]) {
            const under = tileAtPoint(layout, { x: c.x + corner.x - ISO_LEAN.x * h, z: c.z + corner.z - ISO_LEAN.z * h });
            checked += 1;
            if (under !== tile) astray.push(`tile ${tile}, place ${index}, corner ${which}, height ${h}: over ${under}`);
          }
        }
      }
    }
    expect(astray).toEqual([]);
    expect(checked).toBe(36 * 25 * 4 * 4 * 3);
  });
});
