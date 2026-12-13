import { describe, expect, it } from "vitest";
import { shiftAnchors } from "./teamShift";

const anchors = [
  { x: 1, y: 0.08, z: 2 },
  { x: -3, y: 0.08, z: 4 },
];

describe("the chips under vans that walk", () => {
  it("no van away: the anchors as they are", () => {
    expect(shiftAnchors(anchors, null)).toBe(anchors);
  });

  it("each anchor moves by its van's shift on the ground, and no higher", () => {
    expect(
      shiftAnchors(anchors, [
        { x: -0.5, z: 0.25 },
        { x: 0, z: 0 },
      ]),
    ).toEqual([
      { x: 0.5, y: 0.08, z: 2.25 },
      { x: -3, y: 0.08, z: 4 },
    ]);
  });

  it("shifts of another scene's vans are not applied: a list of another length leaves the anchors alone", () => {
    expect(shiftAnchors(anchors, [{ x: 1, z: 1 }])).toBe(anchors);
    expect(shiftAnchors(anchors, [])).toBe(anchors);
  });

  it("the anchors given are not changed", () => {
    const kept = JSON.stringify(anchors);
    shiftAnchors(anchors, [
      { x: 1, z: 1 },
      { x: 1, z: 1 },
    ]);
    expect(JSON.stringify(anchors)).toBe(kept);
  });
});
