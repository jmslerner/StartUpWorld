// The runway after an order (docs/map-career-rules.md, rulings 24 and 37), with dev teams: the burn counts the upkeep
// of the teams hired this year, which last year's costs do not hold yet.

import { describe, expect, it } from "vitest";
import { rulesForTurn } from "../../engine/career";
import type { Company } from "../../engine/types";
import { branchRent } from "../../map/money";
import { act, endTurns, teamBoard, TEAMS, withMapCompany, withTeams } from "../../map/testKit";
import type { MapAction, MapCareerState } from "../../map/types";
import { unitPrice, unitsOf, unitUpkeep } from "../../map/units";
import { endYear } from "../../map/year";
import { orderRunway } from "./mapLayer";

const PLAYER = 0;
/** The finance hub three hexes from the player's HQ. */
const HUB = 3;

const hire = (cityId: number): MapAction => ({ kind: "hireUnit", unitKind: "devTeam", cityId });

const self = (state: MapCareerState): Company => state.companies[PLAYER] as Company;
const payrollOf = (state: MapCareerState): number => self(state).headcount * rulesForTurn(TEAMS, state.turn).salary;

/** The next year's state, not opened yet: every mover's turn ended and the year resolved. */
const yearAfter = (state: MapCareerState): MapCareerState =>
  endYear(endTurns(state, state.map.turnOrder.slice(state.map.mover)), 1, TEAMS).state;

/** Last year's costs less last year's revenue: what the burn starts from once a year has closed. */
const lastBurn = (state: MapCareerState): number => {
  const { lastCosts, lastRevenue } = self(state);
  if (lastCosts === null || lastRevenue === null) throw new Error("expected a closed year");
  return lastCosts - lastRevenue;
};

describe("runway after an order, with dev teams", () => {
  it("a hire's runway, asked before it, is the runway after it", () => {
    const state = teamBoard();
    const price = unitPrice(state, TEAMS);
    const upkeep = unitUpkeep(state, TEAMS);
    const before = orderRunway(state, PLAYER, price, upkeep, TEAMS);
    const hired = act(state, PLAYER, hire(0), 1, TEAMS);
    expect(before).not.toBeNull();
    expect(orderRunway(hired, PLAYER, 0, 0, TEAMS)).toBe(before);
    // The burn is up by the team's upkeep, and by nothing else.
    expect(orderRunway(state, PLAYER, 0, 0, TEAMS)).toBe(self(state).cash / payrollOf(state));
    expect(orderRunway(hired, PLAYER, 0, 0, TEAMS)).toBe(self(hired).cash / (payrollOf(hired) + upkeep));

    // A second team in the year, at a branch opened in it: every team hired this year counts, beside the branch's rent.
    const rich = withMapCompany(state, PLAYER, { headcount: 6, cash: 5_000_000 });
    const branched = act(act(rich, PLAYER, { kind: "openOffice", cityId: HUB }, 1, TEAMS), PLAYER, hire(0), 1, TEAMS);
    const second = orderRunway(branched, PLAYER, price, upkeep, TEAMS);
    const both = act(branched, PLAYER, hire(HUB), 1, TEAMS);
    expect(unitsOf(both.map, PLAYER)).toHaveLength(2);
    expect(second).not.toBeNull();
    expect(orderRunway(both, PLAYER, 0, 0, TEAMS)).toBe(second);
    expect(orderRunway(both, PLAYER, 0, 0, TEAMS)).toBe(self(both).cash / (payrollOf(both) + branchRent(both, HUB, TEAMS) + 2 * upkeep));

    // "This year" is the state's year: a team hired in the next one, by hand here, counts in that one.
    const next = yearAfter(state);
    expect(next.turn).toBe(2);
    expect(lastBurn(next)).toBeGreaterThan(0);
    const later = withTeams(next, [{ companyId: PLAYER, number: 1, tile: 0 }]);
    expect(unitsOf(later.map, PLAYER).map((unit) => unit.hiredTurn)).toEqual([2]);
    expect(orderRunway(later, PLAYER, 0, 0, TEAMS)).toBe(self(next).cash / (lastBurn(next) + unitUpkeep(next, TEAMS)));
  });

  it("teams held from an earlier year add nothing to the burn: their upkeep is in last year's costs", () => {
    const next = yearAfter(act(teamBoard(), PLAYER, hire(0), 1, TEAMS));
    expect(next.turn).toBe(2);
    expect(unitsOf(next.map, PLAYER).map((unit) => unit.hiredTurn)).toEqual([1]);

    const cost = 12_345;
    const rent = 6_789;
    expect(lastBurn(next)).toBeGreaterThan(0);
    expect(orderRunway(next, PLAYER, cost, rent, TEAMS)).toBe((self(next).cash - cost) / (lastBurn(next) + rent));
    // The same with no team at all, and with a second team from the year before, by hand.
    const none: MapCareerState = { ...next, map: { ...next.map, units: [] } };
    const two = withTeams(next, [{ companyId: PLAYER, number: 2, tile: 0, hiredTurn: 1 }]);
    expect(orderRunway(none, PLAYER, cost, rent, TEAMS)).toBe(orderRunway(next, PLAYER, cost, rent, TEAMS));
    expect(orderRunway(two, PLAYER, cost, rent, TEAMS)).toBe(orderRunway(next, PLAYER, cost, rent, TEAMS));
  });
});
