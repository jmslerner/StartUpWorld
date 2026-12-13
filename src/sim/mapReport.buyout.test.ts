// The map career's report with buyouts (docs/map-career-rules.md, "How the simulator measures the targets"): the block of
// the bids and the buyouts closed, the median year, and the batches in words. Careers are played on GROUND_DESIGN with
// the buyouts' switch on, so that every block of the report can stand, or built by hand from a real one: never on
// MAP_CAREER, whose numbers the tuning moves.

import { describe, expect, it } from "vitest";
import { GROUND_DESIGN, TEAMS_DESIGN, withMap } from "../map/testKit";
import { batchWords, formatMapReport } from "./mapReport";
import { runMapBatch, runMapCareer, type SimMapCareer } from "./runMap";

const CONFIG = withMap({ buyout: { perYear: 1 } }, GROUND_DESIGN);
const TEAMS_TITLE = "Dev teams as the year closes (medians of companies in the game)";
const GROUND_TITLE = "Users the dev teams won in the year (medians of companies in the game)";
const BLOCK_TITLE = "Buyouts";
const WINS_TITLE = "Wins by the type of the home city (1990 companies; a newcomer's win is not counted here)";

/** One row of a block, as the report writes it: the label in 42 columns after two spaces, the cell in 14. */
const row = (label: string, cell: string): string => `  ${label.padEnd(42)}${cell.padStart(14)}`;

/** The same career with bids and buyouts as told. */
const withBuyouts = (career: SimMapCareer, bids: number, buyouts: NonNullable<SimMapCareer["map"]["buyouts"]>): SimMapCareer => ({
  ...career,
  map: { ...career.map, bids, buyouts },
});

/** The same career with neither fact held: as a career built by hand, before the block, would be. */
const withoutBuyoutFacts = (career: SimMapCareer): SimMapCareer => ({ ...career, map: { ...career.map, bids: undefined, buyouts: undefined } });

const without = (lines: readonly string[]): string[] => {
  const start = lines.indexOf(BLOCK_TITLE);
  const end = lines.indexOf(WINS_TITLE);
  return [...lines.slice(0, start), ...lines.slice(end)];
};

