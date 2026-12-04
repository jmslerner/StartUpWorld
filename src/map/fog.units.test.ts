import { describe, expect, it } from "vitest";
import type { CompanyId } from "../engine/types";
import { freshFog, refreshView } from "./fog";
import { tileDistance, tilesWithin } from "./hex";
import { act, boardTile, endTurns, MAP_TEST, teamBoard, TEAMS, withMap, withTeams } from "./testKit";
import type { MapAction, MapCareerState, TileIndex } from "./types";
import { unitOf } from "./units";

const INCUMBENT = 3;
const WIDTH = 36;
const HEIGHT = 25;
const HQ = boardTile(6);
/** Three land steps up from the HQ: the HQ reaches it, and the ground beyond it is unexplored. */
const CAMP = boardTile(6, 9);

const hire = (cityId: number): MapAction => ({ kind: "hireUnit", unitKind: "devTeam", cityId });
const move = (unit: number, tile: TileIndex): MapAction => ({ kind: "moveUnit", unit, tile });
const disband = (unit: number): MapAction => ({ kind: "disbandUnit", unit });

const after = (state: MapCareerState, id: CompanyId, ...actions: readonly MapAction[]): MapCareerState =>
  actions.reduce((next, action) => act(next, id, action, 1, TEAMS), state);

const fogOf = (state: MapCareerState, id: CompanyId): Uint8Array => state.map.fog[id] as Uint8Array;

/** The tiles within the sight of a team standing on this tile: 2 hexes on TEAMS. */
const sightFrom = (tile: TileIndex): TileIndex[] => tilesWithin(tile, TEAMS.map.units.sight, WIDTH, HEIGHT);

/** Whether the player's HQ, which reaches 3 hexes, has the tile in view. */
const hqReaches = (tile: TileIndex): boolean => tileDistance(HQ, tile, WIDTH) <= TEAMS.map.reach.hqRadius;

/** Every team stands on a tile its own company has in view. */
const expectTeamsInView = (state: MapCareerState): void => {
  for (const unit of state.map.units) {
    expect(fogOf(state, unit.companyId)[unit.tile], `Dev team ${unit.number} of company ${unit.companyId}`).toBe(2);
  }
};

