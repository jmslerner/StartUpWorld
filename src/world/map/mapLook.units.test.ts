import { describe, expect, it } from "vitest";
import { colorDistance, mixColor, STEEL } from "../core/colors";
import { colourOf } from "../market/MarketSystem";
import type { MapGround } from "../types";
import { GROUND_COLOURS, OWNER_TINT, PLAYER_COLOUR, REACH_LIFT, seenColour, tileColour } from "./mapLook";

const GROUNDS: readonly MapGround[] = [0, 1, 2];
/** Only seen, and in view. */
const FOGS = [1, 2] as const;
/** No owner, then each seat's colour on the map, the player's first. */
const tints = (): (number | null)[] => [
  null,
  ...[0, 1, 2, 3].map((seat) => colourOf({ seat, state: seat === 0 ? "player" : "rival" }, PLAYER_COLOUR)),
];

const channels = (colour: number): number[] => [(colour >> 16) & 0xff, (colour >> 8) & 0xff, colour & 0xff];

describe("the reach in the map's look", () => {
  it("the reach brightens every ground, fog and tint", () => {
    expect(REACH_LIFT).toBeGreaterThan(0);
    expect(REACH_LIFT).toBeLessThan(1);
    for (const ground of GROUNDS) {
      for (const fog of FOGS) {
        for (const tint of tints()) {
          const where = `ground ${ground}, fog ${fog}, tint ${tint}`;
          const plain = tileColour(ground, fog, tint);
          const reached = tileColour(ground, fog, tint, true);
          // The tile's own colour, mixed toward white.
          expect(reached, where).toBe(mixColor(plain, 0xffffff, REACH_LIFT));
          const before = channels(plain);
          const after = channels(reached);
          after.forEach((value, index) => expect(value, where).toBeGreaterThanOrEqual(before[index]));
          expect(after[0] + after[1] + after[2], where).toBeGreaterThan(before[0] + before[1] + before[2]);
          // Far enough to be told from the same tile beside it, as the grounds are told apart (mapLook.test.ts).
          expect(colorDistance(plain, reached), where).toBeGreaterThanOrEqual(9);
        }
      }
    }
  });

  it("an unexplored tile stays steel", () => {
    expect(tileColour(3, 0, null, true)).toBe(STEEL);
    expect(tileColour(3, 0, 0xff0000, true)).toBe(STEEL);
    // Whatever its fog says: the ground's code alone keeps it dark.
    expect(tileColour(3, 2, null, true)).toBe(STEEL);
    expect(tileColour(3, 0, null, true)).toBe(tileColour(3, 0, null));
  });

  it("without the reach the colour is as before", () => {
    for (const ground of GROUNDS) {
      for (const tint of tints()) {
        const colour = GROUND_COLOURS[ground];
        const seen = seenColour(colour);
        const inView = tint === null ? colour : mixColor(colour, tint, OWNER_TINT);
        expect(tileColour(ground, 1, tint)).toBe(seen);
        expect(tileColour(ground, 1, tint, false)).toBe(seen);
        expect(tileColour(ground, 2, tint)).toBe(inView);
        expect(tileColour(ground, 2, tint, false)).toBe(inView);
      }
    }
  });
});
