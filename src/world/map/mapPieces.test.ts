import type * as THREE from "three";
import { describe, expect, it } from "vitest";
import type { MapCityType } from "../types";
import {
  BANNER_TOP,
  CITY_RADIUS,
  CITY_TOP,
  FLAG_WIDTH,
  HEX_SIZE,
  HILLS_TOP,
  TILE_TOP,
  WATER_TOP,
} from "./mapLayout";
import { bannerGeometry, cityGeometry, tileGeometry } from "./mapPieces";

const TYPES = Object.keys(CITY_TOP) as MapCityType[];

const boxOf = (geometry: THREE.BufferGeometry): THREE.Box3 => {
  geometry.computeBoundingBox();
  const box = geometry.boundingBox;
  if (box === null) throw new Error("no bounding box");
  return box;
};

/** The larger of a box's reaches along x and z from the piece's own origin. */
const reach = (box: THREE.Box3): number => Math.max(-box.min.x, box.max.x, -box.min.z, box.max.z);

describe("the map's pieces", () => {
  it("each city piece stands on its tile, within CITY_RADIUS, exactly as tall as CITY_TOP says", () => {
    expect(TYPES).toHaveLength(6);
    for (const type of TYPES) {
      const box = boxOf(cityGeometry(type));
      expect(box.min.y, type).toBeGreaterThanOrEqual(-1e-6);
      expect(Math.abs(box.max.y - CITY_TOP[type]), type).toBeLessThanOrEqual(0.005);
      expect(reach(box), type).toBeLessThanOrEqual(CITY_RADIUS);
    }
  });

  it("the six pieces differ in height by at least 0.1", () => {
    const tops = Object.values(CITY_TOP).sort((a, b) => a - b);
    for (let i = 1; i < tops.length; i++) expect(tops[i] - tops[i - 1]).toBeGreaterThanOrEqual(0.1 - 1e-9);
  });

  it("a tile fits its hex", () => {
    for (const ground of [0, 1, 2] as const) expect(reach(boxOf(tileGeometry(ground))), `ground ${ground}`).toBeLessThanOrEqual(HEX_SIZE);
    const water = boxOf(tileGeometry(0));
    const land = boxOf(tileGeometry(1));
    const hills = boxOf(tileGeometry(2));
    expect(water.min.y).toBeCloseTo(0, 6);
    expect(water.max.y).toBeCloseTo(WATER_TOP, 6);
    expect(land.min.y).toBeCloseTo(0, 6);
    expect(land.max.y).toBeCloseTo(TILE_TOP, 6);
    expect(hills.min.y).toBeCloseTo(0, 6);
    expect(Math.abs(hills.max.y - HILLS_TOP)).toBeLessThanOrEqual(0.005);
    // The mounds stand well inside the hex, so picking at the land's top finds the hills tile under every point of them.
    const position = tileGeometry(2).getAttribute("position");
    let raised = 0;
    for (let i = 0; i < position.count; i++) {
      if (position.getY(i) <= TILE_TOP + 1e-6) continue;
      raised += 1;
      expect(Math.hypot(position.getX(i), position.getZ(i))).toBeLessThanOrEqual(0.28 + 1e-6);
    }
    expect(raised).toBeGreaterThan(0);
  });

  it("a banner is BANNER_TOP tall, its flag flying FLAG_WIDTH toward screen right", () => {
    const box = boxOf(bannerGeometry());
    const far = FLAG_WIDTH * Math.SQRT1_2;
    expect(box.min.y).toBeGreaterThanOrEqual(-1e-6);
    expect(Math.abs(box.max.y - BANNER_TOP)).toBeLessThanOrEqual(0.005);
    expect(Math.abs(box.max.x - far)).toBeLessThanOrEqual(0.005);
    expect(Math.abs(-box.min.z - far)).toBeLessThanOrEqual(0.005);
    expect(box.min.x).toBeGreaterThanOrEqual(-0.045);
    expect(-box.max.z).toBeGreaterThanOrEqual(-0.045);
  });

  it("each piece is baked once", () => {
    expect(cityGeometry("techValley")).toBe(cityGeometry("techValley"));
    for (const ground of [0, 1, 2] as const) expect(tileGeometry(ground)).toBe(tileGeometry(ground));
    expect(bannerGeometry()).toBe(bannerGeometry());
    expect(tileGeometry(1)).not.toBe(tileGeometry(2));
    expect(cityGeometry("techValley")).not.toBe(cityGeometry("offshoreHub"));
  });
});
