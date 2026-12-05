import { describe, expect, it } from "vitest";
import type { MapCareerConfig } from "../../config";
import { actionBlocker, endYear, neighbourTiles, reachable, stepCost, unitOf } from "../../map";
import type { MapAction, MapCareerState, MapUnit, TileIndex } from "../../map";
import { act, boardTile, endTurns, opened, teamBoard, TEAMS, withMap, withTeams } from "../../map/testKit";
import { teamFocus } from "./teamFocus";

// The team board (src/map/testKit.ts), on row 12: city 0, the player's headquarters, on column 6; water on column 4,
// hills on column 8. The player has seen columns 2 to 10 of the row, and nothing beyond.

const INCUMBENT = 3;
const HQ = boardTile(6);
/** Open land two moves from the headquarters. */
const NEAR = boardTile(7, 11);
/** Open land beside the headquarters, with no team on it. */
const EMPTY = boardTile(5);
const WATER = boardTile(4);
const HILLS = boardTile(8);

const HIRE: MapAction = { kind: "hireUnit", unitKind: "devTeam", cityId: 0 };
const move = (unit: number, tile: TileIndex): MapAction => ({ kind: "moveUnit", unit, tile });

/** The board after the player hired Dev team 1 at its headquarters. */
const hired = (): MapCareerState => act(teamBoard(), 0, HIRE, 1, TEAMS);
const team = (state: MapCareerState, number = 1): MapUnit => unitOf(state.map, 0, number) as MapUnit;

/** Every tile the rules let Dev team `number` walk to now, ascending. */
const walkable = (state: MapCareerState, number = 1, config: MapCareerConfig = TEAMS): TileIndex[] => {
  const tiles: TileIndex[] = [];
  const { width, height } = state.map.grid;
  for (let tile = 0; tile < width * height; tile++) if (actionBlocker(state, 0, move(number, tile), config) === null) tiles.push(tile);
  return tiles;
};

/** The next year, opened: every mover's turn ended, the year closed and the next one begun. */
const nextYear = (state: MapCareerState): MapCareerState =>
  opened(endYear(endTurns(state, state.map.turnOrder.slice(state.map.mover)), 1, TEAMS).state, 1, TEAMS);

