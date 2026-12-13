import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { C, STEEL } from "../core/colors";
import type { MapGround } from "../types";
import { PATH_COLOUR, PLAYER_COLOUR, REACH_LIFT, tileColour } from "./mapLook";

const hsl = (colour: number): { h: number; s: number; l: number } => new THREE.Color(colour).getHSL({ h: 0, s: 0, l: 0 });
/** The gap between two colours' hues, in degrees, 0 to 180. */
const apart = (a: number, b: number): number => {
  const d = Math.abs(hsl(a).h * 360 - hsl(b).h * 360) % 360;
  return Math.min(d, 360 - d);
};

const DRY: readonly MapGround[] = [1, 2];
/** Every colour a company's tile is tinted with: the player's, and each of the rivals'. */
const OWNERS: readonly (number | null)[] = [null, PLAYER_COLOUR, C.blue, C.coral, C.leaf, C.purple, C.yellow, C.teal];

describe("the path's colour", () => {
  it("a tile on no path is coloured as it was, with or without the reach", () => {
    for (const ground of [0, 1, 2, 3] as const) {
      for (const fog of [0, 1, 2]) {
        for (const owner of [null, PLAYER_COLOUR, C.blue]) {
          expect(tileColour(ground, fog, owner, false, false)).toBe(tileColour(ground, fog, owner));
          expect(tileColour(ground, fog, owner, true, false)).toBe(tileColour(ground, fog, owner, true));
        }
      }
    }
  });

  it("a path tile is a hue apart from the reach's lightening, which keeps the tile's own hue", () => {
    for (const ground of DRY) {
      for (const fog of [1, 2]) {
        // The ground and the player's own tint: the lightened tile is warm, and the path is not.
        for (const owner of fog === 2 ? [null, PLAYER_COLOUR] : [null]) {
          const reach = tileColour(ground, fog, owner, true);
          const path = tileColour(ground, fog, owner, true, true);
          expect(apart(path, reach), `ground ${ground} fog ${fog} owner ${owner}`).toBeGreaterThanOrEqual(45);
        }
      }
    }
  });

  it("a path tile is never mistaken for a lightened one, whichever company's colour the tile wears", () => {
    for (const ground of DRY) {
      for (const fog of [1, 2]) {
        for (const owner of fog === 2 ? OWNERS : [null]) {
          const reach = tileColour(ground, fog, owner, true);
          const path = tileColour(ground, fog, owner, true, true);
          const where = `ground ${ground} fog ${fog} owner ${owner}`;
          expect(path, where).not.toBe(reach);
          // The lightening is toward white: a paler tile of the same hue. The path is the darker colour, by a margin,
          expect(hsl(reach).l - hsl(path).l, where).toBeGreaterThanOrEqual(0.05);
          // and either another hue, or (a tile tinted with a violet of its own) a far stronger colour than the pastel.
          expect(apart(path, reach) >= 45 || hsl(path).s - hsl(reach).s >= 0.25, where).toBe(true);
        }
      }
    }
  });

  it("a path tile is distinct without the reach too, and keeps the path colour's hue", () => {
    for (const ground of DRY) {
      const plain = tileColour(ground, 2, null);
      const path = tileColour(ground, 2, null, false, true);
      expect(path).not.toBe(plain);
      expect(apart(path, PATH_COLOUR)).toBeLessThan(25);
    }
    // The lift still names its own number: the path adds a colour, it does not change the reach's.
    expect(REACH_LIFT).toBe(0.55);
  });

  it("ground not explored yet is steel on a path as anywhere: the path never shows what the fog hides", () => {
    expect(tileColour(3, 0, null, false, true)).toBe(STEEL);
    expect(tileColour(3, 0, PLAYER_COLOUR, true, true)).toBe(STEEL);
    // Whatever the fog says about it.
    expect(tileColour(3, 1, null, true, true)).toBe(STEEL);
  });
});
