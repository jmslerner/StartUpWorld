// The projection's upkeep (docs/map-career-rules.md, ruling 34): every team the company holds as the year closes costs
// the year's upkeep, the team hired a year ago as much as the one hired now.

import { describe, expect, it } from "vitest";
import { defaultPlan } from "../engine/plan";
import type { Plan } from "../engine/types";
import { projectYear } from "./project";
import { act, boardTile, endTurns, opened, playYear, teamMap, TEAMS, withTeams } from "./testKit";
import type { MapAction, MapCareerState } from "./types";
import { unitUpkeep } from "./units";
import { endYear } from "./year";

const HIRE: MapAction = { kind: "hireUnit", unitKind: "devTeam", cityId: 0 };
/** Open land two steps from the player's HQ. */
const NEAR = boardTile(7, 11);

/** The player's plan for the year: last year's settings, hiring nobody. */
const planOf = (state: MapCareerState): Plan => ({ ...defaultPlan(state.companies[0] as MapCareerState["companies"][number]), hireLimit: 0 });

/** The player's block of the year's log, as the year closes on the plan. */
const closedBlock = (state: MapCareerState, plan: Plan): { work: number; upkeep: number; hired: number } => {
  const { allocation, marketing, price, layoffs, hireLimit } = plan;
  const sent = act(state, 0, { kind: "settings", allocation, marketing, price, layoffs, hireLimit }, 1, TEAMS);
  const { log } = endYear(endTurns(sent, sent.map.turnOrder), 1, TEAMS);
  return {
    work: log.map.units?.work[0] ?? Number.NaN,
    upkeep: log.map.units?.upkeep[0] ?? Number.NaN,
    hired: log.map.units?.hired[0] ?? Number.NaN,
  };
};

describe("the projection's upkeep", () => {
  it("the projection's upkeep counts every team held, whenever it was hired", () => {
    // The Incumbent far away, so the player is alone on its tiles. Dev team 1 is hired in 1990 and held into 1991.
    const second = opened(playYear(teamMap(TEAMS, false), { 0: [HIRE] }, 1, TEAMS).state, 1, TEAMS);
    expect(second.turn).toBe(2);
    expect(second.map.units.map((unit) => [unit.companyId, unit.number, unit.hiredTurn])).toEqual([[0, 1, 1]]);
    // Dev team 2 is the 1991 hire, placed by hand (a second team needs a branch the board has not opened).
    const state = withTeams(second, [{ companyId: 0, number: 2, tile: NEAR }]);
    expect(state.map.units.map((unit) => [unit.companyId, unit.number, unit.hiredTurn])).toEqual([[0, 1, 1], [0, 2, 2]]);

    const upkeep = unitUpkeep(state, TEAMS);
    expect(upkeep).toBeGreaterThan(0);
    const plan = planOf(state);
    const projection = projectYear(state, 0, plan, TEAMS);
    // Two years' teams, the year's upkeep for each; the price of the one hired a year ago was paid then.
    expect(projection.units?.upkeep).toBe(2 * upkeep);
    expect(projection.units?.hired).toBe(0);
    expect(projection.units).toEqual(closedBlock(state, plan));

    // With the older team alone it is one year's upkeep, and with neither there is no block.
    const old = { ...state, map: { ...state.map, units: state.map.units.filter((unit) => unit.number === 1) } };
    expect(projectYear(old, 0, planOf(old), TEAMS).units?.upkeep).toBe(upkeep);
    expect(projectYear(old, 0, planOf(old), TEAMS).units).toEqual(closedBlock(old, planOf(old)));
    const none = { ...state, map: { ...state.map, units: [] } };
    expect(projectYear(none, 0, planOf(none), TEAMS).units).toBeUndefined();
  });
});