describe("the focused dev team", () => {
  it("your team on the selected tile, with moves left, is focused, with its reach", () => {
    const state = hired();
    const focus = teamFocus(state, HQ, TEAMS);
    expect(focus.unit).toEqual({ kind: "devTeam", companyId: 0, number: 1, tile: HQ, hiredTurn: 1, movesLeft: 3 });
    expect(focus.reach).toEqual(reachable(state.map, team(state), TEAMS));
    // The reach drawn is the walks allowed: the hills two steps away at 3 moves, the water never, its own tile not.
    expect(focus.reach).toEqual(walkable(state));
    expect(focus.reach).toContain(NEAR);
    expect(focus.reach).toContain(HILLS);
    expect(focus.reach).not.toContain(WATER);
    expect(focus.reach).not.toContain(HQ);

    // The costs are the config's: with hills at 3 moves the same team does not reach them.
    const steep = withMap({ units: { hillsCost: 3 } }, TEAMS);
    expect(teamFocus(state, HQ, steep).reach).toEqual(walkable(state, 1, steep));
    expect(teamFocus(state, HQ, steep).reach).not.toContain(HILLS);
  });

  it("after its walk, the reach is the moves left's", () => {
    const walked = act(hired(), 0, move(1, NEAR), 1, TEAMS);
    expect(team(walked)).toMatchObject({ tile: NEAR, movesLeft: 1 });
    // The tile it left has no team to focus, and draws no reach.
    expect(teamFocus(walked, HQ, TEAMS)).toEqual({ unit: null, reach: [] });

    const focus = teamFocus(walked, NEAR, TEAMS);
    expect(focus.unit).toEqual(team(walked));
    // One move left: the land beside it, and no tile farther. Not the whole year's reach from where it stands now.
    const { width, height } = walked.map.grid;
    const beside = neighbourTiles(NEAR, width, height)
      .filter((tile) => stepCost(walked.map, 0, tile, TEAMS) === 1)
      .sort((a, b) => a - b);
    expect(beside.length).toBeGreaterThanOrEqual(4);
    expect(focus.reach).toEqual(beside);
    expect(focus.reach).toEqual(walkable(walked));
    expect(focus.reach.length).toBeLessThan(reachable(walked.map, { ...team(walked), movesLeft: 3 }, TEAMS).length);

    // And after the last move, none.
    const spent = act(walked, 0, move(1, focus.reach[0] as TileIndex), 1, TEAMS);
    expect(team(spent).movesLeft).toBe(0);
    expect(teamFocus(spent, team(spent).tile, TEAMS)).toEqual({ unit: null, reach: [] });
    expect(walkable(spent)).toEqual([]);
  });

  it("no focus for a team with no moves left, a disbanded team, a rival's team, an empty tile, no tile or no state", () => {
    const none = { unit: null, reach: [] };
    const state = hired();
    expect(teamFocus(state, HQ, TEAMS).unit).not.toBeNull();

    // No moves left: walked as far as a year goes, or set so by hand where it was hired.
    const far = act(state, 0, move(1, HILLS), 1, TEAMS);
    expect(team(far)).toMatchObject({ tile: HILLS, movesLeft: 0 });
    expect(teamFocus(far, HILLS, TEAMS)).toEqual(none);
    expect(teamFocus(withTeams(teamBoard(), [{ companyId: 0, number: 1, tile: HQ, movesLeft: 0 }]), HQ, TEAMS)).toEqual(none);

    // Disbanded where it stood.
    const disbanded = act(state, 0, { kind: "disbandUnit", unit: 1 }, 1, TEAMS);
    expect(disbanded.map.units).toEqual([]);
    expect(teamFocus(disbanded, HQ, TEAMS)).toEqual(none);

    // A rival's team, on the player's own headquarters and on its own branch, both in the player's view.
    const rivals = withTeams(teamBoard(), [
      { companyId: INCUMBENT, number: 1, tile: HQ },
      { companyId: INCUMBENT, number: 2, tile: boardTile(9) },
    ]);
    expect(teamFocus(rivals, HQ, TEAMS)).toEqual(none);
    expect(teamFocus(rivals, boardTile(9), TEAMS)).toEqual(none);

    // A tile with no team, no tile selected, and no year being planned.
    expect(teamFocus(state, EMPTY, TEAMS)).toEqual(none);
    expect(teamFocus(state, null, TEAMS)).toEqual(none);
    expect(teamFocus(null, HQ, TEAMS)).toEqual(none);
    expect(teamFocus(null, null, TEAMS)).toEqual(none);
  });

  it("no focus gives the same empty list each time", () => {
    const state = hired();
    const first = teamFocus(state, EMPTY, TEAMS);
    // Two tiles with no team, the same tile again, and no state: one object, one list, so a memo on the reach holds.
    expect(teamFocus(state, NEAR, TEAMS).reach).toBe(first.reach);
    expect(teamFocus(state, EMPTY, TEAMS).reach).toBe(first.reach);
    expect(teamFocus(null, HQ, TEAMS).reach).toBe(first.reach);
    expect(teamFocus(state, null, TEAMS).reach).toBe(first.reach);
    expect(teamFocus(state, NEAR, TEAMS)).toBe(first);
    expect(teamFocus(null, null)).toBe(first);

    expect(first).toEqual({ unit: null, reach: [] });
    expect(Object.isFrozen(first)).toBe(true);
    expect(Object.isFrozen(first.reach)).toBe(true);
  });

  it("two of your teams on the tile: the lowest number with moves left", () => {
    // Team 1 has walked its year out; teams 2 and 3 have moves left.
    const board = withTeams(teamBoard(), [
      { companyId: 0, number: 1, tile: HQ, movesLeft: 0 },
      { companyId: 0, number: 2, tile: HQ, movesLeft: 1 },
      { companyId: 0, number: 3, tile: HQ },
    ]);
    const focus = teamFocus(board, HQ, TEAMS);
    expect(focus.unit?.number).toBe(2);
    expect(focus.reach).toEqual(reachable(board.map, team(board, 2), TEAMS));
    expect(focus.reach).toEqual(walkable(board, 2));
    expect(focus.reach.length).toBeLessThan(walkable(board, 3).length);

    // With moves left for both, the lower number; and by its number, not by its place in the map's list.
    const both = withTeams(teamBoard(), [
      { companyId: 0, number: 1, tile: HQ, movesLeft: 2 },
      { companyId: 0, number: 2, tile: HQ },
    ]);
    expect(teamFocus(both, HQ, TEAMS).unit).toEqual(team(both, 1));
    const shuffled = { ...both, map: { ...both.map, units: both.map.units.slice().reverse() } };
    expect(teamFocus(shuffled, HQ, TEAMS).unit).toEqual(team(both, 1));
    expect(teamFocus(shuffled, HQ, TEAMS).reach).toEqual(walkable(both, 1));

    // A rival's team with a lower number on the tile changes nothing.
    const crowded = withTeams(withTeams(teamBoard(), [{ companyId: 0, number: 2, tile: HQ }]), [{ companyId: INCUMBENT, number: 1, tile: HQ }]);
    expect(teamFocus(crowded, HQ, TEAMS).unit).toEqual(team(crowded, 2));
  });

  it("once the year turns, the reach is a whole year's again", () => {
    const spent = act(hired(), 0, move(1, HILLS), 1, TEAMS);
    expect(teamFocus(spent, HILLS, TEAMS)).toEqual({ unit: null, reach: [] });

    const next = nextYear(spent);
    expect(next.turn).toBe(2);
    const focus = teamFocus(next, HILLS, TEAMS);
    expect(focus.unit).toEqual({ kind: "devTeam", companyId: 0, number: 1, tile: HILLS, hiredTurn: 1, movesLeft: 3 });
    expect(focus.reach).toEqual(reachable(next.map, team(next), TEAMS));
    expect(focus.reach).toEqual(walkable(next));
    // A year's moves from where it stands now, the headquarters two land steps back among them.
    expect(focus.reach).toContain(HQ);
    expect(focus.reach.length).toBeGreaterThan(6);
  });
});
