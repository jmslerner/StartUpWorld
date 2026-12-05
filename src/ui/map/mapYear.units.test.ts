import { describe, expect, it } from "vitest";
import type { MapAction } from "../../map";
import { playYear, TEAMS, teamMap } from "../../map/testKit";
import { mapYearView } from "./mapYear";

// The team board (src/map/testKit.ts): city 0 is the player's headquarters, city 2 the Incumbent's (seat 3).

const HIRE: MapAction = { kind: "hireUnit", unitKind: "devTeam", cityId: 0 };
const DISBAND: MapAction = { kind: "disbandUnit", unit: 1 };
const cityName = (id: number): string => teamMap().map.cities[id]?.name ?? "";

describe("the dev teams' lines of the year's report", () => {
  it("the year's teams: your hires and disbands in words, the price, the upkeep and their share of your Product work", () => {
    // 1990: a team hired at the headquarters, a consumer metro, where it works alone at × 1.
    const first = playYear(teamMap(), { 0: [HIRE] }, 1, TEAMS);
    const block = first.log.map.units;
    const product = first.log.career.companies[0]?.work.product ?? 0;
    expect(block).toMatchObject({ work: [1, 0, 0, 0], upkeep: [40_000, 0, 0, 0], hired: [20_000, 0, 0, 0] });
    expect(product).toBeGreaterThan(1);
    expect(mapYearView(first.state, first.log).teams).toEqual({
      lines: [`You hired Dev team 1 in ${cityName(0)}.`],
      hired: 20_000,
      upkeep: 40_000,
      work: `Dev teams did 1.0 of your ${product.toFixed(1)} Product work.`,
    });
    expect(mapYearView(first.state, first.log).teams.work).toMatch(/^Dev teams did \d+\.\d of your \d+\.\d Product work\.$/);

    // 1991: the team kept. Nothing was hired or disbanded, and the upkeep is the new year's.
    const kept = playYear(first.state, {}, 1, TEAMS);
    const keptView = mapYearView(kept.state, kept.log).teams;
    expect(keptView.lines).toEqual([]);
    expect(keptView.hired).toBe(0);
    expect(keptView.upkeep).toBe(kept.log.map.units?.upkeep[0]);
    expect(keptView.upkeep).toBeGreaterThan(0);
    expect(keptView.work).toMatch(/^Dev teams did 1\.0 of your \d+\.\d Product work\.$/);

    // 1991 again, the team disbanded: it is told, and it costs and does nothing. The log has no block for teams.
    const gone = playYear(first.state, { 0: [DISBAND] }, 1, TEAMS);
    expect(gone.log.map.units).toBeUndefined();
    expect(mapYearView(gone.state, gone.log).teams).toEqual({ lines: ["You disbanded Dev team 1."], hired: 0, upkeep: 0, work: null });

    // Hired and disbanded in one year: both lines in the order given, the price paid, no upkeep and no work.
    const both = playYear(teamMap(), { 0: [HIRE, DISBAND] }, 1, TEAMS);
    expect(mapYearView(both.state, both.log).teams).toEqual({
      lines: [`You hired Dev team 1 in ${cityName(0)}.`, "You disbanded Dev team 1."],
      hired: 20_000,
      upkeep: 0,
      work: null,
    });
  });

  it("a year with no team says nothing of them", () => {
    const quiet = playYear(teamMap(), {}, 1, TEAMS);
    expect(quiet.log.map.units).toBeUndefined();
    expect(mapYearView(quiet.state, quiet.log).teams).toEqual({ lines: [], hired: 0, upkeep: 0, work: null });

    // A rival's team is none of the player's: the Incumbent hires one at its headquarters, the log has the block, and
    // the player's lines are still empty.
    const rivals = playYear(teamMap(), { 3: [{ kind: "hireUnit", unitKind: "devTeam", cityId: 2 }] }, 1, TEAMS);
    expect(rivals.log.map.units).toMatchObject({ work: [0, 0, 0, 1], hired: [0, 0, 0, 20_000] });
    expect(rivals.log.map.units?.upkeep[3]).toBeGreaterThan(0);
    expect(mapYearView(rivals.state, rivals.log).teams).toEqual({ lines: [], hired: 0, upkeep: 0, work: null });
  });
});