describe("a dev team's sight", () => {
  it("a walk shows the ground within 2 of the team, explored or not", () => {
    const hired = after(teamBoard(), 0, hire(0));
    const before = fogOf(hired, 0);
    const walked = after(hired, 0, move(1, CAMP));
    expect(unitOf(walked.map, 0, 1)).toMatchObject({ tile: CAMP, movesLeft: 0 });

    const around = sightFrom(CAMP);
    expect(around).toHaveLength(19);
    const fog = fogOf(walked, 0);
    for (const tile of around) expect(fog[tile], `tile ${tile}`).toBe(2);
    // Among them: ground it had only seen, and ground it had never explored.
    expect(around.filter((tile) => before[tile] === 1).length).toBeGreaterThan(0);
    expect(around.filter((tile) => before[tile] === 0).length).toBeGreaterThan(0);
    // Every other tile is as it was: the HQ's reach still in view, the rest of the fog untouched.
    const near = new Set(around);
    for (let tile = 0; tile < WIDTH * HEIGHT; tile++) {
      if (!near.has(tile)) expect(fog[tile], `tile ${tile}`).toBe(before[tile]);
    }
    // The fog it had is left alone.
    expect(before).toEqual(fogOf(teamBoard(), 0));
  });

  it("a hire shows the team's sight at once: nothing new where an office reaches as far, more where it sees farther", () => {
    // The HQ reaches 3 hexes and a branch 2, and a team sees 2.
    const board = teamBoard();
    expect(fogOf(after(board, 0, hire(0)), 0)).toEqual(fogOf(board, 0));
    const branch = after(board, 0, { kind: "openOffice", cityId: 3 });
    expect(fogOf(after(branch, 0, hire(3)), 0)).toEqual(fogOf(branch, 0));

    // A team that sees 4 hexes shows from the HQ, as it is hired, the ring the HQ had only seen.
    const keen = withMap({ units: { sight: 4 } }, TEAMS);
    const start = teamBoard(keen);
    const hired = act(start, 0, hire(0), 1, keen);
    const ring = tilesWithin(HQ, 4, WIDTH, HEIGHT).filter((tile) => !hqReaches(tile));
    expect(ring).toHaveLength(24);
    for (const tile of ring) {
      expect(fogOf(start, 0)[tile], `tile ${tile}`).toBe(1);
      expect(fogOf(hired, 0)[tile], `tile ${tile}`).toBe(2);
    }
  });

  it("a disband takes its sight away, and what it showed stays seen", () => {
    const walked = after(teamBoard(), 0, hire(0), move(1, CAMP));
    const gone = after(walked, 0, disband(1));
    const fog = fogOf(gone, 0);
    const around = sightFrom(CAMP);
    for (const tile of around) expect(fog[tile], `tile ${tile}`).toBe(hqReaches(tile) ? 2 : 1);
    expect(around.filter((tile) => !hqReaches(tile)).length).toBeGreaterThan(0);
    // With the team gone the view is the offices' again, and nothing it showed is forgotten.
    const start = fogOf(teamBoard(), 0);
    for (let tile = 0; tile < WIDTH * HEIGHT; tile++) {
      expect(fog[tile] === 2, `tile ${tile}`).toBe(start[tile] === 2);
      expect(fog[tile] as number).toBeGreaterThanOrEqual(start[tile] as number);
    }
  });

  it("a walk away takes the sight with it: the ground left behind is seen, not in view", () => {
    // With six moves a year a team can walk out to the camp and home again.
    const far = withMap({ units: { moves: 6 } }, TEAMS);
    const out = [hire(0), move(1, CAMP)].reduce((next, action) => act(next, 0, action, 1, far), teamBoard(far));
    const home = act(out, 0, move(1, HQ), 1, far);
    expect(unitOf(home.map, 0, 1)).toMatchObject({ tile: HQ, movesLeft: 0 });
    for (const tile of sightFrom(CAMP)) {
      expect(fogOf(out, 0)[tile], `tile ${tile}`).toBe(2);
      expect(fogOf(home, 0)[tile], `tile ${tile}`).toBe(hqReaches(tile) ? 2 : 1);
    }
  });

  it("a company's team changes no other company's fog", () => {
    const board = teamBoard();
    const mine = after(board, 0, hire(0), move(1, CAMP));
    const gone = after(mine, 0, disband(1));
    for (const state of [mine, gone]) {
      for (const other of [1, 2, INCUMBENT]) expect(fogOf(state, other)).toEqual(fogOf(board, other));
    }

    // And the Incumbent's hire and walk change its own fog only.
    const theirs = endTurns(board, board.map.turnOrder.slice(0, board.map.turnOrder.indexOf(INCUMBENT)));
    const walked = after(theirs, INCUMBENT, hire(2), move(1, boardTile(27)));
    expect(fogOf(walked, INCUMBENT)).not.toEqual(fogOf(board, INCUMBENT));
    for (const other of [0, 1, 2]) expect(fogOf(walked, other)).toEqual(fogOf(board, other));
  });

  it("a tile with one of the company's teams is always in its view", () => {
    // After every hire, walk and disband: at the HQ and a branch, with the branch closed while a team stands beside it,
    // and for a second company, whose team walks out to ground it had only seen.
    const board = teamBoard();
    let state: MapCareerState = { ...board, map: { ...board.map, ordersLeft: board.map.ordersLeft.map(() => 8) } };
    const steps: readonly MapAction[] = [
      hire(0),
      move(1, boardTile(7, 11)),
      move(1, boardTile(8, 11)),
      { kind: "openOffice", cityId: 3 },
      hire(3),
      move(2, boardTile(10)),
      disband(1),
      hire(0),
      move(1, CAMP),
      { kind: "closeOffice", cityId: 3 },
      disband(2),
    ];
    for (const action of steps) {
      state = after(state, 0, action);
      expectTeamsInView(state);
    }
    expect(state.map.units.map((unit) => [unit.number, unit.tile])).toEqual([[1, CAMP]]);

    state = endTurns(state, state.map.turnOrder.slice(0, state.map.turnOrder.indexOf(INCUMBENT)));
    expect(fogOf(state, INCUMBENT)[boardTile(12)]).toBe(1);
    for (const action of [hire(2), move(1, boardTile(27)), hire(3), move(2, boardTile(12)), disband(1)]) {
      state = after(state, INCUMBENT, action);
      expectTeamsInView(state);
    }
    expect(state.map.units.map((unit) => [unit.companyId, unit.number])).toEqual([[0, 1], [INCUMBENT, 2]]);

    // A fog made from nothing knows a team too: its sight is in view, as an office's reach is.
    const fresh = freshFog(state.map, 0, TEAMS);
    for (const tile of sightFrom(CAMP)) expect(fresh[tile], `tile ${tile}`).toBe(2);
  });

  it("the sight is the config's: a team that sees 1 hex shows 7 tiles", () => {
    const short = withMap({ units: { sight: 1 } }, TEAMS);
    const start = teamBoard(short);
    const placed = withTeams(start, [{ companyId: 0, number: 1, tile: boardTile(9) }], short);
    const state = act(placed, 0, move(1, boardTile(10)), 1, short);
    const fog = fogOf(state, 0);
    const around = tilesWithin(boardTile(10), 1, WIDTH, HEIGHT);
    expect(around).toHaveLength(7);
    for (const tile of around) expect(fog[tile], `tile ${tile}`).toBe(2);
    // Two hexes out is beyond it: column 12 was unexplored and stays so.
    expect(fog[boardTile(12)]).toBe(0);
    expect(fog[boardTile(11)]).toBe(2);
  });

  it("with no team the view is the offices' alone", () => {
    const state = teamBoard();
    expect(state.map.units).toEqual([]);
    for (const id of [0, INCUMBENT]) {
      expect(refreshView(state.map, id, TEAMS).fog).toEqual(refreshView(state.map, id, MAP_TEST).fog);
      expect(refreshView(state.map, id, TEAMS).fog).toEqual(state.map.fog);
      expect(freshFog(state.map, id, TEAMS)).toEqual(freshFog(state.map, id, MAP_TEST));
    }
    // Another company's team is not this company's sight.
    const theirs = withTeams(state, [{ companyId: INCUMBENT, number: 1, tile: CAMP }]);
    expect(fogOf({ ...theirs, map: refreshView(theirs.map, 0, TEAMS) }, 0)).toEqual(fogOf(state, 0));
    expect(freshFog(theirs.map, 0, TEAMS)).toEqual(freshFog(state.map, 0, TEAMS));
  });
});
