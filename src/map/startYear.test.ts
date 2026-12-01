import { describe, expect, it } from "vitest";
import { firstFloat, STREAM } from "../engine/rng";
import type { Exit } from "../engine/types";
import { emptyBook } from "./setup";
import { act, handMap, MAP_TEST, opened, withMapCompany } from "./testKit";
import type { HandMapSpec } from "./testKit";
import type { MapCareerState } from "./types";
import { startYear, turnOrderOf } from "./year";

const ROW = 12;
const OUT: Exit = { turn: 1, reason: "bankrupt", users: 0, headcount: 0 };

/** Eight cities along one row: company 0's home first, the Incumbent's last. */
const CITIES: HandMapSpec["cities"] = [
  { type: "consumerMetro", col: 2, row: ROW }, // 0: company 0's home
  { type: "techValley", col: 6, row: ROW }, // 1
  { type: "financeHub", col: 10, row: ROW }, // 2
  { type: "universityTown", col: 14, row: ROW }, // 3
  { type: "powerTown", col: 18, row: ROW }, // 4
  { type: "offshoreHub", col: 22, row: ROW }, // 5
  { type: "techValley", col: 26, row: ROW }, // 6
  { type: "consumerMetro", col: 32, row: ROW }, // 7: the Incumbent's home
];

const board = (extra: HandMapSpec["offices"] = []): MapCareerState =>
  handMap({
    width: 36,
    height: 25,
    cities: CITIES,
    offices: [{ companyId: 0, cityId: 0, hq: true }, { companyId: 3, cityId: 7, hq: true }, ...extra],
  });

const withHype = (state: MapCareerState, hypes: readonly number[]): MapCareerState =>
  hypes.reduce((next, hype, id) => withMapCompany(next, id, { hype }), state);

describe("startYear", () => {
  it("the player moves first, and rivals follow in hype order", () => {
    const state = withHype(board(), [5, 30, 10, 20]);
    expect(turnOrderOf(state, 1)).toEqual([0, 1, 3, 2]);
    expect(opened(state).map.turnOrder).toEqual([0, 1, 3, 2]);

    // Equal hype: the lowest draw from the turn-order stream moves first.
    const level = withHype(board(), [5, 10, 10, 10]);
    for (const seed of [1, 2, 3, 4, 5]) {
      const byDraw = [1, 2, 3].sort(
        (a, b) => firstFloat(seed, 1, STREAM.mapTurnOrder, a) - firstFloat(seed, 1, STREAM.mapTurnOrder, b),
      );
      expect(turnOrderOf(level, seed)).toEqual([0, ...byDraw]);
    }
  });

  it("a company that is out does not move", () => {
    const state = withMapCompany(withHype(board(), [5, 30, 10, 20]), 1, { out: OUT });
    expect(turnOrderOf(state, 1)).toEqual([0, 3, 2]);
    // A player who is out leaves the rivals alone in the order.
    const playerOut = withMapCompany(state, 0, { out: OUT });
    expect(turnOrderOf(playerOut, 1)).toEqual([3, 2]);
    expect(opened(playerOut).map.turnOrder).toEqual([3, 2]);
  });

  it("orders are 3 plus branches, at most 8", () => {
    const twoBranches = board([
      { companyId: 3, cityId: 5, hq: false },
      { companyId: 3, cityId: 6, hq: false },
    ]);
    expect(opened(twoBranches).map.ordersLeft).toEqual([3, 3, 3, 5]);

    const sixBranches = board([1, 2, 3, 4, 5, 6].map((cityId) => ({ companyId: 0, cityId, hq: false })));
    expect(opened(sixBranches).map.ordersLeft[0]).toBe(8);

    const out = withMapCompany(board(), 2, { out: OUT });
    expect(opened(out).map.ordersLeft).toEqual([3, 3, 0, 3]);
  });

  it("it opens the year", () => {
    // A year played part-way, then closed by hand: opening again starts it afresh.
    const played = act(act(opened(board()), 0, { kind: "campaign", cityId: 0 }), 0, { kind: "scout", tile: ROW * 36 + 8 });
    const closed: MapCareerState = { ...played, map: { ...played.map, open: false } };
    const step = startYear(closed, 1, MAP_TEST);
    const { map } = step.state;
    expect(step.events).toEqual([]);
    expect(map.open).toBe(true);
    expect(map.mover).toBe(0);
    expect(map.actionsTaken).toEqual([0, 0, 0, 0]);
    expect(map.ordersLeft).toEqual([3, 3, 3, 3]);
    expect(map.campaigns).toEqual([]);
    expect(map.poached).toEqual([]);
    expect(map.books).toEqual(closed.companies.map(emptyBook));
    // The campaign's cost has been paid: each book holds the company as it stands now.
    expect(map.books[0]?.opened.cash).toBe(closed.companies[0]?.cash);
    expect(map.books[0]?.opened.cash).toBeLessThan(board().companies[0]?.cash as number);
  });

  it("it refuses a year already open, and a game that is over", () => {
    expect(() => startYear(opened(board()), 1, MAP_TEST)).toThrow("The year is already open.");
    const over: MapCareerState = { ...board(), outcome: { kind: "ipo", turn: 1, winnerId: 0 } };
    expect(() => startYear(over, 1, MAP_TEST)).toThrow("The game is over.");
  });
});
