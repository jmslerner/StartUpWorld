import { describe, expect, it } from "vitest";
import {
  distance,
  hexToPoint,
  neighbourTiles,
  pointToHex,
  range,
  ring,
  tileDistance,
  tilesWithin,
  toAxial,
  toTile,
} from "./hex";

const W = 36;
const H = 25;
const TILES = W * H;

describe("hex math on the 36 by 25 grid", () => {
  it("distance is symmetric, and 0 only from a hex to itself", () => {
    const probes = [0, 37, 450, 899];
    const tiles = new Set<number>();
    for (const probe of probes) {
      tiles.add(probe);
      for (const next of neighbourTiles(probe, W, H)) tiles.add(next);
    }
    for (const a of tiles) {
      for (const b of tiles) {
        const there = distance(toAxial(a, W), toAxial(b, W));
        expect(there).toBe(distance(toAxial(b, W), toAxial(a, W)));
        expect(there === 0).toBe(a === b);
      }
    }
  });

  it("a ring has 6r hexes and a range of 3 has 37", () => {
    const hex = toAxial(450, W);
    for (let radius = 1; radius <= 5; radius++) {
      const around = ring(hex, radius);
      expect(around.length).toBe(6 * radius);
      for (const other of around) expect(distance(hex, other)).toBe(radius);
      expect(new Set(around.map((h) => `${h.q},${h.r}`)).size).toBe(6 * radius);
    }
    expect(ring(hex, 0)).toEqual([hex]);
    expect(range(hex, 3).length).toBe(37);
  });

  it("offset and axial round-trip every tile", () => {
    for (let tile = 0; tile < TILES; tile++) expect(toTile(toAxial(tile, W), W, H)).toBe(tile);
  });

  it("a point picks its hex back", () => {
    for (let tile = 0; tile < TILES; tile++) {
      const hex = toAxial(tile, W);
      expect(pointToHex(hexToPoint(hex))).toEqual(hex);
      expect(pointToHex(hexToPoint(hex, 7), 7)).toEqual(hex);
    }
  });

  it("a corner tile's neighbours stay on the grid", () => {
    expect(neighbourTiles(0, W, H)).toHaveLength(2);
    const far = neighbourTiles(899, W, H);
    expect(far).toHaveLength(3);
    for (const tile of [...neighbourTiles(0, W, H), ...far]) {
      expect(tile).toBeGreaterThanOrEqual(0);
      expect(tile).toBeLessThanOrEqual(899);
    }
    const inside = neighbourTiles(450, W, H);
    expect(inside).toHaveLength(6);
    for (const tile of inside) expect(tileDistance(450, tile, W)).toBe(1);
  });

  it("tilesWithin clips to the grid", () => {
    const corner = tilesWithin(0, 3, W, H);
    expect(corner.length).toBeLessThan(37);
    for (const tile of corner) {
      expect(tile).toBeGreaterThanOrEqual(0);
      expect(tile).toBeLessThan(TILES);
      expect(tileDistance(0, tile, W)).toBeLessThanOrEqual(3);
    }
    // Every grid tile within 3 of tile 0 is in the list.
    for (let tile = 0; tile < TILES; tile++) {
      expect(corner.includes(tile)).toBe(tileDistance(0, tile, W) <= 3);
    }
    expect(tilesWithin(450, 3, W, H)).toHaveLength(37);
  });

  it("toTile is -1 off the grid", () => {
    expect(toTile({ q: 0, r: -1 }, W, H)).toBe(-1);
    expect(toTile({ q: 0, r: H }, W, H)).toBe(-1);
    expect(toTile({ q: -1, r: 0 }, W, H)).toBe(-1);
    expect(toTile({ q: W, r: 0 }, W, H)).toBe(-1);
    // Row 24 is even: the column 36 is q = 36 - 12.
    expect(toTile({ q: 36 - 12, r: 24 }, W, H)).toBe(-1);
    expect(toTile({ q: 35 - 12, r: 24 }, W, H)).toBe(899);
  });
});
