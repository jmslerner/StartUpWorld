import { describe, expect, it } from "vitest";
import { DRAG_HINT, dragHintFor } from "./walkDrag";

describe("the Orders panel's sentence on dragging", () => {
  it("is said to a mouse or a trackpad, after the sentence it follows", () => {
    expect(dragHintFor(true)).toBe(` ${DRAG_HINT}`);
  });

  it("is not said to a finger, which has no drag: the Move button is its way", () => {
    expect(dragHintFor(false)).toBe("");
  });
});
