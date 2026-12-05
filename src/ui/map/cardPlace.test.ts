import { describe, expect, it } from "vitest";
import { CARD_MARGIN, CARD_OFFSET, placeCard, type CardPlace } from "./cardPlace";

interface Size {
  readonly width: number;
  readonly height: number;
}

const BOX: Size = { width: 800, height: 600 };
const CARD: Size = { width: 180, height: 70 };

const place = (x: number, y: number, box: Size = BOX, card: Size = CARD): CardPlace => placeCard({ pointer: { x, y }, card, box });

/** Whether the card at `at` lies wholly inside the box, CARD_MARGIN from each edge. */
const inside = (at: CardPlace, box: Size = BOX, card: Size = CARD): boolean =>
  at.x >= CARD_MARGIN && at.y >= CARD_MARGIN && at.x + card.width <= box.width - CARD_MARGIN && at.y + card.height <= box.height - CARD_MARGIN;

describe("where the hover card goes", () => {
  it("sits down and to the right of the pointer", () => {
    expect(place(300, 200)).toEqual({ x: 300 + CARD_OFFSET.x, y: 200 + CARD_OFFSET.y });
  });

  it("placeCard keeps the card inside the box at all four corners", () => {
    const corners: readonly (readonly [number, number])[] = [
      [0, 0],
      [BOX.width, 0],
      [0, BOX.height],
      [BOX.width, BOX.height],
    ];
    for (const [x, y] of corners) expect(inside(place(x, y)), `at (${x}, ${y})`).toBe(true);
    // And an inch from each, and along every edge.
    for (let x = 0; x <= BOX.width; x += 50) {
      for (const y of [0, 1, 5, BOX.height - 5, BOX.height]) expect(inside(place(x, y)), `at (${x}, ${y})`).toBe(true);
    }
    for (let y = 0; y <= BOX.height; y += 50) {
      for (const x of [0, 1, 5, BOX.width - 5, BOX.width]) expect(inside(place(x, y)), `at (${x}, ${y})`).toBe(true);
    }
  });

  it("flips to the left of the pointer at the right edge, and above it at the bottom edge", () => {
    const right = place(BOX.width - 40, 200);
    expect(right.x).toBe(BOX.width - 40 - CARD_OFFSET.x - CARD.width);
    expect(right.y).toBe(200 + CARD_OFFSET.y);
    const bottom = place(300, BOX.height - 20);
    expect(bottom.x).toBe(300 + CARD_OFFSET.x);
    expect(bottom.y).toBe(BOX.height - 20 - CARD_OFFSET.y - CARD.height);
    const corner = place(BOX.width - 10, BOX.height - 10);
    expect(corner).toEqual({ x: BOX.width - 10 - CARD_OFFSET.x - CARD.width, y: BOX.height - 10 - CARD_OFFSET.y - CARD.height });
  });

  it("does not flip while the card still fits, to the pixel", () => {
    // The last pointer x that keeps the card right of it, CARD_MARGIN inside the right edge.
    const last = BOX.width - CARD_MARGIN - CARD.width - CARD_OFFSET.x;
    expect(place(last, 100).x).toBe(last + CARD_OFFSET.x);
    expect(place(last + 1, 100).x).toBe(last + 1 - CARD_OFFSET.x - CARD.width);
  });

  it("a box too small for the card keeps its top left corner in view", () => {
    const small = { width: 100, height: 40 };
    for (const [x, y] of [
      [0, 0],
      [100, 40],
      [50, 20],
    ] as const) {
      const at = place(x, y, small);
      expect(at.x).toBe(CARD_MARGIN);
      expect(at.y).toBe(CARD_MARGIN);
    }
  });

  it("a pointer outside the box (a late event) still puts the card inside it", () => {
    for (const [x, y] of [
      [-50, -50],
      [BOX.width + 90, BOX.height + 90],
      [BOX.width + 90, -50],
    ] as const) {
      expect(inside(place(x, y))).toBe(true);
    }
  });
});
