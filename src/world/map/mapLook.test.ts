import { describe, expect, it } from "vitest";
import { C, colorDistance, labOf, mixColor, PHASE_THEMES, STEEL } from "../core/colors";
import { colourOf } from "../market/MarketSystem";
import { CITY_SEEN, GROUND_COLOURS, OWNER_TINT, PLAYER_COLOUR, seenColour, tileColour } from "./mapLook";

const HILLS = 0xbbc79c;
/** The four seats' colours on the map, the player's first. */
const seatColours = (): number[] =>
  [0, 1, 2, 3].map((seat) => colourOf({ seat, state: seat === 0 ? "player" : "rival" }, PLAYER_COLOUR));

describe("the map's look", () => {
  it("an unexplored tile has one colour, whatever its owner", () => {
    expect(tileColour(3, 0, null)).toBe(STEEL);
    expect(tileColour(3, 0, 0xff0000)).toBe(STEEL);
    expect(GROUND_COLOURS[3]).toBe(STEEL);
  });

  it("a tile only seen is dimmed and never tinted", () => {
    expect(tileColour(1, 1, 0xff0000)).toBe(seenColour(C.bone));
    expect(tileColour(1, 1, null)).toBe(seenColour(C.bone));
    expect(tileColour(2, 1, 0xff0000)).toBe(seenColour(HILLS));
    expect(tileColour(0, 1, 0xff0000)).toBe(seenColour(C.water));
    expect(labOf(tileColour(1, 1, 0xff0000))[0]).toBeLessThan(labOf(tileColour(1, 2, null))[0]);
    // A city on a tile only seen is dimmed too.
    expect(labOf(CITY_SEEN)[0]).toBeLessThan(labOf(0xffffff)[0]);
  });

  it("a tile in view is its ground's colour, mixed half-way to its owner's", () => {
    expect(GROUND_COLOURS).toEqual({ 0: C.water, 1: C.bone, 2: HILLS, 3: STEEL });
    expect(OWNER_TINT).toBe(0.5);
    expect(tileColour(0, 2, null)).toBe(C.water);
    expect(tileColour(1, 2, null)).toBe(C.bone);
    expect(tileColour(2, 2, null)).toBe(HILLS);
    expect(tileColour(1, 2, C.blue)).toBe(mixColor(C.bone, C.blue, 0.5));
    expect(tileColour(2, 2, C.red)).toBe(mixColor(HILLS, C.red, 0.5));
  });

  it("each company keeps one colour for the whole career", () => {
    expect(PLAYER_COLOUR).toBe(PHASE_THEMES.classic[0].accents[0]);
    expect(PLAYER_COLOUR).toBe(C.red);
    expect(seatColours()).toEqual([C.red, C.blue, C.leaf, C.purple]);
    // The map takes no era, so no year can change them.
  });

  it("the four companies' tints and the grounds are told apart", () => {
    const named: [string, number][] = [
      ["land", tileColour(1, 2, null)],
      ["hills", tileColour(2, 2, null)],
      ["water", tileColour(0, 2, null)],
      ["steel", STEEL],
      ["seen water", tileColour(0, 1, null)],
      ["seen land", tileColour(1, 1, null)],
      ["seen hills", tileColour(2, 1, null)],
    ];
    const seats = seatColours();
    seats.forEach((colour, seat) => {
      named.push([`seat ${seat} on land`, tileColour(1, 2, colour)]);
      named.push([`seat ${seat} on hills`, tileColour(2, 2, colour)]);
    });
    const close: string[] = [];
    for (let i = 0; i < named.length; i++) {
      for (let j = i + 1; j < named.length; j++) {
        const [a, colourA] = named[i];
        const [b, colourB] = named[j];
        // One seat's tint on land and the same seat's on hills: the same company's, told apart by the ground's shape.
        const sameSeat = a.startsWith("seat") && b.startsWith("seat") && a.split(" ")[1] === b.split(" ")[1];
        if (sameSeat) continue;
        if (colorDistance(colourA, colourB) < 9) close.push(`${a} / ${b}: ${colorDistance(colourA, colourB).toFixed(2)}`);
      }
    }
    expect(close).toEqual([]);
  });
});
