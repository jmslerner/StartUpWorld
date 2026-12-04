import { describe, expect, it } from "vitest";
import { ISO_LEAN } from "./hexPicking";
import { CITY_RADIUS, HQ_SCALE, OFFICE_SLOTS, UNIT_RADIUS, UNIT_SLOTS, UNIT_TOP, mapLayout, tileAtPoint, tileCentre } from "./mapLayout";

/** A banner's foot disc (mapPieces.ts); an HQ's is HQ_SCALE times as wide. */
const FOOT_RADIUS = 0.04;

describe("the dev teams' places on a tile", () => {
  it("four places, each in the front half, clear of the city and the banners' feet", () => {
    expect(UNIT_SLOTS).toHaveLength(4);
    for (const [index, slot] of UNIT_SLOTS.entries()) {
      const where = `place ${index}`;
      // The half of the tile toward the camera, which looks from (+x, +z).
      expect(slot.x + slot.z, where).toBeGreaterThan(0);
      // About 0.34 from the centre, as the banners are.
      const out = Math.hypot(slot.x, slot.z);
      expect(Math.abs(out - 0.34), where).toBeLessThanOrEqual(0.01);
      // The whole van, UNIT_RADIUS round its place, clear of the city's piece and of every banner's foot, an HQ's too.
      expect(out - UNIT_RADIUS, where).toBeGreaterThanOrEqual(CITY_RADIUS);
      for (const office of OFFICE_SLOTS) {
        const apart = Math.hypot(slot.x - office.x, slot.z - office.z);
        expect(apart - UNIT_RADIUS, where).toBeGreaterThanOrEqual(FOOT_RADIUS * HQ_SCALE);
      }
      // And of the other vans.
      for (const other of UNIT_SLOTS.slice(index + 1)) {
        expect(Math.hypot(slot.x - other.x, slot.z - other.z), where).toBeGreaterThanOrEqual(2 * UNIT_RADIUS);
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
      for (const [index, s] of UNIT_SLOTS.entries()) {
        for (const dx of [-UNIT_RADIUS, UNIT_RADIUS]) {
          for (const dz of [-UNIT_RADIUS, UNIT_RADIUS]) {
            for (const h of [0, UNIT_TOP]) {
              const under = tileAtPoint(layout, { x: c.x + s.x + dx - ISO_LEAN.x * h, z: c.z + s.z + dz - ISO_LEAN.z * h });
              checked += 1;
              if (under !== tile) astray.push(`tile ${tile}, place ${index}, corner (${dx}, ${dz}), height ${h}: over ${under}`);
            }
          }
        }
      }
    }
    expect(astray).toEqual([]);
    expect(checked).toBe(36 * 25 * 4 * 4 * 2);
  });
});
