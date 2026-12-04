import type * as THREE from "three";
import { describe, expect, it } from "vitest";
import { UNIT_RADIUS, UNIT_TOP } from "./mapLayout";
import { bannerGeometry, unitGeometry } from "./mapPieces";

const boxOf = (geometry: THREE.BufferGeometry): THREE.Box3 => {
  geometry.computeBoundingBox();
  const box = geometry.boundingBox;
  if (box === null) throw new Error("no bounding box");
  return box;
};

describe("the dev teams' piece", () => {
  it("the van stands within UNIT_TOP and its footprint", () => {
    expect(UNIT_TOP).toBe(0.14);
    expect(UNIT_RADIUS).toBe(0.06);
    const van = unitGeometry();
    const box = boxOf(van);
    // On the ground at its own origin, and no taller than UNIT_TOP: tall enough to be seen, too.
    expect(box.min.y).toBeGreaterThanOrEqual(-1e-6);
    expect(box.min.y).toBeLessThanOrEqual(1e-6);
    expect(box.max.y).toBeLessThanOrEqual(UNIT_TOP + 1e-6);
    expect(box.max.y).toBeGreaterThanOrEqual(UNIT_TOP * 0.75);
    // Its bounding box within 0.06 of its origin along x and z, and every point of it within 0.06 of its axis.
    expect(Math.max(-box.min.x, box.max.x, -box.min.z, box.max.z)).toBeLessThanOrEqual(UNIT_RADIUS + 1e-6);
    const position = van.getAttribute("position");
    expect(position.count).toBeGreaterThan(0);
    for (let i = 0; i < position.count; i++) {
      expect(Math.hypot(position.getX(i), position.getZ(i))).toBeLessThanOrEqual(UNIT_RADIUS + 1e-6);
    }
    // Baked once, under its own key.
    expect(unitGeometry()).toBe(van);
    expect(van).not.toBe(bannerGeometry());
  });

  it("it is built white, so its instance colour is its company's", () => {
    const colour = unitGeometry().getAttribute("color");
    expect(colour.count).toBe(unitGeometry().getAttribute("position").count);
    for (let i = 0; i < colour.count; i++) {
      expect([colour.getX(i), colour.getY(i), colour.getZ(i)]).toEqual([1, 1, 1]);
    }
  });
});
