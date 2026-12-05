// The map career's report with dev teams that take ground (docs/map-career-rules.md, "How the simulator measures the
// targets"): the table of the users the teams won, and the report of a run that plays one pilot alone. Careers with the
// ground on are played on GROUND_DESIGN, with teams and no ground on TEAMS_DESIGN and with neither on
// MAP_CAREER_DESIGN: never on MAP_CAREER, whose numbers the tuning moves.

import { describe, expect, it } from "vitest";
import { MAP_CAREER_DESIGN } from "../config.design";
import { GROUND_DESIGN, TEAMS_DESIGN } from "../map/testKit";
import { MAP_PILOT_NAMES } from "./mapPilots";
import { checkMapTargets, formatMapReport, type MapCheck } from "./mapReport";
import { runMapBatch, runMapCareer, type SimMapCareer } from "./runMap";

const TEAMS_TITLE = "Dev teams as the year closes (medians of companies in the game)";
const GROUND_TITLE = "Users the dev teams won in the year (medians of companies in the game)";
const WINS_TITLE = "Wins by the type of the home city (1990 companies; a newcomer's win is not counted here)";

const middle = (values: readonly number[]): number => {
  const sorted = [...values].sort((a, b) => a - b);
  const half = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? (sorted[half] as number) : ((sorted[half - 1] as number) + (sorted[half] as number)) / 2;
};

/** Careers that differ only in who won: `wins` of `total` are won by the baseline bot, the rest by a Blitzscaler. */
const won = (real: SimMapCareer, wins: number, total: number): SimMapCareer[] =>
  Array.from({ length: total }, (_, index) => ({ ...real, winner: index < wins ? "baseline" : "blitzscaler" }));

const printed = (check: MapCheck): string => `  ${check.pass ? "PASS" : "FAIL"}  ${check.label.padEnd(52)} ${check.detail}`;

/** The same career with the fact not held: as a career built by hand, before the table, would be. */
const withoutTeamUsers = (career: SimMapCareer): SimMapCareer => ({
  ...career,
  map: { ...career.map, teamUsers: undefined },
});

/** Whether any career of the batch holds an entry above 0. */
const hasUsers = (careers: readonly SimMapCareer[]): boolean =>
  careers.some((career) => Object.values(career.map.teamUsers ?? {}).some((seats) => seats.some((users) => users > 0)));

