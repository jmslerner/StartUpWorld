import { describe, expect, it } from "vitest";
import { viewFor } from "../engine/view";
import { refreshView } from "./fog";
import { mapViewFor } from "./view";
import { handMap, MAP_TEST } from "./testKit";
import type { MapCareerState } from "./types";

const ROW = 12;
const WIDTH = 36;
const tileAt = (col: number): number => ROW * WIDTH + col;

/**
 * City 0 is company 0's home, city 1 is 8 hexes on (out of its sight, never scouted), city 2 is the Incumbent's home,
 * and city 3 sits beside city 0 where the Incumbent has a branch. The Incumbent has users on all its tiles.
 */
const state = (): MapCareerState => {
  const game = handMap({
    width: WIDTH,
    height: 25,
    cities: [
      { type: "consumerMetro", col: 6, row: ROW },
      { type: "techValley", col: 20, row: ROW },
      { type: "consumerMetro", col: 30, row: ROW },
      { type: "financeHub", col: 9, row: ROW },
    ],
    offices: [
      { companyId: 0, cityId: 0, hq: true },
      { companyId: 3, cityId: 2, hq: true },
      { companyId: 3, cityId: 3, hq: false },
    ],
  });
  return { ...game, map: refreshView(game.map, 3, MAP_TEST) };
};

describe("mapViewFor", () => {
  it("never shows a city its company has not seen", () => {
    const view = mapViewFor(state(), 0);
    // City 0 (its own), city 3 (3 hexes away, in its reach) are seen; cities 1 and 2 are not.
    expect(view.cities.map((city) => city.id)).toEqual([0, 3]);
    // The Incumbent's branch in city 3 saw 4 hexes round it at the start, city 0 among them.
    expect(mapViewFor(state(), 3).cities.map((city) => city.id)).toEqual([0, 2, 3]);
  });

  it("shows rivals' offices only in seen cities, and its own always", () => {
    const game = state();
    const view = mapViewFor(game, 0);
    expect(view.offices.map((office) => [office.companyId, office.cityId])).toEqual([
      [0, 0],
      [3, 3],
    ]);
    // The Incumbent sees its own two offices and company 0's HQ, in a city it has seen.
    expect(mapViewFor(game, 3).offices.map((office) => [office.companyId, office.cityId])).toEqual([
      [0, 0],
      [3, 2],
      [3, 3],
    ]);
    // A company's own office is shown even in a city its fog has not reached (here the fog is left as it was).
    const own = { ...game, map: { ...game.map, offices: [...game.map.offices, { companyId: 0, cityId: 1, hq: false, openedTurn: 1 }] } };
    expect(mapViewFor(own, 0).offices.map((office) => [office.companyId, office.cityId])).toContainEqual([0, 1]);
  });

  it("shows rivals' tile users only on tiles in view, and its own in full", () => {
    const game = state();
    const incumbent = game.map.tileUsers[3] as Uint32Array;
    const view = mapViewFor(game, 0);
    const fog = game.map.fog[0] as Uint8Array;
    const inSight = tileAt(8); // 2 from the HQ
    expect(fog[inSight]).toBe(2);
    expect(incumbent[inSight]).toBeGreaterThan(0);
    expect((view.tileUsers[3] as Uint32Array)[inSight]).toBe(incumbent[inSight]);
    // The Incumbent's other tiles are out of view.
    const elsewhere = tileAt(30);
    expect(incumbent[elsewhere]).toBeGreaterThan(0);
    expect((view.tileUsers[3] as Uint32Array)[elsewhere]).toBe(0);
    for (let tile = 0; tile < fog.length; tile++) {
      expect((view.tileUsers[3] as Uint32Array)[tile]).toBe(fog[tile] === 2 ? incumbent[tile] : 0);
    }
    // Its own row is whole, wherever the fog is.
    expect(view.tileUsers[0]).toEqual(game.map.tileUsers[0]);
    const own = mapViewFor(game, 3).tileUsers[3] as Uint32Array;
    expect(own).toEqual(incumbent);
  });

  it("career is viewFor(state, id)", () => {
    const game = state();
    expect(mapViewFor(game, 0).career).toEqual(viewFor(game, 0));
    expect(mapViewFor(game, 3).career).toEqual(viewFor(game, 3));
  });

  it("ordersLeft is the company's", () => {
    const game = { ...state(), map: { ...state().map, ordersLeft: [5, 6, 7, 8] } };
    expect(mapViewFor(game, 0).ordersLeft).toBe(5);
    expect(mapViewFor(game, 2).ordersLeft).toBe(7);
  });

  it("does not hand out the state's own arrays", () => {
    const game = state();
    const before = game.map.fog[0]?.slice() as Uint8Array;
    const users = game.map.tileUsers.map((row) => row.slice());
    const view = mapViewFor(game, 0);
    view.fog.fill(0);
    for (const row of view.tileUsers) row.fill(1);
    expect(game.map.fog[0]).toEqual(before);
    expect(game.map.tileUsers).toEqual(users);
    expect(view.fog).not.toBe(game.map.fog[0]);
    for (const [id, row] of view.tileUsers.entries()) expect(row).not.toBe(game.map.tileUsers[id]);
  });
});
