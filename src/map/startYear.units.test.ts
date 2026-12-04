import { describe, expect, it } from "vitest";
import { actionBlocker } from "./actions";
import { act, boardTile, endTurns, opened, playYear, teamBoard, teamMap, TEAMS, withMap, withTeams } from "./testKit";
import type { MapAction, MapCareerState, MapUnit, TileIndex } from "./types";
import { unitOf } from "./units";
import { endYear, startYear } from "./year";

const INCUMBENT = 3;
const HQ = boardTile(6);
/** Two land steps from the HQ. */
const NEAR = boardTile(7, 11);

const hire = (cityId: number): MapAction => ({ kind: "hireUnit", unitKind: "devTeam", cityId });
const move = (unit: number, tile: TileIndex): MapAction => ({ kind: "moveUnit", unit, tile });

/** The year closed with every mover's turn ended, the next one not opened yet. */
const closed = (state: MapCareerState, config = TEAMS): MapCareerState =>
  endYear(endTurns(state, state.map.turnOrder.slice(state.map.mover)), 1, config).state;

describe("dev teams as a year opens", () => {
  it("the year opens with every team's moves set again", () => {
    const hired = act(teamBoard(), 0, hire(0), 1, TEAMS);
    const walked = act(hired, 0, move(1, NEAR), 1, TEAMS);
    expect(unitOf(walked.map, 0, 1)?.movesLeft).toBe(1);
    // The Incumbent's team, by hand, has none left.
    const year = withTeams(walked, [{ companyId: INCUMBENT, number: 1, tile: boardTile(30), movesLeft: 0 }]);

    // The year's end leaves the moves as they were spent; the next year's opening sets them again.
    const over = closed(year);
    expect(over.map.units.map((unit) => unit.movesLeft)).toEqual([1, 0]);
    const next = opened(over, 1, TEAMS);
    expect(next.turn).toBe(2);
    expect(next.map.units).toEqual([
      { kind: "devTeam", companyId: 0, number: 1, tile: NEAR, hiredTurn: 1, movesLeft: 3 },
      { kind: "devTeam", companyId: INCUMBENT, number: 1, tile: boardTile(30), hiredTurn: 1, movesLeft: 3 },
    ]);
    // The state it was given is left alone, and the team walks again from where it stands.
    expect(over.map.units.map((unit) => unit.movesLeft)).toEqual([1, 0]);
    expect(actionBlocker(next, 0, move(1, HQ), TEAMS)).toBeNull();
    expect(unitOf(act(next, 0, move(1, HQ), 1, TEAMS).map, 0, 1)).toMatchObject({ tile: HQ, movesLeft: 1 });
  });

  it("the moves a year are the config's", () => {
    const quick = withMap({ units: { moves: 5 } }, TEAMS);
    const over = closed(withTeams(teamBoard(), [{ companyId: 0, number: 1, tile: HQ, movesLeft: 0 }]));
    expect(startYear(over, 1, quick).state.map.units.map((unit) => unit.movesLeft)).toEqual([5]);
    expect(startYear(over, 1, TEAMS).state.map.units.map((unit) => unit.movesLeft)).toEqual([3]);
  });

  it("a year with no team opens with none", () => {
    expect(teamBoard().map.units).toEqual([]);
    expect(opened(closed(teamBoard()), 1, TEAMS).map.units).toEqual([]);
  });

  it("a team may walk in the year it is hired", () => {
    const hired = act(teamBoard(), 0, hire(0), 1, TEAMS);
    const unit = unitOf(hired.map, 0, 1) as MapUnit;
    expect(unit.hiredTurn).toBe(hired.turn);
    expect(unit.movesLeft).toBe(TEAMS.map.units.moves);
    expect(actionBlocker(hired, 0, move(1, NEAR), TEAMS)).toBeNull();
    const walked = act(hired, 0, move(1, NEAR), 1, TEAMS);
    expect(unitOf(walked.map, 0, 1)).toMatchObject({ tile: NEAR, hiredTurn: hired.turn, movesLeft: 1 });

    // A team hired in a later year starts with that year's moves too, and its hire is that year's.
    const next = opened(closed(teamBoard()), 1, TEAMS);
    const later = act(next, 0, hire(0), 1, TEAMS);
    expect(unitOf(later.map, 0, 1)).toMatchObject({ hiredTurn: 2, movesLeft: 3 });
    expect(actionBlocker(later, 0, move(1, NEAR), TEAMS)).toBeNull();
  });

  it("a year played from a record hires and walks in it, and the log holds both", () => {
    const { state, log } = playYear(teamMap(), { 0: [hire(0), move(1, NEAR)] }, 1, TEAMS);
    expect(state.turn).toBe(2);
    // The year closed with the team where it walked to and the move it did not spend.
    expect(state.map.units).toEqual([{ kind: "devTeam", companyId: 0, number: 1, tile: NEAR, hiredTurn: 1, movesLeft: 1 }]);
    expect(log.map.actions[0]).toEqual([hire(0), move(1, NEAR), { kind: "endTurn" }]);
    expect(log.map.events[0]?.map((event) => event.kind)).toEqual(["unitHired", "unitMoved", "turnEnded"]);
    // A walk the rules refuse stops the record with its reason.
    expect(() => playYear(teamMap(), { 0: [hire(0), move(1, boardTile(9))] }, 1, TEAMS)).toThrow(
      "Too far this year: it takes 4 moves and Dev team 1 has 3 left.",
    );
  });
});
