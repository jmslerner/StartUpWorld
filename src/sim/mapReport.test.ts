import { describe, expect, it } from "vitest";
import { MAP_CAREER } from "../config";
import { alwaysExpandsPilot, campaignPilot, MAP_PILOT_NAMES, neverExpandsPilot, poachPilot } from "./mapPilots";
import { checkMapTargets, formatMapReport, type MapPilotRuns } from "./mapReport";
import { runMapBatch, runMapCareer, type SimMapCareer } from "./runMap";

const config = MAP_CAREER;
const CAREERS = 6;

/** The pilots' batches on the same seeds as the baseline bot's. */
const pilotRuns = (): MapPilotRuns => ({
  neverExpands: runMapBatch(CAREERS, 1, config, neverExpandsPilot),
  loopholes: [
    { name: MAP_PILOT_NAMES.alwaysExpands, careers: runMapBatch(CAREERS, 1, config, alwaysExpandsPilot) },
    { name: MAP_PILOT_NAMES.campaigner, careers: runMapBatch(CAREERS, 1, config, campaignPilot) },
    { name: MAP_PILOT_NAMES.poacher, careers: runMapBatch(CAREERS, 1, config, poachPilot) },
  ],
});

/** Careers that differ only in who won: `wins` of `total` are won by the baseline bot, the rest by a Blitzscaler. */
const won = (real: SimMapCareer, wins: number, total: number): SimMapCareer[] =>
  Array.from({ length: total }, (_, index) => ({ ...real, winner: index < wins ? "baseline" : "blitzscaler" }));

describe("the map career's report", () => {
  it("without pilots it says the sixth target was not measured", () => {
    const report = formatMapReport(runMapBatch(CAREERS, 1, config), config);
    expect(report).toContain("Targets");
    expect(report).toMatch(/fairness fallback/);
    expect(report).toContain("  Never-expands pilot: not measured in this run");
    expect(report).not.toContain("Never-expands pilot wins less than");
    expect(report).toContain("The Incumbent starts with 2 branches, which these figures include.");
    expect(report).not.toContain("is worth");
  }, 120_000);

  it("with pilots it prints six targets and three verdicts", () => {
    const baseline = runMapBatch(CAREERS, 1, config);
    const pilots = pilotRuns();
    const report = formatMapReport(baseline, config, pilots);
    const checks = checkMapTargets(baseline, pilots.neverExpands, config);
    expect(checks).toHaveLength(6);
    expect(checks[5].id).toBe("never-expands");
    const lines = report.split("\n");
    // The five of the career, then the sixth, in the career's format.
    const expected = checks.map((check) => `  ${check.pass ? "PASS" : "FAIL"}  ${check.label.padEnd(52)} ${check.detail}`);
    expect(lines.slice(lines.indexOf("Targets") + 1).slice(0, 6)).toEqual(expected);
    for (const { name } of pilots.loopholes) {
      const row = lines.find((line) => line.startsWith(`  ${name}`));
      expect(row, name).toMatch(/flagged$/);
    }
    expect(report).not.toContain("not measured in this run");
    expect(report).not.toContain("is worth");
  }, 120_000);

  it("the never-expands check", () => {
    const real = runMapCareer(1, config);
    const check = (pilot: [number, number], bot: [number, number]) => {
      const checks = checkMapTargets(won(real, ...bot), won(real, ...pilot), config);
      expect(checks).toHaveLength(6);
      return checks[5];
    };
    // 2 of 10 is under half of the baseline bot's 5 of 10 (0.2 < 0.25).
    const passes = check([2, 10], [5, 10]);
    expect(passes.id).toBe("never-expands");
    expect(passes.label).toBe("Never-expands pilot wins less than 50.0% of the baseline bot's share");
    expect(passes.pass).toBe(true);
    expect(passes.detail).toBe("20.0% of 50.0%");
    // 3 of 10 is not, and neither is exactly half of the share.
    expect(check([3, 10], [5, 10])).toMatchObject({ pass: false, detail: "30.0% of 50.0%" });
    expect(check([5, 20], [10, 20])).toMatchObject({ pass: false, detail: "25.0% of 50.0%" });
    // (Review Focus 6) A baseline bot that never wins: nothing divides by zero, and the check reads FAIL.
    for (const pilot of [0, 2] as const) {
      const never = check([pilot, 10], [0, 10]);
      expect(never.pass).toBe(false);
      expect(never.detail).toBe(`${pilot === 0 ? "0.0" : "20.0"}% of 0.0%`);
      expect(`${never.label} ${never.detail}`).not.toContain("NaN");
    }
    // Not measured: the career's five checks alone.
    expect(checkMapTargets(won(real, 5, 10), null, config)).toHaveLength(5);
  }, 60_000);

  it("the report has the demand reached and the wins by home type", () => {
    const batch = runMapBatch(CAREERS, 1, config);
    const report = formatMapReport(batch, config);
    expect(report).toContain("Branches as the year closes");
    expect(report).toMatch(/median\s+with a branch\s+demand reached/);
    expect(report).toContain("Wins by the type of the home city (1990 companies; a newcomer's win is not counted here)");
    expect(report).toMatch(/startups\s+their wins\s+bot's homes\s+bot's wins/);

    // Every type a startup began in has a row, with the startups counted over the batch; the Incumbent's home is left out.
    const startups = batch.flatMap((career) => career.map.homes.filter((_, seat) => career.companies[seat].controller !== "incumbent"));
    expect(startups).toHaveLength(CAREERS * 3);
    const lines = report.split("\n");
    for (const type of new Set(startups)) {
      const row = lines.find((line) => line.trimStart().startsWith(`${type} `));
      expect(row, type).toBeDefined();
      expect((row as string).trim().split(/\s+/)[1]).toBe(String(startups.filter((each) => each === type).length));
    }
    const rows = lines.slice(lines.findIndex((line) => line.startsWith("Wins by the type of the home city")) + 2).filter((line) => line.trim() !== "");
    expect(rows).toHaveLength(new Set(startups).size);
    // The demand reached is a percentage in the branches table.
    const branches = lines.find((line) => line.startsWith("  2000 Incumbent"));
    expect(branches).toMatch(/%\s*$/);
  }, 120_000);
});
