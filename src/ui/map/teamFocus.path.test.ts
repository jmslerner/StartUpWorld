import { describe, expect, it } from "vitest";
import { neighbourTiles, reachable, stepCost, unitOf, walkCosts } from "../../map";
import type { MapCareerState, MapUnit, TileIndex } from "../../map";
import { act, boardTile, teamBoard, TEAMS, withTeams } from "../../map/testKit";
import { teamFocus, type TeamFocus } from "./teamFocus";

// The same team board as teamFocus.test.ts: city 0, the player's headquarters, on column 6 of row 12; water on column
// 4, hills on column 8. The player has seen columns 2 to 10 of the row, and nothing beyond.

const HQ = boardTile(6);
const EMPTY = boardTile(5);
const WATER = boardTile(4);
const HILLS = boardTile(8);
/** Ground the player has never seen. */
const UNSEEN = boardTile(13);

const hired = (): MapCareerState => act(teamBoard(), 0, { kind: "hireUnit", unitKind: "devTeam", cityId: 0 }, 1, TEAMS);
const team = (state: MapCareerState): MapUnit => unitOf(state.map, 0, 1) as MapUnit;

/** The focus on the team at `tile`, which must have one. */
const focusOn = (state: MapCareerState, tile: TileIndex): Extract<TeamFocus, { readonly unit: MapUnit }> => {
  const focus = teamFocus(state, tile, TEAMS);
  if (focus.unit === null) throw new Error("no team is focused here");
  return focus;
};

describe("the focused team's walk", () => {
  it("a focused team carries its whole walk beside its reach: every cost, and the tile each was reached from", () => {
    const state = hired();
    const focus = focusOn(state, HQ);
    const whole = walkCosts(state.map, 0, HQ, Infinity, TEAMS);
    expect(Array.from(focus.walk.cost)).toEqual(Array.from(whole.cost));
    expect(Array.from(focus.walk.prev)).toEqual(Array.from(whole.prev));
    // The team's own tile costs nothing and has no way back.
    expect(focus.walk.cost[HQ]).toBe(0);
    expect(focus.walk.prev[HQ]).toBe(-1);
    // Every tile reached was reached from a neighbour that costs the step less.
    const { width, height } = state.map.grid;
    for (let tile = 0; tile < focus.walk.cost.length; tile++) {
      if (tile === HQ || focus.walk.cost[tile] === -1) continue;
      const from = focus.walk.prev[tile] as number;
      expect(neighbourTiles(tile, width, height)).toContain(from);
      expect(focus.walk.cost[from]).toBe((focus.walk.cost[tile] as number) - (stepCost(state.map, 0, tile, TEAMS) as number));
    }
  });

  it("the reach is still the tiles the moves left walk to, drawn from that walk", () => {
    const state = hired();
    const focus = focusOn(state, HQ);
    expect(focus.reach).toEqual(reachable(state.map, team(state), TEAMS));
    const fromWalk: TileIndex[] = [];
    focus.walk.cost.forEach((cost, tile) => {
      if (cost >= 1 && cost <= focus.unit.movesLeft) fromWalk.push(tile);
    });
    expect(focus.reach).toEqual(fromWalk);

    // With fewer moves left the reach shrinks and the walk does not: a far tile still has its cost.
    const walked = act(state, 0, { kind: "moveUnit", unit: 1, tile: boardTile(7) }, 1, TEAMS);
    const short = focusOn(walked, boardTile(7));
    expect(short.unit.movesLeft).toBe(2);
    expect(short.reach).toEqual(reachable(walked.map, team(walked), TEAMS));
    const far = short.walk.cost.reduce((most, cost) => Math.max(most, cost), 0);
    expect(far).toBeGreaterThan(short.unit.movesLeft);
    expect(short.reach.every((tile) => (short.walk.cost[tile] as number) <= short.unit.movesLeft)).toBe(true);
  });

  it("the walk goes past the ground a team may not step on: water and unexplored ground have no cost", () => {
    const focus = focusOn(hired(), HQ);
    expect(focus.walk.cost[WATER]).toBe(-1);
    expect(focus.walk.cost[UNSEEN]).toBe(-1);
    expect(focus.walk.cost[HILLS]).toBeGreaterThan(0);
    expect(focus.walk.cost[EMPTY]).toBe(1);
  });

  it("no focus has no walk, and stays the one frozen object", () => {
    const state = hired();
    const none = teamFocus(state, EMPTY, TEAMS);
    expect(none.unit).toBeNull();
    expect(none.walk).toBeUndefined();
    expect(teamFocus(null, HQ, TEAMS)).toBe(none);
    expect(teamFocus(state, null, TEAMS)).toBe(none);
    expect(Object.isFrozen(none)).toBe(true);
    // A rival's team on the tile is nobody's focus.
    const rivals = withTeams(teamBoard(), [{ companyId: 3, number: 1, tile: HQ }]);
    expect(teamFocus(rivals, HQ, TEAMS)).toBe(none);
  });

  it("reading a focus changes nothing in the state", () => {
    const state = hired();
    const before = structuredClone(state);
    focusOn(state, HQ);
    expect(state).toEqual(before);
  });
});
