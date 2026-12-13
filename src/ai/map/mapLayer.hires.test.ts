// The runway after an order (docs/map-career-rules.md, ruling 24): the burn counts the upkeep of the company's own
// teams hired this year, and no one else's.

import { describe, expect, it } from "vitest";
import { rulesForTurn } from "../../engine/career";
import type { Company } from "../../engine/types";
import { boardTile, teamBoard, TEAMS, withTeams } from "../../map/testKit";
import { unitUpkeep } from "../../map/units";
import { orderRunway } from "./mapLayer";

const PLAYER = 0;
const INCUMBENT = 3;
/** The Incumbent's headquarters, and open land beside the player's. */
const FAR = boardTile(30);
const NEAR = boardTile(7, 11);

describe("the runway counts only the company's own hires", () => {
  it("a rival's hire this year adds nothing to the company's burn", () => {
    // The Incumbent has no branch here, so its burn is its payroll and its team's upkeep alone.
    const state = teamBoard(TEAMS, false);
    const upkeep = unitUpkeep(state, TEAMS);
    expect(upkeep).toBeGreaterThan(0);
    // Two rivals have hired their Dev team 1 this year, one of them on ground beside the player's headquarters: the
    // board holds both, and neither is the player's.
    const rivals = withTeams(state, [
      { companyId: 1, number: 1, tile: NEAR, hiredTurn: state.turn },
      { companyId: INCUMBENT, number: 1, tile: FAR, hiredTurn: state.turn },
    ]);
    expect(rivals.map.units.map((unit) => [unit.companyId, unit.hiredTurn])).toEqual([[1, state.turn], [INCUMBENT, state.turn]]);

    for (const [cost, rent] of [[0, 0], [20_000, upkeep], [12_345, 6_789]] as const) {
      expect(orderRunway(rivals, PLAYER, cost, rent, TEAMS), `an order of ${cost} with ${rent} rent`).toBe(orderRunway(state, PLAYER, cost, rent, TEAMS));
    }
    expect(orderRunway(state, PLAYER, 0, 0, TEAMS)).not.toBeNull();

    // A rival's own runway counts its team: its burn is up by one team's upkeep, and by nothing of the other rival's.
    const incumbent = state.companies[INCUMBENT] as Company;
    const payroll = incumbent.headcount * rulesForTurn(TEAMS, state.turn).salary;
    expect(orderRunway(state, INCUMBENT, 0, 0, TEAMS)).toBe(incumbent.cash / payroll);
    expect(orderRunway(rivals, INCUMBENT, 0, 0, TEAMS)).toBe(incumbent.cash / (payroll + upkeep));
  });
});
