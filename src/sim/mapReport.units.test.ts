// The map career's report with dev teams (docs/map-career-rules.md, ruling 38): the seventh target, its line under the
// sixth, the teams' block, and the batches in words. Careers with teams are played on TEAMS_DESIGN, the design's
// numbers with the switch on, and careers without on MAP_CAREER_DESIGN: never on MAP_CAREER, whose numbers the tuning
// moves.

import { describe, expect, it } from "vitest";
import { MAP_CAREER_DESIGN } from "../config.design";
import { TEAMS_DESIGN } from "../map/testKit";
import { batchWords, checkMapTargets, formatMapReport, type MapCheck } from "./mapReport";
import type { Seat } from "./report";
import type { CareerSnapshot } from "./runCareer";
import { runMapBatch, runMapCareer, type SimMapCareer } from "./runMap";

/** Careers that differ only in who won: `wins` of `total` are won by the baseline bot, the rest by a Blitzscaler. */
const won = (real: SimMapCareer, wins: number, total: number): SimMapCareer[] =>
  Array.from({ length: total }, (_, index) => ({ ...real, winner: index < wins ? "baseline" : "blitzscaler" }));

const printed = (check: MapCheck): string => `  ${check.pass ? "PASS" : "FAIL"}  ${check.label.padEnd(52)} ${check.detail}`;

const TEAMS_TITLE = "Dev teams as the year closes (medians of companies in the game)";
const BRANCHES_TITLE = "Branches as the year closes (medians of companies in the game)";
const WINS_TITLE = "Wins by the type of the home city (1990 companies; a newcomer's win is not counted here)";

const middle = (values: readonly number[]): number => {
  const sorted = [...values].sort((a, b) => a - b);
  const half = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? (sorted[half] as number) : ((sorted[half - 1] as number) + (sorted[half] as number)) / 2;
};

