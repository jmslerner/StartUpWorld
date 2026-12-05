import { describe, expect, it } from "vitest";
import { FOUR_SEATS } from "../engine/testKit";
import { createMapCareer } from "./setup";
import { boardTile, newMapCareer, teamBoard, teamMap, TEAMS, withMap, withTeams } from "./testKit";
import type { MapUnit } from "./types";
import { mapViewFor } from "./view";

const INCUMBENT = 3;
const HQ = boardTile(6);

/** Who and which team, for reading a list of teams at a glance. */
const named = (units: readonly MapUnit[]): [number, number][] => units.map((unit) => [unit.companyId, unit.number]);

describe("dev teams in the map's state and its views", () => {
  it("a new map career has no dev team", () => {
    expect(newMapCareer(1).map.units).toEqual([]);
    expect(createMapCareer(FOUR_SEATS, 1, TEAMS).map.units).toEqual([]);
  });

  it("the view shows the company's own teams anywhere, and others' only on tiles in its view", () => {
    const state = withTeams(teamBoard(), [
      { companyId: INCUMBENT, number: 3, tile: boardTile(20) },
      { companyId: INCUMBENT, number: 2, tile: boardTile(10) },
      { companyId: INCUMBENT, number: 1, tile: boardTile(9) },
      { companyId: 0, number: 1, tile: HQ },
    ]);
    // The player has the first of the Incumbent's tiles in view, has only seen the second, and never saw the third.
    const fog = state.map.fog[0] as Uint8Array;
    expect([fog[boardTile(9)], fog[boardTile(10)], fog[boardTile(20)]]).toEqual([2, 1, 0]);

    const own = mapViewFor(state, 0).units;
    expect(named(own)).toEqual([[0, 1], [INCUMBENT, 1]]);
    expect(own[0]).toEqual({ kind: "devTeam", companyId: 0, number: 1, tile: HQ, hiredTurn: state.turn, movesLeft: 3 });
    expect(own[1]?.tile).toBe(boardTile(9));

    // The player's HQ is 3 hexes from the Incumbent's branch, which reaches 2: seen by the Incumbent, not in its view.
    expect((state.map.fog[INCUMBENT] as Uint8Array)[HQ]).toBe(1);
    expect(named(mapViewFor(state, INCUMBENT).units)).toEqual([[INCUMBENT, 1], [INCUMBENT, 2], [INCUMBENT, 3]]);
  });

  it("the view's teams are a new list", () => {
    const state = withTeams(teamBoard(), [{ companyId: 0, number: 1, tile: HQ }]);
    const before = state.map.units.slice();
    const view = mapViewFor(state, 0);
    expect(view.units).not.toBe(state.map.units);
    (view.units as MapUnit[]).push({ kind: "devTeam", companyId: 0, number: 2, tile: HQ, hiredTurn: 1, movesLeft: 0 });
    expect(state.map.units).toEqual(before);
    expect(mapViewFor(state, 0).units).toEqual(before);
  });
});

describe("the dev teams' test board", () => {
  it("is the panels' board with water, hills and the tech valley nearer: four cities on row 12 of a 36 × 25 map", () => {
    const { map, companies } = teamMap();
    expect([map.grid.width, map.grid.height]).toEqual([36, 25]);
    expect(map.cities.map((city) => [city.type, city.tile])).toEqual([
      ["consumerMetro", boardTile(6)],
      ["techValley", boardTile(13)],
      ["consumerMetro", boardTile(30)],
      ["financeHub", boardTile(9)],
    ]);
    expect(map.offices.map((office) => [office.companyId, office.cityId, office.hq])).toEqual([
      [0, 0, true],
      [INCUMBENT, 2, true],
      [INCUMBENT, 3, false],
    ]);
    expect(companies[INCUMBENT]?.archetype).toBe("incumbent");

    // All land but one tile of water and one of hills.
    const { terrain } = map.grid;
    expect(terrain[boardTile(4)]).toBe(0);
    expect(terrain[boardTile(8)]).toBe(2);
    expect(Array.from(terrain).filter((ground) => ground !== 1)).toHaveLength(2);

    // The player sees columns 2 to 10 of its row and has 3 to 9 in view; the tech valley is still unexplored.
    const fog = map.fog[0] as Uint8Array;
    expect(Array.from({ length: 36 }, (_, col) => fog[boardTile(col)]).join("")).toBe(`00${"1"}${"2".repeat(7)}${"1"}${"0".repeat(25)}`);
    expect(fog[boardTile(13)]).toBe(0);
  });

  it("teamMap's year is not open yet, teamBoard's is, with the player to move", () => {
    expect(teamMap().map.open).toBe(false);
    const { map } = teamBoard();
    expect(map.open).toBe(true);
    expect(map.turnOrder[map.mover]).toBe(0);
    expect(map.fog).toEqual(teamMap().map.fog);
    expect(map.units).toEqual([]);
  });

  it("without the Incumbent's branch, the finance hub is nobody's", () => {
    expect(teamBoard(TEAMS, false).map.offices.map((office) => [office.companyId, office.cityId])).toEqual([
      [0, 0],
      [INCUMBENT, 2],
    ]);
  });

  it("boardTile counts from the left of row 12, or of the row given", () => {
    expect(boardTile(0)).toBe(12 * 36);
    expect(boardTile(9)).toBe(12 * 36 + 9);
    expect(boardTile(7, 11)).toBe(11 * 36 + 7);
  });

  it("withTeams adds dev teams with the config's moves and this year as their hire, and keeps the list sorted", () => {
    const board = teamBoard();
    const first = withTeams(board, [
      { companyId: INCUMBENT, number: 1, tile: boardTile(9) },
      { companyId: 0, number: 2, tile: HQ, movesLeft: 1, hiredTurn: 0 },
    ]);
    expect(first.map.units).toEqual([
      { kind: "devTeam", companyId: 0, number: 2, tile: HQ, hiredTurn: 0, movesLeft: 1 },
      { kind: "devTeam", companyId: INCUMBENT, number: 1, tile: boardTile(9), hiredTurn: board.turn, movesLeft: TEAMS.map.units.moves },
    ]);
    // Added to the teams already there, by company and then number; the board it was given is left alone.
    const second = withTeams(first, [{ companyId: 0, number: 1, tile: boardTile(7) }]);
    expect(named(second.map.units)).toEqual([[0, 1], [0, 2], [INCUMBENT, 1]]);
    expect(board.map.units).toEqual([]);
    expect(second.map.fog).toBe(board.map.fog);

    // The moves are the given config's: a team on a TEAMS board never takes the game's own.
    const quick = withMap({ units: { moves: 5 } }, TEAMS);
    expect(withTeams(board, [{ companyId: 0, number: 1, tile: HQ }], quick).map.units[0]?.movesLeft).toBe(5);
    expect(withTeams(board, [{ companyId: 0, number: 1, tile: HQ }]).map.units[0]?.movesLeft).toBe(3);
  });
});
