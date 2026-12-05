import { describe, expect, it } from "vitest";
import type { CompanyId } from "../../engine/types";
import type { MapCareerState, MapEvent } from "../../map";
import type { RivalBeat } from "../../state/mapStore";
import { beatLines } from "./rivalBeats";
import { board, cityName, tileAt } from "./testBoard";

// On the board the player has seen city 0 (its home, column 6) and city 3 (column 9), never cities 1 and 2. It has
// columns 3 to 9 in view, has seen columns 2 and 10, and nothing beyond. Seat 1 is Zipp, seat 3 Nimbus, the Incumbent.

/** A rival's move as the store keeps it: the lines read only its events and the player's fog in its state. */
const beatOf = (state: MapCareerState, id: number, events: readonly MapEvent[]): RivalBeat => ({
  companyId: id as CompanyId,
  actions: [],
  events,
  state,
});

/** The board with city 3's tile seen by the player but no longer in its view. */
const city3OutOfView = (): MapCareerState => {
  const state = board();
  const fog = (state.map.fog[0] as Uint8Array).slice();
  fog[tileAt(9)] = 1;
  return { ...state, map: { ...state.map, fog: state.map.fog.map((own, id) => (id === 0 ? fog : own)) } };
};

/** A rival's hire of its Dev team 1 in a city, as the rules write it into the year's events. */
const hired = (companyId: number, cityId: number): MapEvent => ({
  kind: "unitHired",
  companyId: companyId as CompanyId,
  unit: 1,
  unitKind: "devTeam",
  cityId,
  cost: 20_000,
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

describe("what the player hears of a rival's dev teams", () => {
  it("a rival's hire is told only in a city in your view", () => {
    expect(beatLines(beatOf(board(), 3, [hired(3, 3)]))).toEqual([`Nimbus hired a dev team in ${cityName(3)}.`]);
    expect(beatLines(beatOf(board(), 3, [hired(3, 2)]))).toEqual(["Nimbus made no move you could see."]);
    // Its own home is in the player's view too.
    expect(beatLines(beatOf(board(), 1, [hired(1, 0)]))).toEqual([`Zipp hired a dev team in ${cityName(0)}.`]);
  });

  it("a rival's hire in a city out of view gives no line", () => {
    // (Review Focus 2) The player has seen city 3 and knows its name, but cannot see it now.
    const state = city3OutOfView();
    expect((state.map.fog[0] as Uint8Array)[tileAt(9)]).toBe(1);
    expect(beatLines(beatOf(state, 3, [hired(3, 3)]))).toEqual(["Nimbus made no move you could see."]);
    expect(JSON.stringify(beatLines(beatOf(state, 3, [hired(3, 3)])))).not.toContain(cityName(3));
  });

  it("a walk is told only where it ends in view", () => {
    // Onto a city's tile in view, onto open ground in view, and onto ground never explored.
    expect(beatLines(beatOf(board(), 1, [moved(1, tileAt(8), tileAt(9))]))).toEqual([`Zipp moved a dev team to ${cityName(3)}.`]);
    expect(beatLines(beatOf(board(), 1, [moved(1, tileAt(11), tileAt(8))]))).toEqual(["Zipp moved a dev team into your view."]);
    expect(beatLines(beatOf(board(), 1, [moved(1, tileAt(19), tileAt(20))]))).toEqual(["Zipp made no move you could see."]);
    // Out of the view, onto ground seen but not in view now: nothing, though the walk began under the player's eyes.
    expect(beatLines(beatOf(board(), 1, [moved(1, tileAt(9), tileAt(10))]))).toEqual(["Zipp made no move you could see."]);
    // Onto a city seen but out of view: nothing, and its name is not said.
    expect(beatLines(beatOf(city3OutOfView(), 1, [moved(1, tileAt(8), tileAt(9))]))).toEqual(["Zipp made no move you could see."]);
  });

  it("a disband is never told", () => {
    const disbanded: MapEvent = { kind: "unitDisbanded", companyId: 3, unit: 1, tile: tileAt(9) };
    expect(beatLines(beatOf(board(), 3, [disbanded]))).toEqual(["Nimbus made no move you could see."]);
  });
});