describe("the map career's report, with buyouts", () => {
  it("the block stands before the wins, only when someone bid", () => {
    const careers = runMapBatch(6, 1, CONFIG);
    expect(careers.some((career) => (career.map.bids ?? 0) > 0)).toBe(true);
    const lines = formatMapReport(careers, CONFIG).split("\n");
    const [teams, ground, title, wins] = [TEAMS_TITLE, GROUND_TITLE, BLOCK_TITLE, WINS_TITLE].map((each) => lines.indexOf(each)) as [number, number, number, number];
    // After the users the teams won, which comes after the teams' block, and before the wins; the title stands once.
    expect(teams).toBeGreaterThan(-1);
    expect(ground).toBeGreaterThan(teams);
    expect(title).toBeGreaterThan(ground);
    expect(wins).toBeGreaterThan(title);
    expect(lines.filter((line) => line === BLOCK_TITLE)).toHaveLength(1);
    // Right after the table before it: its blank line, then the title; and the block ends in a blank line before the wins.
    expect(lines[title - 1]).toBe("");
    expect(lines[wins - 1]).toBe("");
    expect(lines.slice(title + 1, wins - 1).every((each) => each !== "")).toBe(true);

    // Its rows, worked out here from the careers.
    const bids = careers.reduce((sum, career) => sum + (career.map.bids ?? 0), 0);
    const closed = careers.flatMap((career) => career.map.buyouts ?? []);
    const having = careers.filter((career) => (career.map.buyouts ?? []).length > 0).length;
    expect(lines[title + 1]).toBe(row("Bids, per career", (bids / careers.length).toFixed(2)));
    expect(lines[title + 2]).toBe(row("Closed, per career", (closed.length / careers.length).toFixed(2)));
    expect(lines[title + 3]).toBe(row("Careers with a buyout", `${((having / careers.length) * 100).toFixed(1)}%`));
    // Some bid was made, and some deal closed, in these careers: the rows are not all zero by chance.
    expect(bids).toBeGreaterThan(0);
    expect(closed.length).toBeGreaterThan(0);

    // With nobody bidding, no block: the design's teams-only numbers, and a batch with the switch off.
    for (const config of [TEAMS_DESIGN, withMap({ buyout: { perYear: 0 } }, CONFIG)]) {
      const played = runMapBatch(2, 1, config);
      expect(played.every((career) => career.map.bids === 0)).toBe(true);
      expect(formatMapReport(played, config)).not.toContain(BLOCK_TITLE);
    }
  }, 120_000);

  it("the block's rows, to the digit, on careers built by hand", () => {
    const real = runMapCareer(1, TEAMS_DESIGN);
    // Four careers: two buyouts by the Incumbent and a refused bid in the first, one by the Blitzscaler in the second,
    // and two that bid for nothing.
    const careers = [
      withBuyouts(real, 3, [
        { year: 2000, buyer: "incumbent", users: 10 },
        { year: 2004, buyer: "incumbent", users: 5 },
      ]),
      withBuyouts(real, 1, [{ year: 2010, buyer: "blitzscaler", users: 3 }]),
      withBuyouts(real, 0, []),
      withBuyouts(real, 0, []),
    ];
    const lines = formatMapReport(careers, TEAMS_DESIGN).split("\n");
    const title = lines.indexOf(BLOCK_TITLE);
    const wins = lines.indexOf(WINS_TITLE);
    expect(lines.slice(title, wins)).toEqual([
      BLOCK_TITLE,
      row("Bids, per career", "1.00"),
      row("Closed, per career", "0.75"),
      row("Careers with a buyout", "50.0%"),
      // Each style that bought, in the order the seats are listed: a share of the buyouts closed.
      row("Bought by the Blitzscaler", "33.3%"),
      row("Bought by the Incumbent", "66.7%"),
      row("Median year of a buyout", "2004"),
      "",
    ]);
    // The rows are the report's own: a label of 42 columns, a cell of 14.
    expect(lines[title + 1]).toBe("  Bids, per career" + " ".repeat(36) + "1.00");

    // A median of two years is the one between them, rounded to a whole year.
    const pair = [withBuyouts(real, 2, [{ year: 2001, buyer: "baseline", users: 1 }, { year: 2004, buyer: "bootstrapper", users: 1 }])];
    const read = formatMapReport(pair, TEAMS_DESIGN).split("\n");
    const at = read.indexOf(BLOCK_TITLE);
    expect(read.slice(at + 1, read.indexOf(WINS_TITLE))).toEqual([
      row("Bids, per career", "2.00"),
      row("Closed, per career", "2.00"),
      row("Careers with a buyout", "100.0%"),
      row("Bought by the Baseline bot", "50.0%"),
      row("Bought by the Bootstrapper", "50.0%"),
      row("Median year of a buyout", "2003"),
      "",
    ]);
  }, 60_000);

  it("no median with none closed", () => {
    const real = runMapCareer(1, TEAMS_DESIGN);
    // Bids were made and every one was refused: the block stands, and says so.
    const careers = [withBuyouts(real, 2, []), withBuyouts(real, 1, []), withBuyouts(real, 0, [])];
    const lines = formatMapReport(careers, TEAMS_DESIGN).split("\n");
    const title = lines.indexOf(BLOCK_TITLE);
    expect(title).toBeGreaterThan(-1);
    expect(lines.slice(title, lines.indexOf(WINS_TITLE))).toEqual([
      BLOCK_TITLE,
      row("Bids, per career", "1.00"),
      row("Closed, per career", "0.00"),
      row("Careers with a buyout", "0.0%"),
      "",
    ]);
    expect(lines.join("\n")).not.toContain("Median year of a buyout");
    expect(lines.join("\n")).not.toContain("Bought by");
  }, 60_000);

  it("batches in words: eight", () => {
    expect(batchWords(8)).toBe("eight batches");
    // The words of before are unchanged, and a number with no word is a number.
    expect(batchWords(1)).toBe("one batch");
    expect(batchWords(5)).toBe("five batches");
    expect(batchWords(6)).toBe("six batches");
    expect(batchWords(7)).toBe("seven batches");
    expect(batchWords(9)).toBe("9 batches");
  });

  it("careers that hold no such fact print as before", () => {
    const careers = runMapBatch(3, 1, CONFIG);
    expect(careers.some((career) => (career.map.bids ?? 0) > 0)).toBe(true);
    // The facts taken off each career read as nothing, so the report is the same batch with every bid and buyout 0 and
    // none held, and it has no block.
    const bare = careers.map(withoutBuyoutFacts);
    expect(bare.every((career) => career.map.bids === undefined && career.map.buyouts === undefined)).toBe(true);
    const zeroed = careers.map((career) => withBuyouts(career, 0, []));
    const report = formatMapReport(bare, CONFIG);
    expect(report).toBe(formatMapReport(zeroed, CONFIG));
    expect(report).not.toContain(BLOCK_TITLE);
    expect(report).toContain(GROUND_TITLE);
    // And it is the report with the block, less the block: the title, its rows and its blank line.
    expect(without(formatMapReport(careers, CONFIG).split("\n")).join("\n")).toBe(report);
  }, 120_000);
});
