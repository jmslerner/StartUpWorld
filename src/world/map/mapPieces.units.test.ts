import type * as THREE from "three";
import { describe, expect, it } from "vitest";
import type { MapCityType } from "../types";
import { CITY_TOP, FLAG_SIDE, UNIT_LENGTH, UNIT_RADIUS, UNIT_SLOTS, UNIT_TOP, UNIT_WIDTH } from "./mapLayout";
import { bannerGeometry, cityGeometry, unitGeometry } from "./mapPieces";

const boxOf = (geometry: THREE.BufferGeometry): THREE.Box3 => {
  geometry.computeBoundingBox();
  const box = geometry.boundingBox;
  if (box === null) throw new Error("no bounding box");
  return box;
};

/** A point of the ground as a van standing on the origin has it: along its length (FLAG_SIDE), and across it. */
const along = (x: number, z: number): { readonly length: number; readonly width: number } => ({
  length: x * FLAG_SIDE.x + z * FLAG_SIDE.z,
  width: -x * FLAG_SIDE.z + z * FLAG_SIDE.x,
});

describe("the dev teams' piece", () => {
  it("the van stands within UNIT_TOP and its footprint, and fills them", () => {
    const van = unitGeometry();
    const box = boxOf(van);
    // On the ground at its own origin, and no taller than UNIT_TOP: tall enough to be seen, too.
    expect(box.min.y).toBeGreaterThanOrEqual(-1e-6);
    expect(box.min.y).toBeLessThanOrEqual(1e-6);
    expect(box.max.y).toBeLessThanOrEqual(UNIT_TOP + 1e-6);
    expect(box.max.y).toBeGreaterThanOrEqual(UNIT_TOP * 0.9);
    // Every point of it inside the footprint, UNIT_LENGTH along the way the flags fly by UNIT_WIDTH across, and so
    // within UNIT_RADIUS of its axis.
    const position = van.getAttribute("position");
    expect(position.count).toBeGreaterThan(0);
    let longest = 0;
    let widest = 0;
    for (let i = 0; i < position.count; i++) {
      const at = along(position.getX(i), position.getZ(i));
      longest = Math.max(longest, Math.abs(at.length));
      widest = Math.max(widest, Math.abs(at.width));
      expect(Math.hypot(position.getX(i), position.getZ(i))).toBeLessThanOrEqual(UNIT_RADIUS + 1e-6);
    }
    expect(longest).toBeLessThanOrEqual(UNIT_LENGTH / 2 + 1e-6);
    expect(widest).toBeLessThanOrEqual(UNIT_WIDTH / 2 + 1e-6);
    // No smaller than it may be: within a hundredth of the footprint, each way.
    expect(longest).toBeGreaterThanOrEqual(UNIT_LENGTH / 2 - 0.005);
    expect(widest).toBeGreaterThanOrEqual(UNIT_WIDTH / 2 - 0.005);
    // Baked once, under its own key.
    expect(unitGeometry()).toBe(van);
    expect(van).not.toBe(bannerGeometry());
  });

  it("it is longer than it is tall, and taller than it is wide: a van, seen from its side", () => {
    const box = boxOf(unitGeometry());
    expect(UNIT_LENGTH).toBeGreaterThan(box.max.y);
    expect(box.max.y).toBeGreaterThan(UNIT_WIDTH);
  });

  it("its body is built white, so its instance colour is its company's; its wheels and the cab's glass are grey, and draw darker", () => {
    const van = unitGeometry();
    const colour = van.getAttribute("color");
    const position = van.getAttribute("position");
    expect(colour.count).toBe(position.count);
    const top = boxOf(van).max.y;
    let white = 0;
    let grey = 0;
    for (let i = 0; i < colour.count; i++) {
      const rgb = [colour.getX(i), colour.getY(i), colour.getZ(i)];
      const isWhite = rgb.every((channel) => channel === 1);
      if (isWhite) white += 1;
      else {
        grey += 1;
        // A grey, well under white: it draws as a darker shade of the company's colour.
        expect(Math.max(...rgb)).toBeLessThan(0.5);
        expect(Math.max(...rgb) - Math.min(...rgb)).toBeLessThan(0.1);
      }
      // The roof and what stands on the ground: the box is the company's colour to its top, and the tyres are grey.
      if (position.getY(i) > top - 1e-6) expect(isWhite, `point ${i}, on the roof`).toBe(true);
      if (position.getY(i) < 1e-6) expect(isWhite, `point ${i}, on the ground`).toBe(false);
    }
    // Both are there: the body's two boxes, and the four wheels and the cab's glass.
    expect(white).toBeGreaterThan(0);
    expect(grey).toBeGreaterThan(0);
  });

  it("no city's piece reaches into a van's place: none of its points is inside a van's footprint", () => {
    // The pieces stand within CITY_RADIUS of the centre along x and along z, so a corner of one (the offshore hub's quay)
    // reaches farther out than that between the two. A van's place is clear of the pieces as they are built.
    let checked = 0;
    for (const type of Object.keys(CITY_TOP) as MapCityType[]) {
      const position = cityGeometry(type).getAttribute("position");
      for (const [index, slot] of UNIT_SLOTS.entries()) {
        let inside = 0;
        for (let i = 0; i < position.count; i++) {
          const at = along(position.getX(i) - slot.x, position.getZ(i) - slot.z);
          checked += 1;
          if (Math.abs(at.length) <= UNIT_LENGTH / 2 && Math.abs(at.width) <= UNIT_WIDTH / 2) inside += 1;
        }
        expect(inside, `${type}, place ${index}`).toBe(0);
      }
    }
    expect(checked).toBeGreaterThan(1000);
  });
});
