import { describe, expect, it } from "vitest";
import { branchRent } from "../../map";
import { act, MAP_TEST } from "../../map/testKit";
import type { MapCareerState, TileIndex } from "../../map";
import { rivalOfficesView, tileView } from "./mapCity";
import { board, cityName, tileAt } from "./testBoard";

/** A copy of the state with one company's users on one tile set. */
const withTileUsers = (state: MapCareerState, seat: number, tile: TileIndex, users: number): MapCareerState => {
  const tileUsers = state.map.tileUsers.map((row, id) => {
    if (id !== seat) return row;
    const changed = row.slice();
    changed[tile] = users;
    return changed;
  });
  return { ...state, map: { ...state.map, tileUsers } };
};

/** The board with nobody's users on it. */
const empty = (): MapCareerState => ({ ...board(), map: { ...board().map, tileUsers: board().map.tileUsers.map((row) => row.map(() => 0)) } });

describe("what the player is told of a tile", () => {
  it("a city the player has not seen is only unexplored ground", () => {
    const view = tileView(board(), tileAt(20), MAP_TEST);
    expect(view.fog).toBe(0);
    expect(view.city).toBeNull();
    expect(view.ground).toBe("Not explored yet");
    expect(JSON.stringify(view)).not.toContain(board().map.cities[1]?.name);
  });

  it("a rival's office shows only in a city the player has seen", () => {
    expect(tileView(board(), tileAt(9), MAP_TEST).city?.offices).toEqual([{ name: "Nimbus", hq: false, you: false }]);
    expect(rivalOfficesView(board()).find((row) => row.id === 3)?.cities).toEqual([board().map.cities[3]?.name]);
    expect(JSON.stringify(rivalOfficesView(board()))).not.toContain(cityName(2));
    expect(tileView(board(), tileAt(30), MAP_TEST).city).toBeNull();
  });

  it("a seen city's type, bonus, market, private hires and rent", () => {
    const game = board();
    const city = tileView(game, tileAt(9), MAP_TEST).city;
    expect(city).toMatchObject({
      id: 3,
      name: cityName(3),
      type: "Finance hub",
      bonus: "Valuation × 1.1 for a company with an office here",
      market: "a large market",
      privateHires: 0,
      rent: branchRent(game, 3, MAP_TEST),
    });
  });

  it("a city with a private share counts its hires", () => {
    const game = board();
    const tech = { ...game, map: { ...game.map, cities: game.map.cities.map((c) => (c.id === 3 ? { ...c, type: "techValley" as const } : c)) } };
    const city = tileView(tech, tileAt(9), MAP_TEST).city;
    expect(city?.privateHires).toBeGreaterThan(0);
  });

  it("your own office shows as you, and the ground is words", () => {
    const game = board();
    const view = tileView(game, tileAt(6), MAP_TEST);
    expect(view.fog).toBe(2);
    expect(view.city?.offices).toEqual([{ name: game.companies[0]?.name, hq: true, you: true }]);
    expect(view.ground).toBe("Open land");
  });

  it("your share counts only the users in view", () => {
    // City 3 (column 9) reaches columns 6 to 12; the player has columns 3 to 9 in view.
    const base = withTileUsers(withTileUsers(empty(), 0, tileAt(9), 300), 3, tileAt(8), 100);
    const share = tileView(base, tileAt(9), MAP_TEST).city?.yourShare;
    expect(share).toBeCloseTo(0.75, 6);
    // The Incumbent's users on a tile within reach of the city, seen but out of view (column 11), change nothing.
    const hidden = withTileUsers(base, 3, tileAt(11), 5000);
    expect(hidden.map.tileUsers[3]?.[tileAt(11)]).toBe(5000);
    expect(tileView(hidden, tileAt(9), MAP_TEST).city?.yourShare).toBe(share);
  });

  it("with nobody's users in view the share is null", () => {
    expect(tileView(empty(), tileAt(6), MAP_TEST).city?.yourShare).toBeNull();
  });

  it("a city scouted into view appears with its words", () => {
    const branch = act(board(), 0, { kind: "openOffice", cityId: 3 }, 1, MAP_TEST);
    const game = act(branch, 0, { kind: "scout", tile: tileAt(17) }, 1, MAP_TEST);
    const view = tileView(game, tileAt(20), MAP_TEST);
    expect(view.fog).not.toBe(0);
    expect(view.city?.name).toBe(cityName(1));
    expect(view.city?.type).toBe("Tech valley");
  });
});
