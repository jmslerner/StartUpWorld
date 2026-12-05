// The dev teams' facts in a simulated map career (docs/map-career-rules.md, ruling 38): the teams each company holds
// and the work they did at each checkpoint year, and the hires of the whole career. With dev teams on TEAMS_DESIGN, the
// design's numbers with the switch on; without them on MAP_CAREER_DESIGN.

import { describe, expect, it } from "vitest";
import { MAP_CAREER_DESIGN } from "../config.design";
import { TEAMS_DESIGN } from "../map/testKit";
import { neverHiresPilot } from "./mapPilots";
import { playMapCareer, runMapCareer, type MapYear } from "./runMap";

const checkpointYears = TEAMS_DESIGN.map.sim.checkpointYears;
const firstYear = TEAMS_DESIGN.career.firstYear;

describe("the map career's simulator, with dev teams", () => {
  it("it records the teams and their work at each checkpoint, and the hires", () => {
    const career = runMapCareer(1, TEAMS_DESIGN);
    const played = playMapCareer(1, TEAMS_DESIGN);
    expect(Object.keys(career.map.teams).map(Number)).toEqual([...checkpointYears]);
    expect(Object.keys(career.map.teamWork).map(Number)).toEqual([...checkpointYears]);
    for (const year of checkpointYears) {
      const { log, after } = played.years[year - firstYear] as MapYear;
      const seats = after.companies.map((company) => company.id);
      expect(seats).toHaveLength(4);
      // The teams standing on the map as the year closed, counted here straight off the list.
      expect(career.map.teams[year], `${year}`).toEqual(seats.map((seat) => after.map.units.filter((unit) => unit.companyId === seat).length));
      // That year's team work, from the year's own log: none logged is none done.
      expect(career.map.teamWork[year], `${year}`).toEqual(seats.map((seat) => log.map.units?.work[seat] ?? 0));
    }
    // Seed 1 has both: a checkpoint year with teams at work, and one with a company that holds none.
    const held = checkpointYears.flatMap((year) => career.map.teams[year] as readonly number[]);
    const work = checkpointYears.flatMap((year) => career.map.teamWork[year] as readonly number[]);
    expect(Math.max(...held)).toBeGreaterThan(0);
    expect(Math.min(...held)).toBe(0);
    expect(Math.max(...work)).toBeGreaterThan(0);
    for (const count of held) expect(Number.isInteger(count) && count <= TEAMS_DESIGN.map.units.cap.max).toBe(true);

    // The hires: every company's, over every year, counted here from the orders the record replays.
    const orders = played.record.years.flatMap((year) => year.flatMap((actions) => actions ?? []));
    const hires = orders.filter((action) => action.kind === "hireUnit").length;
    expect(hires).toBeGreaterThan(0);
    expect(career.map.teamsHired).toBe(hires);
    // A company that never hires leaves the others' hires in the count.
    const without = runMapCareer(1, TEAMS_DESIGN, neverHiresPilot);
    for (const year of checkpointYears) {
      expect(without.map.teams[year]?.[0]).toBe(0);
      expect(without.map.teamWork[year]?.[0]).toBe(0);
    }
    expect(without.map.teamsHired).toBeGreaterThan(0);
  }, 60_000);

  it("with teams off, none", () => {
    for (const seed of [1, 2]) {
      const career = runMapCareer(seed, MAP_CAREER_DESIGN);
      expect(career.map.teamsHired).toBe(0);
      expect(Object.keys(career.map.teams).map(Number)).toEqual([...checkpointYears]);
      expect(Object.keys(career.map.teamWork).map(Number)).toEqual([...checkpointYears]);
      for (const year of checkpointYears) {
        expect(career.map.teams[year]).toEqual([0, 0, 0, 0]);
        expect(career.map.teamWork[year]).toEqual([0, 0, 0, 0]);
      }
    }
  }, 60_000);
});
