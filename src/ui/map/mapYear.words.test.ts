import { describe, expect, it } from "vitest";
import type { MapAction, MapYearLog } from "../../map";
import { playYear, TEAMS, teamMap } from "../../map/testKit";
import { mapYearView } from "./mapYear";

const HIRE: MapAction = { kind: "hireUnit", unitKind: "devTeam", cityId: 0 };

/** The log with the player's team work, in the teams' block, replaced. */
const withWork = (log: MapYearLog, work: number): MapYearLog => {
  const block = log.map.units;
  if (block === undefined) throw new Error("expected a year with a team");
  return { ...log, map: { ...log.map, units: { ...block, work: block.work.map((had, id) => (id === 0 ? work : had)) } } };
};

describe("the year's report of the teams' work", () => {
  it("work that rounds to nothing is not told", () => {
    const { state, log } = playYear(teamMap(), { 0: [HIRE] }, 1, TEAMS);
    const product = log.career.companies[0]?.work.product ?? 0;
    expect(mapYearView(state, log).teams.work).toBe(`Dev teams did 1.0 of your ${product.toFixed(1)} Product work.`);

    // Work above 0 and under 0.05 is written "0.0": no line, as for no work at all.
    for (const work of [0.04, 0.049, 0.0001, 0]) {
      expect(mapYearView(state, withWork(log, work)).teams.work, `${work} of work`).toBeNull();
    }
    // From 0.05 on it is written 0.1, and is told.
    for (const [work, written] of [[0.05, "0.1"], [0.06, "0.1"], [0.25, "0.3"], [1.5, "1.5"]] as const) {
      expect(mapYearView(state, withWork(log, work)).teams.work, `${work} of work`).toBe(`Dev teams did ${written} of your ${product.toFixed(1)} Product work.`);
    }
  });
});