describe("the map career's report, with dev teams that take ground", () => {
  it("the table stands after the teams' block and before the wins, only when a team won users", () => {
    const careers = runMapBatch(4, 1, GROUND_DESIGN);
    expect(hasUsers(careers)).toBe(true);
    const lines = formatMapReport(careers, GROUND_DESIGN).split("\n");
    const [teams, title, wins] = [TEAMS_TITLE, GROUND_TITLE, WINS_TITLE].map((each) => lines.indexOf(each)) as [number, number, number];
    expect(teams).toBeGreaterThan(-1);
    expect(title).toBeGreaterThan(teams);
    expect(wins).toBeGreaterThan(title);
    expect(lines.filter((line) => line === GROUND_TITLE)).toHaveLength(1);
    // Right after the teams' block: its blank line, then this one.
    expect(lines[title - 1]).toBe("");
    expect(lines.slice(teams + 1, title - 1).every((line) => line !== "")).toBe(true);
    // Its heads, in the wide columns of the tables before it.
    expect(lines[title + 1]).toBe(`  ${"".padEnd(42)}${["median", "won any", "teams held"].map((head) => head.padStart(16)).join("")}`);

    // Its rows run to the blank line before the wins: the same years and styles as the teams' table's, in its order.
    const rows = lines.slice(title + 2, wins - 1);
    expect(lines[wins - 1]).toBe("");
    const label = (row: string): string => row.slice(2, 44).trimEnd();
    const teamRows = lines.slice(teams + 2, title - 1);
    expect(rows.map(label)).toEqual(teamRows.map(label));
    expect(rows.length).toBeGreaterThanOrEqual(GROUND_DESIGN.map.sim.checkpointYears.length);
    for (const row of rows) expect(row).toMatch(/^ {2}\d{4} \S.* +\d+\.\d +\d+\.\d% +\d+\.\d$/);

    // One row worked out here: the Incumbent's seat in 2000, over the careers where it is still in the game.
    const users: number[] = [];
    const held: number[] = [];
    for (const career of careers) {
      (career.checkpoints[2000] ?? []).forEach((each, seat) => {
        if (each.controller !== "incumbent" || !each.inGame) return;
        users.push(career.map.teamUsers?.[2000]?.[seat] ?? 0);
        held.push(career.map.teams[2000]?.[seat] ?? 0);
      });
    }
    expect(users.length).toBeGreaterThan(0);
    const share = `${((users.filter((count) => count > 0).length / users.length) * 100).toFixed(1)}%`;
    const cells = [middle(users).toFixed(1), share, middle(held).toFixed(1)];
    expect(rows.find((row) => label(row) === "2000 Incumbent")).toBe(`  ${"2000 Incumbent".padEnd(42)}${cells.map((cell) => cell.padStart(16)).join("")}`);
    // Somewhere in the table a style's teams won users.
    expect(rows.some((row) => !/ 0\.0 +0\.0% +\d+\.\d$/.test(row))).toBe(true);

    // With teams but no ground, and with no teams, no team wins a user and the report has no such table.
    for (const config of [TEAMS_DESIGN, MAP_CAREER_DESIGN]) {
      const played = runMapBatch(2, 1, config);
      expect(hasUsers(played)).toBe(false);
      expect(formatMapReport(played, config)).not.toContain(GROUND_TITLE);
    }
  }, 120_000);

  it("careers that hold no such fact print as before", () => {
    const careers = runMapBatch(3, 1, GROUND_DESIGN);
    expect(hasUsers(careers)).toBe(true);
    // The fact taken off each career reads as 0, so the report is the one of the same batch with every entry 0, and has no table.
    const bare = careers.map(withoutTeamUsers);
    const zeroed = careers.map((career) => ({
      ...career,
      map: { ...career.map, teamUsers: Object.fromEntries(Object.entries(career.map.teamUsers ?? {}).map(([year, seats]) => [year, seats.map(() => 0)])) },
    }));
    expect(bare.every((career) => career.map.teamUsers === undefined)).toBe(true);
    const report = formatMapReport(bare, GROUND_DESIGN);
    expect(report).toBe(formatMapReport(zeroed, GROUND_DESIGN));
    expect(report).not.toContain(GROUND_TITLE);
    expect(report).toContain(TEAMS_TITLE);
    // And it is the report with the table, less the table: the title, its heads, its rows and its blank line.
    const full = formatMapReport(careers, GROUND_DESIGN).split("\n");
    const title = full.indexOf(GROUND_TITLE);
    const end = full.indexOf(WINS_TITLE);
    expect([...full.slice(0, title), ...full.slice(end)].join("\n")).toBe(report);
  }, 120_000);

  it("a report of one pilot: the seventh line with no sixth", () => {
    const real = runMapCareer(1, TEAMS_DESIGN);
    const baseline = won(real, 5, 10);
    const neverHires = won(real, 3, 10);
    const lines = formatMapReport(baseline, TEAMS_DESIGN, { neverHires, loopholes: [] }).split("\n");
    const targets = lines.indexOf("Targets");
    // The career's five, the sixth said not to be measured, the seventh, then a blank line.
    expect(lines.slice(targets + 6, targets + 9)).toEqual([
      "  Never-expands pilot: not measured in this run",
      "  PASS  Never-hires pilot wins 40.0% to 80.0% of the baseline bot's share 30.0% of 50.0%",
      "",
    ]);
    expect(lines.filter((line) => line.includes("Never-hires pilot"))).toHaveLength(1);
    expect(lines.filter((line) => line.includes("Never-expands pilot"))).toEqual(["  Never-expands pilot: not measured in this run"]);
    expect(lines).toContain("  none run");
    // The seventh line is the one the targets give for that batch.
    expect(lines[targets + 7]).toBe(printed(checkMapTargets(baseline, null, TEAMS_DESIGN, neverHires)[5] as MapCheck));
    // Played with no sixth batch, it is the report of a run that played the never-hires pilot as its one.
    expect(checkMapTargets(baseline, undefined, TEAMS_DESIGN, neverHires).map((check) => check.id)).toEqual([
      ...checkMapTargets(baseline, null, TEAMS_DESIGN).map((check) => check.id),
      "never-hires",
    ]);

    // Another pilot alone: a one-row loophole table, the sixth said not to be measured, and no seventh.
    const alone = formatMapReport(baseline, TEAMS_DESIGN, { loopholes: [{ name: MAP_PILOT_NAMES.poacher, careers: won(real, 5, 10) }] }).split("\n");
    expect(alone).toContain("  Never-expands pilot: not measured in this run");
    expect(alone.filter((line) => line.startsWith(`  ${MAP_PILOT_NAMES.poacher}`))).toHaveLength(1);
    expect(alone).not.toContain("  none run");
    expect(alone.join("\n")).not.toContain("Never-hires");
  }, 60_000);
});