describe("the map career's report, with dev teams", () => {
  it("the seventh target: from 0.4 to 0.8 of the bot's share, both ends in", () => {
    const real = runMapCareer(1, MAP_CAREER_DESIGN);
    const check = (pilot: [number, number], bot: [number, number]) => {
      const checks = checkMapTargets(won(real, ...bot), won(real, 1, 10), MAP_CAREER_DESIGN, won(real, ...pilot));
      expect(checks).toHaveLength(7);
      return checks[6];
    };
    expect(check([2, 10], [5, 10])).toMatchObject({
      id: "never-hires",
      pass: true,
      detail: "20.0% of 50.0%",
      label: "Never-hires pilot wins 40.0% to 80.0% of the baseline bot's share",
    });
    expect(check([4, 10], [5, 10]).pass).toBe(true);
    expect(check([1, 10], [5, 10]).pass).toBe(false);
    expect(check([5, 10], [5, 10]).pass).toBe(false);
    expect(check([0, 10], [0, 10])).toMatchObject({ pass: false, detail: "0.0% of 0.0%" });
    expect(checkMapTargets(won(real, 5, 10), won(real, 1, 10), MAP_CAREER_DESIGN)).toHaveLength(6);
  }, 60_000);

  it("the seventh target: inside the band and a hair outside it, the bounds read from the config, and the six before it as they were", () => {
    const real = runMapCareer(1, MAP_CAREER_DESIGN);
    const bot = won(real, 500, 1000);
    const seventh = (wins: number, config = MAP_CAREER_DESIGN): MapCheck => checkMapTargets(bot, won(real, 1, 10), config, won(real, wins, 1000))[6] as MapCheck;
    // The baseline bot wins 50.0%: the band is 20.0% to 40.0% of the careers.
    expect([199, 200, 300, 400, 401].map((wins) => seventh(wins).pass)).toEqual([false, true, true, true, false]);
    expect(seventh(199).detail).toBe("19.9% of 50.0%");
    // A baseline bot that never wins fails it whatever the pilot wins, and nothing is divided.
    for (const wins of [0, 3]) {
      const never = checkMapTargets(won(real, 0, 10), won(real, 1, 10), MAP_CAREER_DESIGN, won(real, wins, 10))[6] as MapCheck;
      expect(never.pass).toBe(false);
      expect(`${never.label} ${never.detail}`).not.toContain("NaN");
    }
    // The bounds are the config's.
    const sim = MAP_CAREER_DESIGN.map.sim;
    const wider = { ...MAP_CAREER_DESIGN, map: { ...MAP_CAREER_DESIGN.map, sim: { ...sim, targets: { ...sim.targets, neverHiresShare: [0.1, 0.9] as const } } } };
    expect(seventh(100, wider)).toMatchObject({ pass: true, label: "Never-hires pilot wins 10.0% to 90.0% of the baseline bot's share" });
    expect(seventh(100).pass).toBe(false);
    // The six before it do not change with it.
    const six = checkMapTargets(bot, won(real, 1, 10), MAP_CAREER_DESIGN);
    expect(checkMapTargets(bot, won(real, 1, 10), MAP_CAREER_DESIGN, won(real, 300, 1000)).slice(0, 6)).toEqual(six);
    expect(six.map((each) => each.id)).not.toContain("never-hires");
    // With no never-expands batch it is still the last: the career's five, then this one.
    const lone = checkMapTargets(bot, null, MAP_CAREER_DESIGN, won(real, 300, 1000));
    expect(lone.map((each) => each.id)).toEqual([...six.slice(0, 5).map((each) => each.id), "never-hires"]);
    expect(lone[5]).toEqual(seventh(300));
  }, 60_000);

  it("the report prints the seventh line under the sixth, and none without the pilot", () => {
    const real = runMapCareer(1, TEAMS_DESIGN);
    const baseline = won(real, 5, 10);
    const neverExpands = won(real, 1, 10);
    const neverHires = won(real, 3, 10);
    const checks = checkMapTargets(baseline, neverExpands, TEAMS_DESIGN, neverHires);
    expect(checks.map((check) => check.id).slice(5)).toEqual(["never-expands", "never-hires"]);

    const lines = formatMapReport(baseline, TEAMS_DESIGN, { neverExpands, neverHires, loopholes: [] }).split("\n");
    const targets = lines.indexOf("Targets");
    // The career's five, the sixth, the seventh, then a blank line: each once, in the career's format.
    expect(lines.slice(targets + 1, targets + 9)).toEqual([...checks.map(printed), ""]);
    expect(lines[targets + 7]).toBe(`  PASS  Never-hires pilot wins 40.0% to 80.0% of the baseline bot's share 30.0% of 50.0%`);
    expect(lines.filter((line) => line.includes("Never-hires pilot"))).toHaveLength(1);

    // Without the pilot's batch the report is the same but for that line.
    const without = formatMapReport(baseline, TEAMS_DESIGN, { neverExpands, loopholes: [] }).split("\n");
    expect(without).toEqual(lines.filter((_, index) => index !== targets + 7));
    // And with no pilots at all it says nothing of it.
    const alone = formatMapReport(baseline, TEAMS_DESIGN);
    expect(alone).toContain("  Never-expands pilot: not measured in this run");
    expect(alone).not.toContain("Never-hires");
  }, 60_000);

  it("the teams' block stands between the branches and the wins, and only when a team was hired", () => {
    const careers = runMapBatch(4, 1, TEAMS_DESIGN);
    expect(careers.some((career) => career.map.teamsHired > 0)).toBe(true);
    const lines = formatMapReport(careers, TEAMS_DESIGN).split("\n");
    const [branches, title, wins] = [BRANCHES_TITLE, TEAMS_TITLE, WINS_TITLE].map((each) => lines.indexOf(each)) as [number, number, number];
    expect(branches).toBeGreaterThan(-1);
    expect(title).toBeGreaterThan(branches);
    expect(wins).toBeGreaterThan(title);
    expect(lines.filter((line) => line === TEAMS_TITLE)).toHaveLength(1);
    // Its heads, in the branches table's wide columns.
    expect(lines[title + 1]).toBe(`  ${"".padEnd(42)}${["median", "with a team", "team work"].map((head) => head.padStart(16)).join("")}`);

    // Its rows run to the blank line before the wins: the same years and styles as the branches table's, in its order.
    const rows = lines.slice(title + 2, wins - 1);
    expect(lines[wins - 1]).toBe("");
    expect(lines[title - 1]).toBe("");
    const label = (row: string): string => row.slice(2, 44).trimEnd();
    const branchRows = lines.slice(branches + 3, title - 1);
    expect(rows.map(label)).toEqual(branchRows.map(label));
    expect(rows.length).toBeGreaterThanOrEqual(TEAMS_DESIGN.map.sim.checkpointYears.length);
    for (const row of rows) expect(row).toMatch(/^ {2}\d{4} \S.* +\d+\.\d +\d+\.\d% +\d+\.\d$/);

    // One row worked out here: the Incumbent's seat in 2000, over the careers where it is still in the game.
    const teams: number[] = [];
    const work: number[] = [];
    for (const career of careers) {
      (career.checkpoints[2000] ?? []).forEach((each, seat) => {
        if (each.controller !== "incumbent" || !each.inGame) return;
        teams.push(career.map.teams[2000]?.[seat] ?? 0);
        work.push(career.map.teamWork[2000]?.[seat] ?? 0);
      });
    }
    expect(teams.length).toBeGreaterThan(0);
    const share = `${((teams.filter((count) => count > 0).length / teams.length) * 100).toFixed(1)}%`;
    const cells = [middle(teams).toFixed(1), share, middle(work).toFixed(1)];
    expect(rows.find((row) => label(row) === "2000 Incumbent")).toBe(`  ${"2000 Incumbent".padEnd(42)}${cells.map((cell) => cell.padStart(16)).join("")}`);
    // Somewhere in the block a style holds a team and its teams do work.
    expect(rows.some((row) => !/ 0\.0 +0\.0% +0\.0$/.test(row))).toBe(true);

    // Only when a team was hired: the same careers with no hire recorded print no block, and the rest as before.
    const unhired = careers.map((career) => ({ ...career, map: { ...career.map, teamsHired: 0 } }));
    expect(formatMapReport(unhired, TEAMS_DESIGN).split("\n")).toEqual([...lines.slice(0, title), ...lines.slice(wins)]);
    // With dev teams off nobody hires, and the report says nothing of teams.
    const off = formatMapReport(runMapBatch(2, 1, MAP_CAREER_DESIGN), MAP_CAREER_DESIGN);
    expect(off).toContain(BRANCHES_TITLE);
    expect(off).toContain(WINS_TITLE);
    expect(off).not.toContain(TEAMS_TITLE);
    expect(off).not.toMatch(/dev team|with a team|team work/i);
  }, 120_000);

  it("both tables count the same companies, each with its own two facts: a style's that are in the game that year, whichever seats they hold, and a style with none has no row", () => {
    const real = runMapCareer(1, TEAMS_DESIGN);
    const years = TEAMS_DESIGN.map.sim.checkpointYears;
    const last = years[years.length - 1] as number;
    const early = (year: number): boolean => years.indexOf(year) < 2;
    /** One seat in one year: the style that holds it, whether it is in the game, and a count and a share for both tables. */
    type Held = readonly [style: Seat, inGame: boolean, count: number, sixteenths: number];
    const career = (held: (year: number) => readonly Held[]): SimMapCareer => {
      const byYear = <T>(of: (seat: Held) => T): Record<number, T[]> => Object.fromEntries(years.map((year) => [year, held(year).map(of)]));
      const snapshot = ([controller, inGame]: Held): CareerSnapshot => ({ controller, inGame, listed: false, users: 0, cash: 0, headcount: 1, quality: 0, stake: 0, equity: 1 });
      return {
        ...real,
        checkpoints: byYear(snapshot),
        map: {
          ...real.map,
          // Both tables are given the same numbers: a count, and a share in sixteenths that the teams' work holds as a percentage.
          branches: byYear(([, , count]) => count),
          teams: byYear(([, , count]) => count),
          reached: byYear(([, , , sixteenths]) => sixteenths / 16),
          teamWork: byYear(([, , , sixteenths]) => (sixteenths / 16) * 100),
          teamsHired: 1,
        },
      };
    };
    const careers = [
      // Two careers in which the four of 1990 stay, the Incumbent until the last year. The rivals' styles do not sit in
      // the same seats from one career to the next.
      career((year) => [["baseline", true, 0, 2], ["blitzscaler", true, 1, 4], ["bootstrapper", true, 0, 0], ["incumbent", year < last, 4, 12]]),
      career((year) => [["baseline", true, 2, 6], ["incumbent", year < last, 2, 4], ["blitzscaler", true, 3, 8], ["bootstrapper", true, 0, 0]]),
      // A third in which, after the first two checkpoints, a second Bootstrapper holds the Blitzscaler's seat and the
      // Incumbent is out: what the seat of a company that is out still holds is not counted.
      career((year) => [["baseline", true, 1, 4], [early(year) ? "blitzscaler" : "bootstrapper", true, 5, 12], ["bootstrapper", true, 1, 4], ["incumbent", early(year), 9, 16]]),
    ];

    // For each style: the median count, the share of its companies with a count above 0, and the median share.
    type Cells = readonly (readonly [style: string, median: string, withOne: string, share: string])[];
    const atFirst: Cells = [
      ["Baseline bot", "1.0", "66.7%", "25.0"],
      ["Blitzscaler", "3.0", "100.0%", "50.0"],
      ["Bootstrapper", "0.0", "33.3%", "0.0"],
      ["Incumbent", "4.0", "100.0%", "75.0"],
    ];
    // Then two Blitzscalers, four Bootstrappers and two Incumbents. Were the newcomer counted as the Blitzscaler whose
    // seat it holds, that median would stay 3.0; with the company that is out, the Incumbent's would be 4.0 and 75.0.
    const after: Cells = [
      ["Baseline bot", "1.0", "66.7%", "25.0"],
      ["Blitzscaler", "2.0", "100.0%", "37.5"],
      ["Bootstrapper", "0.5", "50.0%", "12.5"],
      ["Incumbent", "3.0", "100.0%", "50.0"],
    ];
    const wide = (label: string, ...cells: string[]): string => `  ${label.padEnd(42)}${cells.map((cell) => cell.padStart(16)).join("")}`;
    // In the last year no Incumbent is in the game, and the style has no row.
    const rows = (third: (share: string) => string): string[] =>
      years.flatMap((year) =>
        (early(year) ? atFirst : after)
          .filter(([style]) => year !== last || style !== "Incumbent")
          .map(([style, median, withOne, share]) => wide(`${year} ${style}`, median, withOne, third(share))),
      );

    const tables = (given: readonly SimMapCareer[]): [branches: string[], teams: string[]] => {
      const lines = formatMapReport(given, TEAMS_DESIGN).split("\n");
      const [branches, title, wins] = [BRANCHES_TITLE, TEAMS_TITLE, WINS_TITLE].map((each) => lines.indexOf(each)) as [number, number, number];
      return [lines.slice(branches + 3, title - 1), lines.slice(title + 2, wins - 1)];
    };
    // The branches table writes the share as a percentage, the teams' block the work to one decimal.
    const [branchRows, teamRows] = [rows((share) => `${share}%`), rows(String)];
    expect(teamRows).toHaveLength(years.length * 4 - 1);
    expect(tables(careers)).toEqual([branchRows, teamRows]);

    // Each table reads its own two facts: with the other's all 0 it prints what it printed, and the other prints zeros
    // for the same companies.
    const zeros = Object.fromEntries(years.map((year) => [year, [0, 0, 0, 0]]));
    const zeroed = (printed: readonly string[], third: string): string[] => printed.map((row) => wide(row.slice(2, 44).trimEnd(), "0.0", "0.0%", third));
    const noTeams = careers.map((career) => ({ ...career, map: { ...career.map, teams: zeros, teamWork: zeros } }));
    expect(tables(noTeams)).toEqual([branchRows, zeroed(teamRows, "0.0")]);
    const noBranches = careers.map((career) => ({ ...career, map: { ...career.map, branches: zeros, reached: zeros } }));
    expect(tables(noBranches)).toEqual([zeroed(branchRows, "0.0%"), teamRows]);
  }, 60_000);

  it("batches in words", () => {
    expect(batchWords(1)).toBe("one batch");
    expect(batchWords(5)).toBe("five batches");
    expect(batchWords(7)).toBe("seven batches");
  });
});
