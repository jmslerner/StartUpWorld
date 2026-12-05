import { describe, expect, it } from "vitest";
import type { CompanyId } from "../../engine/types";
import type { MapCareerState, MapEvent } from "../../map";
import type { RivalBeat } from "../../state/mapStore";
import { beatLines } from "./rivalBeats";
import { board, cityName, tileAt } from "./testBoard";

// On the board the player has seen city 0 (its home, column 6) and city 3 (column 9), never cities 1 and 2. It has
// columns 3 to 9 in view, has seen columns 2 and 10, and nothing beyond. Seat 1 is Zipp, seat 3 Nimbus, the Incumbent.

const beatOf = (state: MapCareerState, id: number, events: readonly MapEvent[]): RivalBeat => ({
  companyId: id as CompanyId,
  actions: [],
  events,
  state,
});

/** A walk of a rival's Dev team 1 from one tile to another. */
const moved = (companyId: number, from: number, to: number): MapEvent => ({
  kind: "unitMoved",
  companyId: companyId as CompanyId,
  unit: 1,
  from,
  to,
  moves: 1,
});

describe("what the player hears of a rival's walk", () => {
  it("a walk begun in view is not told as coming into view", () => {
    // Both ends in view, on open ground: the team was seen before and after, so it did not come into view.
    expect(beatLines(beatOf(board(), 1, [moved(1, tileAt(7), tileAt(8))]))).toEqual(["Zipp moved a dev team."]);
    // Begun on a tile the player can see now and ended on another: the same, whoever walks.
    expect(beatLines(beatOf(board(), 3, [moved(3, tileAt(5), tileAt(4))]))).toEqual(["Nimbus moved a dev team."]);

    // From out of view it does come into view: from ground seen but not in view now, and from ground never explored.
    expect(beatLines(beatOf(board(), 1, [moved(1, tileAt(10), tileAt(8))]))).toEqual(["Zipp moved a dev team into your view."]);
    expect(beatLines(beatOf(board(), 1, [moved(1, tileAt(11), tileAt(8))]))).toEqual(["Zipp moved a dev team into your view."]);

    // Onto a city the player has seen it names the city, from in view or from out of it.
    expect(beatLines(beatOf(board(), 1, [moved(1, tileAt(8), tileAt(9))]))).toEqual([`Zipp moved a dev team to ${cityName(3)}.`]);
    expect(beatLines(beatOf(board(), 1, [moved(1, tileAt(11), tileAt(9))]))).toEqual([`Zipp moved a dev team to ${cityName(3)}.`]);

    // A walk that ends out of view is still not told, whatever it began on.
    expect(beatLines(beatOf(board(), 1, [moved(1, tileAt(8), tileAt(10))]))).toEqual(["Zipp made no move you could see."]);
  });
});
