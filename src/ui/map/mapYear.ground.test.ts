import { describe, expect, it } from "vitest";
import type { MapCareerState, MapYearLog } from "../../map";
import { boardTile, GROUND, playYear, TEAMS, teamMap, withMapCompany, withTeams } from "../../map/testKit";
import { count } from "../format";
import { mapYearView } from "./mapYear";

// The team board (src/map/testKit.ts): city 1 is a tech valley on column 13, which no office reaches.

const VALLEY = boardTile(13);

/** The player launched, with a product of quality 60, so that it wins users, and Dev team 1 on the tech valley. */
const valleyBoard = (): MapCareerState =>
  withTeams(withMapCompany(teamMap(GROUND), 0, { quality: 60, launched: true }), [{ companyId: 0, number: 1, tile: VALLEY }], GROUND);

/** A log whose teams' block is as given: only `won` of the block matters here. */
const withWon = (log: MapYearLog, won: readonly number[] | undefined): MapYearLog => ({
  ...log,
  map: {
    ...log.map,
    units: { work: [0, 0, 0, 0], upkeep: [0, 0, 0, 0], hired: [0, 0, 0, 0], ...(won === undefined ? {} : { won }) },
  },
});

describe("the year's report, and the users a dev team won", () => {
  it("the report says how many users the teams won", () => {
    const played = playYear(valleyBoard(), {}, 1, GROUND);
    const won = played.log.map.units?.won?.[0] as number;
    expect(won).toBeGreaterThan(1);
    expect(mapYearView(played.state, played.log).teams.ground).toBe(`Dev teams won you ${count(won)} users.`);
    // The rest of the teams' lines are as they were.
    const view = mapYearView(played.state, played.log).teams;
    expect(view).toMatchObject({ lines: [], hired: 0, upkeep: played.log.map.units?.upkeep[0] });
    expect(view.upkeep).toBeGreaterThan(0);
    expect(view.work).toMatch(/^Dev teams did \d+\.\d of your \d+\.\d Product work\.$/);
    expect(Object.keys(view).sort()).toEqual(["ground", "hired", "lines", "upkeep", "work"]);

    // The count is the log's, set down in the words as the report writes users everywhere: 12.4K, not 12400.
    for (const [users, words] of [[2, "2 users"], [1_234, "1,234 users"], [12_400, "12.4K users"], [250_000, "250K users"]] as const) {
      const log = withWon(played.log, [users, 0, 0, 0]);
      expect(mapYearView(played.state, log).teams.ground).toBe(`Dev teams won you ${words}.`);
    }
  });

  it("one user is a user", () => {
    const played = playYear(valleyBoard(), {}, 1, GROUND);
    const log = withWon(played.log, [1, 0, 0, 0]);
    expect(mapYearView(played.state, log).teams.ground).toBe("Dev teams won you 1 user.");
    expect(mapYearView(played.state, withWon(played.log, [2, 0, 0, 0])).teams.ground).toBe("Dev teams won you 2 users.");
  });

  it("only the player's users are told, never a rival's", () => {
    const played = playYear(valleyBoard(), {}, 1, GROUND);
    const rivals = withWon(played.log, [0, 40, 30, 20]);
    expect("ground" in mapYearView(played.state, rivals).teams).toBe(false);
    // The player's own with rivals' beside it.
    expect(mapYearView(played.state, withWon(played.log, [7, 40, 30, 20])).teams.ground).toBe("Dev teams won you 7 users.");
  });

  it("no word with none won, and none with the ground off", () => {
    const played = playYear(valleyBoard(), {}, 1, GROUND);
    // None won: a block with `won` at 0, and a block with no `won` at all (the ground off).
    expect("ground" in mapYearView(played.state, withWon(played.log, [0, 0, 0, 0])).teams).toBe(false);
    expect("ground" in mapYearView(played.state, withWon(played.log, undefined)).teams).toBe(false);
    expect("ground" in mapYearView(played.state, withWon(played.log, [])).teams).toBe(false);
    // A year with no teams' block at all.
    const quiet = playYear(teamMap(GROUND), {}, 1, GROUND);
    expect(quiet.log.map.units).toBeUndefined();
    expect(mapYearView(quiet.state, quiet.log).teams).toEqual({ lines: [], hired: 0, upkeep: 0, work: null });

    // The last build's shapes, on TEAMS, where a team has no presence: the teams' key set is unchanged.
    const hire = playYear(teamMap(TEAMS), { 0: [{ kind: "hireUnit", unitKind: "devTeam", cityId: 0 }] }, 1, TEAMS);
    expect(hire.log.map.units?.won).toBeUndefined();
    const view = mapYearView(hire.state, hire.log).teams;
    expect(Object.keys(view).sort()).toEqual(["hired", "lines", "upkeep", "work"]);
    expect(view.lines).toEqual(["You hired Dev team 1 in " + (teamMap(TEAMS).map.cities[0]?.name ?? "") + "."]);
    expect(view).toEqual({ lines: view.lines, hired: 20_000, upkeep: 40_000, work: view.work });
  });
});
