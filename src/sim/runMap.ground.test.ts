// The users a dev team's ground won, in a simulated map career (docs/map-career-rules.md, ruling 43 and "How the
// simulator measures the targets"): by checkpoint year and seat, from the year's own log. Careers with the ground on are
// played on GROUND_DESIGN and with teams but no ground on TEAMS_DESIGN: never on MAP_CAREER, whose numbers the tuning
// moves.

import { describe, expect, it } from "vitest";
import { GROUND_DESIGN, TEAMS_DESIGN } from "../map/testKit";
import { playMapCareer, runMapCareer, type MapYear } from "./runMap";

const checkpointYears = GROUND_DESIGN.map.sim.checkpointYears;
const firstYear = GROUND_DESIGN.career.firstYear;

describe("the map career's simulator, with dev teams that take ground", () => {
  it("it records the users the teams won at each checkpoint", () => {
    const career = runMapCareer(1, GROUND_DESIGN);
    const played = playMapCareer(1, GROUND_DESIGN);
    const reached = checkpointYears.filter((year) => year - firstYear < played.years.length);
    // Seed 1 reaches a good part of the checkpoints, and the career holds exactly those.
    expect(reached.length).toBeGreaterThanOrEqual(2);
    expect(Object.keys(career.map.teamUsers ?? {}).map(Number)).toEqual(reached);
    for (const year of reached) {
      const { log, after } = played.years[year - firstYear] as MapYear;
      const seats = after.companies.map((company) => company.id);
      expect(seats).toHaveLength(4);
      // That year's users won by teams, from the year's own log: none logged is none won.
      expect(career.map.teamUsers?.[year], `${year}`).toEqual(seats.map((seat) => log.map.units?.won?.[seat] ?? 0));
    }
    // Seed 1 has some seat in some checkpoint year whose teams won users, and one whose teams won none.
    const won = reached.flatMap((year) => career.map.teamUsers?.[year] ?? []);
    expect(Math.max(...won)).toBeGreaterThan(0);
    expect(Math.min(...won)).toBe(0);
    // The key is there in every career the simulator plays: a seat's entry is a count of users, never missing.
    for (const entry of won) expect(Number.isFinite(entry) && entry >= 0).toBe(true);
  }, 60_000);

  it("with the ground off, every entry is 0", () => {
    for (const seed of [1, 2]) {
      const career = runMapCareer(seed, TEAMS_DESIGN);
      const years = Object.keys(career.map.teamUsers ?? {}).map(Number);
      expect(years.length).toBeGreaterThanOrEqual(2);
      // Teams are in the game, and the checkpoints are all there: the facts are 0 because no team won, not because none stood.
      expect(Object.keys(career.map.teams).map(Number)).toEqual(years);
      for (const year of years) expect(career.map.teamUsers?.[year], `${seed} ${year}`).toEqual([0, 0, 0, 0]);
    }
  }, 60_000);
});
