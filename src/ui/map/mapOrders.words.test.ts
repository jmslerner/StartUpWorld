import { describe, expect, it } from "vitest";
import { reachable, unitOf, walkCost } from "../../map";
import type { MapAction, MapCareerState } from "../../map";
import { act, boardTile, TEAMS, teamBoard, withTeams } from "../../map/testKit";
import { draftFor } from "../../state/mapDraft";
import { ordersView } from "./mapOrders";

// The team board (src/map/testKit.ts), on row 12: city 0, the player's headquarters, on column 6.

const HQ = boardTile(6);
/** Open land two moves from the headquarters. */
const NEAR = boardTile(7, 11);

const HIRE: MapAction = { kind: "hireUnit", unitKind: "devTeam", cityId: 0 };

/** The label of Dev team 1's walk to a tile, null when the tile offers none. */
const labelOf = (state: MapCareerState, tile: number): string | null =>
  ordersView(state, draftFor(state, TEAMS), tile, TEAMS).teams.here.find((option) => option.key === `move:1:${tile}`)?.label ?? null;

describe("the orders' words for a team's moves", () => {
  it("one move left is one move", () => {
    // Hired with three moves, and walked two: one move is left.
    const walked = act(act(teamBoard(), 0, HIRE, 1, TEAMS), 0, { kind: "moveUnit", unit: 1, tile: NEAR }, 1, TEAMS);
    const team = unitOf(walked.map, 0, 1);
    expect(team?.movesLeft).toBe(1);
    // A walk of two moves, too far for the one left, and a walk of one, which the team can make.
    expect(walkCost(walked.map, 0, NEAR, HQ, TEAMS)).toBe(2);
    expect(labelOf(walked, HQ)).toBe("Move Dev team 1 here (2 of 1 move)");
    const step = team === null ? undefined : reachable(walked.map, team, TEAMS).find((tile) => walkCost(walked.map, 0, NEAR, tile, TEAMS) === 1);
    expect(step).toBeDefined();
    expect(labelOf(walked, step as number)).toBe("Move Dev team 1 here (1 of 1 move)");

    // Any other number of moves left is moves: three, as hired, and none.
    const fresh = act(teamBoard(), 0, HIRE, 1, TEAMS);
    expect(labelOf(fresh, NEAR)).toBe("Move Dev team 1 here (2 of 3 moves)");
    const spent = withTeams(teamBoard(), [{ companyId: 0, number: 1, tile: HQ, movesLeft: 0 }]);
    expect(labelOf(spent, NEAR)).toBe("Move Dev team 1 here (2 of 0 moves)");
  });
});
