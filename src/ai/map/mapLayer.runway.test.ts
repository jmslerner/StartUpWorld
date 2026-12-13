// The bots' runway (docs/map-career-rules.md, ruling 24) is the rules' own: the map's rules read it to say who is weak
// (src/map/buyout.ts), and a bot reads the same number to say what an order leaves it.

import { describe, expect, it } from "vitest";
import type { Company, CompanyId } from "../../engine/types";
import { runwayAfter } from "../../map/money";
import { act, endTurns, teamBoard, TEAMS, withMapCompany } from "../../map/testKit";
import type { MapCareerState } from "../../map/types";
import { endYear } from "../../map/year";
import { orderRunway } from "./mapLayer";

const PLAYER = 0;
const INCUMBENT = 3;
/** The finance hub three hexes from the player's HQ, and the tech valley beyond it. */
const HUB = 3;

/** The next year's state, not opened yet: every mover's turn ended and the year resolved. */
const yearAfter = (state: MapCareerState): MapCareerState =>
  endYear(endTurns(state, state.map.turnOrder.slice(state.map.mover)), 1, TEAMS).state;

const costs = [0, 12_345, 250_000];
const rents = [0, 6_789];

describe("runway after an order", () => {
  const board = teamBoard();
  const rich = withMapCompany(board, PLAYER, { cash: 5_000_000, headcount: 6 });
  const opened = act(rich, PLAYER, { kind: "openOffice", cityId: HUB }, 1, TEAMS);
  const hired = act(rich, PLAYER, { kind: "hireUnit", unitKind: "devTeam", cityId: 0 }, 1, TEAMS);
  const both = act(opened, PLAYER, { kind: "hireUnit", unitKind: "devTeam", cityId: 0 }, 1, TEAMS);
  const next = yearAfter(board);
  const later = next.companies[PLAYER] as Company;
  if (later.lastCosts === null || later.lastRevenue === null) throw new Error("expected a closed year");
  const cases: readonly [string, MapCareerState, CompanyId][] = [
    ["a first year", board, PLAYER],
    ["a first year, rich", rich, PLAYER],
    ["a first year, nearly broke", withMapCompany(board, PLAYER, { cash: 100 }), PLAYER],
    ["a first year, in debt", withMapCompany(board, PLAYER, { cash: -50_000 }), PLAYER],
    ["a branch opened this year", opened, PLAYER],
    ["a team hired this year", hired, PLAYER],
    ["a branch and a team this year", both, PLAYER],
    ["the Incumbent in a first year", board, INCUMBENT],
    ["a closed year", next, PLAYER],
    ["a closed year, the Incumbent", next, INCUMBENT],
    ["a closed year whose revenue covers its costs", withMapCompany(next, PLAYER, { lastRevenue: later.lastCosts }), PLAYER],
    ["a closed year in which the revenue is more than the costs", withMapCompany(next, PLAYER, { lastRevenue: later.lastCosts + 1_000_000 }), PLAYER],
  ];

  it("the bots' runway is the rules' own", () => {
    expect(cases).toHaveLength(12);
    for (const [name, state, id] of cases) {
      for (const cost of costs) {
        for (const rent of rents) {
          expect(orderRunway(state, id, cost, rent, TEAMS), `${name}, cost ${cost}, rent ${rent}`).toBe(runwayAfter(state, id, cost, rent, TEAMS));
        }
      }
    }
  });

  it("no limit where the burn is 0 or less, and a number elsewhere", () => {
    const covered = cases.find(([name]) => name === "a closed year whose revenue covers its costs")?.[1] as MapCareerState;
    expect(runwayAfter(covered, PLAYER, 12_345, 0, TEAMS)).toBeNull();
    expect(orderRunway(covered, PLAYER, 12_345, 0, TEAMS)).toBeNull();
    // An order's own rent can put the burn back.
    expect(runwayAfter(covered, PLAYER, 12_345, 6_789, TEAMS)).not.toBeNull();
    expect(typeof orderRunway(board, PLAYER, 0, 0, TEAMS)).toBe("number");
  });
});
